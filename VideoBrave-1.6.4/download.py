from media_tools import checkpoint
import json, os, re, subprocess, tempfile
from pathlib import Path
from urllib.parse import urlsplit
from datetime import datetime

from media_tools import Cancelled, explain, run
import tracks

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

def convert(source, temp, fmt, update, cancelled, quality="max"):
    target = temp/("final."+fmt)
    command = ["ffmpeg","-nostdin","-hide_banner","-loglevel","error","-y","-i",str(source),
               "-map","0:v:0","-map","0:a?"]
    extra = ["-movflags","+faststart"] if fmt == "mp4" else []
    update(message="Préparation du "+fmt.upper(),percent=None)
    streams = tracks.streams_of(source)
    picture = next((s for s in streams if s["codec_type"] == "video"), None)
    if not picture:
        raise ValueError("Aucune image reçue pour préparer le fichier.")
    audio = [s for s in streams if s["codec_type"] == "audio"]
    for codecs in tracks.codec_attempts(fmt, picture, audio, quality):
        code,msg = run(command+list(codecs)+extra+[str(target)],cancelled)
        if not code:
            break
        update(message="Conversion vidéo et audio en "+fmt.upper(),percent=None)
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
        if m.get("tracks"):
            try:
                staged, stem = tracks.selected_video(m, temp, update, cancelled)
                checkpoint(cancelled)
                path = publish(staged, folder / ((m.get("filename") or stem) + "." + fmt))
                update(state="done", path=path, message="Pistes sélectionnées intégrées et vérifiées.")
            except Cancelled:
                update(state="cancelled", message="")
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
              "--print","after_move:FILE %(filepath)j","--no-colors","-f",f"bv*{limit}+ba/b{limit}/bv*+ba/b",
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
                raise ValueError(explain(msg))
            if not filename or not filename.is_file():
                raise ValueError("Aucun fichier vidéo disponible. Vérifie que la publication est une vidéo à la demande.")
            staged=convert(filename,temp,fmt,update,cancelled,m["quality"])
            checkpoint(cancelled)
            final=publish(staged,folder/((m.get("filename") or filename.stem)+"."+fmt))
            update(state="done",path=final,message="")
        except Cancelled:
            update(state="cancelled",message="")

def record_live(job, temp, fmt, limit, update, cancelled, finish):
    update(message="Recherche du flux en direct…", percent=None)
    choices = job.get("tracks")
    if choices:
        metadata = tracks.metadata(job["url"], cancelled)
    else:
        metadata = {}
        def read_info(line):
            if line.startswith("{"):
                metadata.update(json.loads(line))
        code,detail = run(["yt-dlp","--ignore-config","--no-playlist","--socket-timeout","15",
                           "-J","-f",f"b{limit}/bv{limit}+ba/b/bv+ba","--",job["url"]],cancelled,read_info)
        if code and "not currently live" not in detail.lower():
            raise ValueError("Impossible d’ouvrir le direct. "+explain(detail))
    if not metadata.get("is_live"):
        raise ValueError("Ce direct n’est pas en cours. Pour une rediffusion, utilise Télécharger.")
    if choices:
        picture, audio_rows, sub_rows = tracks.plan(metadata, choices, job["quality"])
        ordered = [picture] + [r["stream"] for r in audio_rows] + [r["entries"][-1] for r in sub_rows]
        inputs = []
        positions = {}
        for stream in ordered:
            if stream["url"] not in positions:
                positions[stream["url"]] = len(inputs)
                inputs.append(stream)
        maps = ["-map", "0:v:0"]
        for row in audio_rows:
            maps += ["-map", f'{positions[row["stream"]["url"]]}:a:0']
        for row in sub_rows:
            maps += ["-map", f'{positions[row["entries"][-1]["url"]]}:s:0']
    else:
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
    if not choices:
        if video is None:
            raise ValueError("Le direct ne fournit aucune piste vidéo.")
        maps = ["-map",f"{video}:v:0"]
        if audio is not None:
            maps += ["-map",f"{audio}:a:0?"]
    args += maps
    raw = temp/"capture.mkv"
    args += ["-c","copy"]
    if choices and sub_rows:
        args += ["-c:s", "srt"]
    args += ["-flush_packets","1","-f","matroska",str(raw)]
    update(recording=True,message="Enregistrement du direct…")
    try:
        code,_ = run(args,cancelled,finish=finish)
    finally:
        update(recording=False,finalizingLive=True)
    if not raw.exists() or raw.stat().st_size < 128:
        raise ValueError("Aucune image reçue. Vérifie que le direct joue dans Brave et laisse-le enregistrer quelques secondes.")
    if choices:
        target = tracks.mux(temp, fmt, raw, [(raw, i) for i in range(len(audio_rows))],
                            [(raw, i) for i in range(len(sub_rows))], audio_rows, sub_rows,
                            choices["defaultSub"], update, cancelled, job["quality"])
    else:
        target = convert(raw,temp,fmt,update,cancelled,job["quality"])
    checkpoint(cancelled)
    label = re.sub(r"[/\\:\x00-\x1f]"," ",str(metadata.get("title") or "Direct")).strip(". ")[:65]
    while len(label.encode())>140:
        label=label[:-1]
    name = f"{label} - {datetime.now():%Y-%m-%d %H-%M-%S}.{fmt}"
    path = publish(target, Path(job["folder"])/(job["filename"]+"."+fmt if job.get("filename") else name))
    msg = "Flux interrompu. La partie reçue a été conservée." if code and not (finish and finish.is_set()) else ""
    update(state="done",path=path,message=msg)
