import json, os, re, shutil, signal, subprocess, tempfile, threading
from pathlib import Path
from urllib.parse import urlsplit
from datetime import datetime

def explain(detail):
    cases = [
        (("no space left",), "Espace insuffisant. Libère de la place ou choisis un autre disque."),
        (("permission denied", "operation not permitted", "read-only"), "Écriture refusée. Vérifie les permissions du dossier ou choisis Téléchargements."),
        (("private", "login", "sign in", "members-only", "403", "429", "captcha"), "Le site limite l’accès. Vérifie que la vidéo est publique et réessaie plus tard."),
        (("unavailable", "removed", "not available"), "Vidéo indisponible. Vérifie son lien et sa disponibilité."),
        (("timed out", "resolve", "network"), "Connexion interrompue. Vérifie le réseau et réessaie."),
    ]
    for words, message in cases:
        if any(w in detail.lower() for w in words):
            return message
    return "Échec de yt-dlp. Vérifie le lien ou mets yt-dlp à jour avec Homebrew."

def player_resource(url):
    try:
        u = urlsplit(url)
        return (u.scheme=="https" and u.username is None and u.password is None and u.port is None
                and (re.fullmatch(r"[a-z0-9.-]+\.(?:tiktokcdn(?:-us|-eu)?\.com|tiktokv(?:-us)?\.com)",u.hostname or "")
                     or (re.fullmatch(r"[a-z0-9.-]+\.tiktok\.com",u.hostname or "") and u.path.startswith(("/video/tos/","/aweme/v1/play/"))))
                and u.path.startswith("/") and len(u.path)>1 and not re.search(r"[\s\\]",url))
    except ValueError:
        return False

def supported(url):
    return isinstance(url, str) and (bool(player_resource(url)) or bool(re.fullmatch(
        r"https://(?:www\.youtube\.com/watch\?v=[\w-]{11}|"
        r"www\.youtube\.com/(?:@[\w.-]+|channel/[\w-]+)/live|www\.tiktok\.com/@[\w.-]+/live|"
        r"www\.tiktok\.com/(?:@[\w.-]+|share)/video/\d+|"
        r"(?:www\.tiktok\.com/t|(?:vm|vt)\.tiktok\.com)/[A-Za-z0-9]+/?)",url,re.ASCII)))

class Cancelled(Exception):
    pass

def run(args, cancelled, observe=None, finish=None):
    if cancelled.is_set():
        raise Cancelled()
    proc = subprocess.Popen(args, stdout=subprocess.PIPE, stderr=subprocess.STDOUT,
                            text=True, errors="replace", start_new_session=True)
    def monitor():
        while proc.poll() is None:
            if cancelled.wait(.2) or (finish is not None and finish.is_set()):
                try:
                    os.killpg(proc.pid, signal.SIGTERM if cancelled.is_set() else signal.SIGINT)
                except ProcessLookupError:
                    pass
                return
    threading.Thread(target=monitor,daemon=True).start()
    tail = ""
    for line in proc.stdout:
        line = line.strip()
        if line:
            tail = (tail+"\n"+line)[-1200:]
            if observe:
                observe(line)
    code = proc.wait()
    if cancelled.is_set():
        raise Cancelled()
    return code, tail

def convert(source, temp, fmt, update, cancelled):
    target = temp/("final."+fmt)
    command = ["ffmpeg","-nostdin","-hide_banner","-loglevel","error","-y","-i",str(source),
               "-map","0:v:0","-map","0:a?"]
    extra = ["-movflags","+faststart"] if fmt == "mp4" else []
    update(message="Préparation du "+fmt.upper(),percent=None)
    code, msg = run(command+["-c","copy"]+extra+[str(target)],cancelled)
    if code:
        update(message="Conversion vidéo et audio en "+fmt.upper(),percent=None)
        code,msg = run(command+["-c:v","libx264","-c:a","aac","-b:a","192k"]+extra+[str(target)],cancelled)
    if code:
        raise ValueError("Échec de la conversion FFmpeg. "+msg[-450:])
    probe = subprocess.run(["ffprobe","-v","error","-show_entries",
                            "format=format_name:stream=codec_type","-of","json",str(target)],
                            capture_output=True,text=True,check=True)
    info = json.loads(probe.stdout)
    expected = "matroska" if fmt == "mkv" else "mp4"
    if expected not in info["format"]["format_name"].split(",") or not any(s["codec_type"]=="video" for s in info["streams"]):
        raise ValueError("FFprobe n’a pas confirmé le format vidéo demandé.")
    return target

def publish(staged, dest):
    # Réserver le nom de façon exclusive, y compris sur les volumes exFAT.
    index=1
    while True:
        name = dest if index==1 else dest.with_name(f"{dest.stem} ({index}){dest.suffix}")
        try:
            with name.open("xb"):
                pass
        except FileExistsError:
            index+=1
            continue
        try:
            os.replace(staged,name)
        except OSError:
            name.unlink(missing_ok=True)
            raise
        return str(name)

def download(m, update, cancelled, finish=None):
    folder = Path(m["folder"])
    if not folder.is_absolute() or not folder.is_dir():
        raise ValueError("Dossier introuvable. Vérifie le disque de destination.")
    if not supported(m["url"]):
        raise ValueError("Ouvre la vidéo ou colle son lien de partage TikTok.")
    fmt = m.get("format","mp4")
    if fmt not in ("mp4","mkv"):
        raise ValueError("Format inconnu.")
    limit = {"max":"","1080":"[height<=1080]","720":"[height<=720]"}[m["quality"]]
    with tempfile.TemporaryDirectory(dir=folder,prefix=".videobrave-") as directory:
        temp = Path(directory)
        if m.get("live"):
            try:
                record_live(m,temp,fmt,limit,update,cancelled,finish)
            except Cancelled:
                update(state="cancelled",recording=False,message="")
            return
        filename = None
        def observe(line):
            nonlocal filename
            if line.startswith("FILE "):
                filename=Path(json.loads(line[5:]))
            elif line.startswith("PROG "):
                pct=re.search(r"([\d.]+)%",line)
                if pct:
                    update(message="Transfert du flux",percent=min(100,float(pct[1])))
        args=["yt-dlp","--ignore-config","--no-playlist","--no-simulate","--match-filter","!is_live",
              "--newline","--progress","--progress-delta","0.5","--progress-template","download:PROG %(progress._percent_str)s",
              "--print","after_move:FILE %(filepath)j","--no-colors","-f",f"bv*{limit}+ba/b{limit}",
              "-P",directory,"-o","%(title).140B [%(id)s].%(ext)s","--",m["url"]]
        if player_resource(m["url"]):
            args[1:1]=["--referer","https://www.tiktok.com/"]
            args[args.index("-o")+1]="TikTok "+str(m["id"])[:10]+".%(ext)s"
            args[args.index("-f")+1]="b"
        try:
            code,msg=run(args,cancelled,observe)
            if code:
                if player_resource(m["url"]):
                    raise ValueError("TikTok a refusé le flux du lecteur. Recharge le fil avec ⌘R puis relance la vidéo pour retrouver la publication.")
                raise ValueError(explain(msg)+"\n"+msg[-600:])
            if not filename or not filename.is_file():
                raise ValueError("Aucun fichier vidéo disponible. Vérifie que la publication est une vidéo à la demande.")
            staged=convert(filename,temp,fmt,update,cancelled)
            if cancelled.is_set():
                raise Cancelled()
            final=publish(staged,folder/(filename.stem+"."+fmt))
            update(state="done",path=final,message="")
        except Cancelled:
            update(state="cancelled",message="")

def record_live(job, temp, fmt, limit, update, cancelled, finish):
    update(message="Recherche du flux en direct…", percent=None)
    metadata = {}
    def read_info(line):
        if line.startswith("{"):
            metadata.update(json.loads(line))
    code,detail = run(["yt-dlp","--ignore-config","--no-playlist","--socket-timeout","15",
                       "-J","-f",f"b{limit}/bv{limit}+ba","--",job["url"]],cancelled,read_info)
    if code or not metadata.get("is_live"):
        if "not currently live" in detail.lower() or not code:
            raise ValueError("Ce direct n’est pas en cours. Pour une rediffusion, utilise Ajouter aux téléchargements.")
        raise ValueError("Impossible d’ouvrir le direct. "+explain(detail))
    inputs = metadata.get("requested_formats") or [metadata]
    args = ["ffmpeg","-nostdin","-hide_banner","-loglevel","error","-y"]
    video, audio = None, None
    for i,stream in enumerate(inputs):
        src = stream.get("url","")
        if urlsplit(src).scheme not in ("https","http"):
            raise ValueError("Ce type de flux en direct est indisponible.")
        headers = {**metadata.get("http_headers",{}),**stream.get("http_headers",{})}
        safe = "".join(f"{k}: {v}\r\n" for k,v in headers.items()
                       if k.lower() in ("referer","user-agent","origin","accept") and not re.search(r"[\r\n]",v))
        args += ["-rw_timeout","15000000","-protocol_whitelist","http,https,httpproxy,tcp,tls,crypto"]
        if safe:
            args += ["-headers",safe]
        args += ["-i",src]
        if stream.get("vcodec") != "none":
            video = i
        if stream.get("acodec") != "none":
            audio = i
    if video is None:
        raise ValueError("Le direct ne fournit aucune piste vidéo.")
    args += ["-map",f"{video}:v:0"]
    if audio is not None:
        args += ["-map",f"{audio}:a:0?"]
    raw = temp/"capture.mkv"
    args += ["-c","copy","-flush_packets","1","-f","matroska",str(raw)]
    update(recording=True,message="Enregistrement du direct…")
    try:
        code,_ = run(args,cancelled,finish=finish)
    finally:
        update(recording=False)
    if not raw.exists() or raw.stat().st_size < 128:
        raise ValueError("Aucune image reçue. Vérifie que le direct joue dans Brave et laisse-le enregistrer quelques secondes.")
    target = convert(raw,temp,fmt,update,cancelled)
    if cancelled.is_set():
        raise Cancelled()
    label = re.sub(r"[/\\:\x00-\x1f]"," ",str(metadata.get("title") or "Direct")).strip(". ")[:65]
    while len(label.encode())>140:
        label=label[:-1]
    name = f"{label} - {datetime.now():%Y-%m-%d %H-%M-%S}.{fmt}"
    path = publish(target, Path(job["folder"])/name)
    msg = "Flux interrompu. La partie reçue a été conservée." if code and not (finish and finish.is_set()) else ""
    update(state="done",path=path,message=msg)
