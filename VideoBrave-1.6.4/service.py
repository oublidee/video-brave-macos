import capture
import channels
import youtube_index
import re
import time
import hmac
import json
import os
import subprocess
import sys
import tempfile
import threading
import uuid
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

from download import download, player_resource, supported
from media_tools import YouTubeAgeRequired, reports_age_check
import tracks
import xmedia
from media_tools import Cancelled, TransferControl

def save(path, data):
    temp=None
    try:
        with tempfile.NamedTemporaryFile(dir=path.parent, mode="w", encoding="utf-8", delete=False) as f:
            temp=Path(f.name)
            json.dump(data, f, ensure_ascii=False)
        os.replace(temp,path)
    finally:
        if temp is not None: temp.unlink(missing_ok=True)


def checked_folder(raw):
    p = Path(raw).expanduser()
    if not p.is_absolute() or not p.is_dir():
        raise ValueError("Dossier introuvable. Choisis un dossier existant ou rebranche le disque.")
    with tempfile.TemporaryFile(dir=p):
        pass
    return str(p)

def picker():
    script = 'activate\nreturn POSIX path of (choose folder with prompt "Destination des vidéos")'
    p = subprocess.run(["/usr/bin/osascript", "-e", script], capture_output=True, text=True)
    if p.returncode:
        if "(-128)" in p.stderr:
            return ""
        raise ValueError("Le sélecteur macOS n’a pas pu s’ouvrir. Utilise « Saisir un chemin ». " + p.stderr.strip())
    return p.stdout.removesuffix("\n")

class Library:
    def __init__(self, root):
        self.path = root / "etat-v1.1.json"
        self.data = json.loads(self.path.read_text()) if self.path.exists() else {"folder":"","jobs":[],"quality":"max"}
        self.data.setdefault("format","mp4")
        self.data.setdefault("queuePaused",False)
        self.selections = channels.Selections()
        self.indexes = youtube_index.Indexes()
        self.lock = threading.Condition()
        self.analyses = threading.BoundedSemaphore(2)
        self.picking = False
        self.notice = ""
        self.cancel = TransferControl()
        self.finish = threading.Event()
        for j in self.data["jobs"]:
            target = j.get("controlTarget")
            if j["state"]!="capturing": j.pop("controlTarget",None)
            if target in ("skipped","cancelled") and j["state"]=="active":
                j.update(state=target,percent=None,message=self.control_note(target))
            elif j["state"] == "capturing":
                capture.close_job(j,"Brave a été interrompu. Partie reçue conservée.")
            elif j["state"] in ("active","finalizing") and j.get("browserCapture") and capture.source(j).is_file():
                capture.close_job(j, "Conversion interrompue. Reprise de la partie reçue.")
            elif j["state"] == "active" and j.get("xMedia") and xmedia.held(j).is_file():
                j.update(state="confirm_audio",message="Cette vidéo n’a pas de piste audio. Veux-tu l’enregistrer ?")
            elif j["state"] == "active" and self.data["queuePaused"] and not j.get("live"):
                j.update(state="queued",percent=None,message="Le service a redémarré. Reprends la file pour recommencer ce fichier.")
            elif j["state"] in ("active","finalizing"):
                j.update(state="error",message="Session interrompue. Vérifie le dossier avant de réessayer.")
            elif (j["state"] == "error" and j.get("url","").startswith("https://www.youtube.com/") and
                  reports_age_check(j.get("message",""))):
                j.update(errorCode=YouTubeAgeRequired.code, message=str(YouTubeAgeRequired()))
        save(self.path,self.data)

    def persist(self,data):
        save(self.path,data)

    @staticmethod
    def control_note(target):
        return "À reprendre depuis le début à ta demande." if target=="skipped" else "Transfert stoppé."

    def interrupt(self, job, target):
        state=job["state"]
        if state in ("done","error","cancelled","finalizing"):
            return
        if state=="confirm_audio":
            if target=="cancelled":
                xmedia.held(job).unlink(missing_ok=True)
                job.update(state=target,message=self.control_note(target))
            return
        if target=="skipped" and job.get("live") and state not in ("queued","reader"):
            raise ValueError("Pour un direct, utilise « Terminer et garder ».")
        if state=="capturing":
            if target=="skipped":
                job.update(stop=True,discard=True,controlTarget=target,message="Passage au suivant…")
            elif not job.get("discard"):
                job.update(stop=True,finalizeFirst=True,message="Arrêt et conservation de la capture…")
            else:
                job.pop("controlTarget",None)
        elif job.get("browserCapture") and capture.source(job).is_file() and target=="cancelled":
            job["finalizeFirst"]=True
            if state=="active": self.cancel.resume()
            else: job["state"]="queued"
        elif state=="active" and job.get("live") and (job.get("recording") or job.get("finalizingLive")):
            self.finish.set()
            job.update(finalizeFirst=True,message="Finalisation du direct…")
        elif state=="active":
            job.update(controlTarget=target,message="Passage au suivant…" if target=="skipped" else "Arrêt en cours…")
            self.cancel.set()
        else:
            if state=="reader" and target=="skipped": job["skippedReader"]=True
            job.update(state=target,percent=None,message=self.control_note(target))

    def next_job(self):
        return next((j for j in self.data["jobs"] if j["state"]=="queued" and
                     (not self.data["queuePaused"] or j.get("finalizeFirst"))),None)

    def next_finalization(self):
        # Un direct arrêté peut être assemblé même si un autre transfert occupe la file en pause.
        if any(j["state"]=="active" for j in self.data["jobs"]):
            return next((j for j in self.data["jobs"] if j["state"]=="queued" and
                         j.get("browserCapture") and j.get("finalizeFirst")),None)
        return None

    def append_capture(self, ident, offset, data):
        with self.lock:
            job=next((j for j in self.data["jobs"] if j["id"]==ident and j["state"]=="capturing"),None)
            if not job or job.get("discard"): raise ValueError("La capture est fermée.")
            job["bytes"]=capture.append(job,offset,data)
            job["lastPacket"]=time.time()
            return {}

    def expire_captures(self):
        for job in self.data["jobs"]:
            if job["state"]=="capturing" and time.time()-max(job["lastPacket"],job.get("pauseContact",0))>90:
                capture.close_job(job,"Capture interrompue. Partie reçue conservée.")
                save(self.path,self.data)
                self.lock.notify_all()

    def choose(self):
        try:
            selected = picker()
            with self.lock:
                if selected:
                    self.data["folder"] = checked_folder(selected)
                    save(self.path,self.data)
        except (OSError, ValueError) as e:
            with self.lock:
                self.notice = str(e)
        finally:
            with self.lock:
                self.picking = False

    def x_entries(self, m, action):
        items = m.get("items")
        if not isinstance(items, list) or not items:
            raise ValueError("Sélectionne au moins un média.")
        if action=="x-plan" and m.get("resumeId"):
            row=next((j for j in self.data["jobs"] if j["id"]==m["resumeId"] and j.get("xMedia")),None)
            if not row:
                raise ValueError("Cette entrée a quitté l’historique.")
            checked_folder(row["folder"])
            return {"names":[{"key":row["xMedia"]["key"],"name":row["outputName"]}]}
        base = checked_folder(self.data["folder"])
        folder = xmedia.folder_for(base, m.get("subfolder", ""))
        batch = m.get("batch", "")
        if not re.fullmatch(r"[a-zA-Z0-9-]{1,64}", batch):
            raise ValueError("Identifiant de sélection invalide.")
        jobs = self.data["jobs"]
        existing = {j["xMedia"]["key"] for j in jobs if j.get("batch")==batch and j.get("xMedia")}
        plans = xmedia.plan(items, folder, self.data["format"], jobs)
        channels.check_count(channels.batch_limit(m), len(existing | {item["key"] for item, _ in plans}))
        if action == "x-plan":
            received={j["xMedia"]["key"] for j in jobs if j.get("xMedia") and j["state"]=="done"}
            return {"names":[{"key":i["key"],"name":out,"previouslySaved":i["key"] in received} for i,out in plans]}
        additions = []
        for media, output in plans:
            if media["key"] in existing:
                continue
            if media["audio"] == "no" and not media["allowSilent"] and media["kind"] != "photo":
                raise ValueError("Confirme le média signalé sans piste audio.")
            additions.append(dict(id=uuid.uuid4().hex, xMedia=media, batch=batch, url=media["post"],
                                  title=media["name"], outputName=output, state="reader" if media["kind"]=="live" else "queued", folder=str(folder),
                                  message="Lance ce direct dans l’onglet X.com puis démarre la capture." if media["kind"]=="live" else "",
                                  quality=self.data["quality"], format=self.data["format"], live=False, percent=None))
        xmedia.folder_for(base, m.get("subfolder",""), create=True)
        jobs.extend(additions)
        try:
            save(self.path, self.data)
        except OSError:
            if additions:
                del jobs[-len(additions):]
            raise
        self.lock.notify_all()
        return {"added":len(additions),"batch":batch}

    def request(self, m):
        if m["type"] in ("index-read", "index-close"):
            return self.indexes.request(m)
        if m["type"] == "tracks":
            url = m.get("url")
            if not supported(url) or player_resource(url):
                raise ValueError("Ouvre la page de la publication pour examiner ses pistes.")
            if "tiktok.com/" in url and url.endswith("/live"):
                raise ValueError("Le LIVE TikTok utilise le son et l’image de l’onglet.")
            if not self.analyses.acquire(blocking=False):
                raise ValueError("Une analyse est déjà en cours. Réessaie dans un instant.")
            try:
                return tracks.public_catalog(tracks.metadata(url, threading.Event()))
            finally:
                self.analyses.release()
        with self.lock:
            action = m["type"]
            jobs = self.data["jobs"]
            self.expire_captures()
            if action in ("channel-part","channel-commit"):
                return self.selections.request(self,m)
            if action=="queue-info":
                return {k:self.data[k] for k in ("folder","format","quality","queuePaused")}
            if action in ("x-plan","x-add"):
                return self.x_entries(m, action)
            if action=="capture-start":
                if any(j["state"]=="capturing" for j in jobs):
                    raise ValueError("Un onglet est déjà en cours d’enregistrement.")
                kind = m.get("kind", "tiktok-live")
                url = m.get("url", "")
                media = None
                resume = None
                if kind in ("x-live","x-playback"):
                    media = xmedia.normalize(m.get("media"))
                    if url != media["post"] or media["kind"] == "photo":
                        raise ValueError("La publication X.com a changé.")
                    if media["audio"] == "no" and not media["allowSilent"]:
                        raise ValueError("Confirme l’enregistrement sans son.")
                    if m.get("resumeId"):
                        resume = next((j for j in jobs if j["id"]==m["resumeId"] and j["state"] in ("error","reader","skipped")
                                   and j.get("xMedia",{}).get("key")==media["key"]),None)
                        if not resume:
                            raise ValueError("Cette entrée a déjà changé. Actualise le panneau.")
                    label = "Direct X.com" if kind=="x-live" else "Lecture X.com"
                elif kind == "youtube-playback":
                    if not re.fullmatch(r"https://www\.youtube\.com/watch\?v=[A-Za-z0-9_-]{11}", url):
                        raise ValueError("Ouvre la page de la vidéo YouTube en lecture.")
                    if m.get("resumeId"):
                        resume=next((j for j in jobs if j["id"]==m["resumeId"] and j["state"]=="skipped"
                                     and j.get("restartFromTab") and j["url"]==url and j.get("captureKind")==kind),None)
                        if not resume: raise ValueError("Cette capture ne correspond plus à la vidéo ouverte.")
                    label = "Lecture YouTube"
                elif kind == "tiktok-live" and re.fullmatch(r"https://(?:(?:www|m)\.)?tiktok\.com/[^?#\s]*", url):
                    if m.get("resumeId"):
                        resume=next((j for j in jobs if j["id"]==m["resumeId"] and j["state"]=="reader"
                                     and j.get("profile") and j["url"]==url and j.get("live")),None)
                        if not resume: raise ValueError("Ouvre le LIVE TikTok du profil sélectionné.")
                    label = "TikTok LIVE"
                else:
                    raise ValueError("Ouvre la vidéo dans l’onglet correspondant à l’enregistrement choisi.")
                ident=resume["id"] if resume else uuid.uuid4().hex
                job=dict(id=ident, browserCapture=True,captureKind=kind,live=kind in ("tiktok-live","x-live"),recording=True,state="capturing",bytes=0,
                         lastPacket=time.time(),url=url,title=str(m.get("title") or label)[:200],
                         folder=checked_folder(resume["folder"] if resume else self.data["folder"]),quality=self.data["quality"],format=self.data["format"],
                         percent=None,message="Capture de l’image et du son de l’onglet…")
                if resume:
                    job.update({k:resume[k] for k in ("format","quality","batch","profile","outputName","filename","title") if k in resume})
                if media:
                    job.update(xMedia=media, startedAt=time.time())
                    if resume:
                        job.update(folder=checked_folder(resume["folder"]),format=resume["format"],quality=resume["quality"],
                                   batch=resume.get("batch"),outputName=resume["outputName"])
                    else:
                        job["outputName"]=xmedia.plan([media],Path(job["folder"]),job["format"],jobs)[0][1]
                    stop_at = m.get("stopAt")
                    if stop_at is not None:
                        if kind!="x-live" or type(stop_at) not in (int,float) or not time.time()<stop_at<=time.time()+7*86400:
                            raise ValueError("Choisis un arrêt dans les sept prochains jours.")
                        job["stopAt"]=stop_at
                elif not resume and m.get("filename"):
                    job["filename"] = xmedia.component(m["filename"])
                capture.source(job).touch(mode=0o600,exist_ok=False)
                previous=resume.copy() if resume else None
                if resume:
                    resume.clear()
                    resume.update(job)
                else:
                    jobs.append(job)
                try:
                    save(self.path,self.data)
                except OSError:
                    if previous:
                        resume.clear()
                        resume.update(previous)
                    else:
                        jobs.remove(job)
                    capture.source(job).unlink(missing_ok=True)
                    raise
                return {"id":ident}
            if action in ("capture-end","capture-control"):
                job=next((j for j in jobs if j["id"]==m.get("id") and j.get("browserCapture")),None)
                if not job or job["state"]!="capturing": return {"stop":True}
                if action=="capture-control":
                    paused=bool(self.data["queuePaused"] and not job["live"])
                    if paused: job["pauseContact"]=time.time()
                    return {"pause":paused,"stop":bool(job.get("stop") or job.get("discard") or (job.get("stopAt") and time.time() >= job["stopAt"]))}
                capture.close_job(job,str(m.get("error",""))[:300])
                save(self.path,self.data)
                self.lock.notify_all()
                return {}
            if action == "status":
                return {k:v for k,v in self.data.items() if k not in ("channelReceipts","jobs")} | {
                    "jobs":[{k:v for k,v in j.items() if k!="profilePhoto"} for j in jobs],
                    "picking":self.picking,"notice":self.notice,"version":"1.6.4"}
            self.notice = ""
            if action == "folder":
                if not self.picking:
                    self.picking = True
                    threading.Thread(target=self.choose,daemon=True).start()
                return {}
            if action == "path":
                if self.picking:
                    raise ValueError("Ferme d’abord le sélecteur de dossier.")
                self.data["folder"] = checked_folder(m["folder"])
            elif action == "format":
                if m.get("format") not in ("mp4","mkv"):
                    raise ValueError("Choisis MP4 ou MKV.")
                self.data["format"]=m["format"]
            elif action == "quality":
                if m["quality"] not in ("max","720","1080"):
                    raise ValueError("Qualité inconnue.")
                self.data["quality"] = m["quality"]
            elif action in ("queue-pause","queue-resume"):
                paused=action=="queue-pause"
                current=next((j for j in jobs if j["state"]=="active"),None)
                self.data["queuePaused"]=paused
                if current and not current.get("live") and not current.get("finalizeFirst"):
                    if paused: self.cancel.pause()
                    else: self.cancel.resume()
            elif action=="stop-batch":
                batch=m.get("batch")
                if not batch or not any(j.get("batch")==batch for j in jobs):
                    raise ValueError("Ce lot est introuvable.")
                for j in jobs:
                    if j.get("batch")==batch: self.interrupt(j,"cancelled")
            elif action == "clear":
                self.data["jobs"] = [j for j in jobs if j["state"] in ("queued","active","capturing","confirm_audio","reader","skipped")
                                     or (j.get("browserCapture") and capture.source(j).is_file())]
            else:
                item = next((j for j in jobs if j["id"] == m.get("id")),None)
                if action=="skip" and item and item["state"] in ("active","queued","capturing","reader"):
                    self.interrupt(item,"skipped")
                elif action=="resume-item" and item and item["state"]=="skipped":
                    if item.get("restartFromTab"): raise ValueError("Rouvre la vidéo et reprends sa lecture dans Brave.")
                    checked_folder(item["folder"])
                    item.update(state="reader" if item.pop("skippedReader",False) else "queued",percent=None,message="En attente de reprise.")
                elif action in ("x-retry-batch","retry-batch") and m.get("batch"):
                    for entry in jobs:
                        if entry.get("batch")==m.get("batch") and entry["state"]=="error":
                            if entry.get("browserCapture") and not capture.source(entry).is_file():
                                continue
                            checked_folder(entry["folder"])
                            entry.update(state="reader" if entry.get("xMedia",{}).get("kind")=="live" and not entry.get("browserCapture") else "queued",percent=None,message="")
                            entry.pop("errorCode",None)
                elif item and item["state"]=="confirm_audio" and action in ("keep-silent","cancel"):
                    if action == "keep-silent":
                        from download import publish
                        dest = Path(checked_folder(item["folder"]))/item["outputName"]
                        item.update(path=publish(xmedia.held(item),dest),state="done",percent=100,message="Média conservé à ta demande.")
                    else:
                        xmedia.held(item).unlink(missing_ok=True)
                        item.update(state="cancelled",message="Enregistrement annulé.")
                elif item and item["state"]=="capturing" and action in ("cancel","finish"):
                    item["stop"]=True
                    item["discard"]=action=="cancel"
                    if action=="finish": item["finalizeFirst"]=True
                    item["message"]="Arrêt en cours…"
                elif action=="retry" and item and item.get("browserCapture"):
                    if not capture.source(item).exists():
                        if item.get("xMedia"):
                            raise ValueError("Ouvre la publication dans X.com puis reprends depuis le lecteur.")
                        if item.get("captureKind") == "youtube-playback":
                            raise ValueError("Rouvre la vidéo YouTube, lance sa lecture, puis clique sur « Enregistrer la lecture ».")
                        raise ValueError("Rouvre le direct TikTok puis clique sur Enregistrer l’onglet LIVE.")
                    item.update(state="queued",message="Nouvelle tentative de conversion…")
                elif action=="retry" and item and (item.get("xMedia") or item.get("profile")) and item["state"] in ("error","cancelled"):
                    checked_folder(item["folder"])
                    item.update(state="reader" if (item.get("xMedia",{}).get("kind")=="live" or (item.get("live") and "tiktok.com/" in item["url"])) else "queued", percent=None, message="")
                    item.pop("errorCode",None)
                elif action in ("add","retry"):
                    src = item if action == "retry" else m
                    if not src or not supported(src.get("url","")):
                        raise ValueError("Ouvre une page vidéo.")
                    if any(j["url"] == src["url"] and j["state"] in ("active","queued") for j in jobs):
                        raise ValueError("Cette vidéo est déjà dans la file.")
                    folder = checked_folder(self.data["folder"])
                    choices = tracks.selection(src.get("tracks"))
                    if choices and (player_resource(src["url"]) or (src.get("live") and "tiktok.com/" in src["url"])):
                        raise ValueError("Le flux du lecteur TikTok contient le son déjà mixé.")
                    jobs.append(dict(id=uuid.uuid4().hex,url=src["url"],title=src.get("title","Vidéo"),state="queued",folder=folder,
                                     quality=self.data["quality"],format=self.data["format"],live=bool(src.get("live")),
                                     tracks=choices,percent=None,filename=xmedia.component(src["filename"]) if src.get("filename") else None))
                elif action == "finish" and item and item["state"]=="active" and item.get("recording"):
                    self.finish.set()
                elif action == "cancel" and item:
                    if item["state"] == "active":
                        self.cancel.set()
                    elif item["state"] in ("queued","reader"):
                        item["state"] = "cancelled"
                        if item.get("browserCapture"):capture.source(item).unlink(missing_ok=True)
                elif action == "reveal" and item and item["state"] == "done":
                    if not Path(item["path"]).is_file():
                        raise ValueError("Le fichier a été déplacé ou supprimé.")
                    subprocess.run(["/usr/bin/open","-R",item["path"]],check=True)
                else:
                    raise ValueError("Commande indisponible.")
            save(self.path,self.data)
            self.lock.notify_all()
            return {}

    def work(self, finalizer=False):
        select=self.next_finalization if finalizer else self.next_job
        while True:
            with self.lock:
                self.expire_captures()
                job=self.lock.wait_for(select,timeout=15)
                if not job:
                    continue
                job["state"] = "finalizing" if finalizer else "active"
                control, finish = TransferControl(), threading.Event()
                if not finalizer:
                    self.cancel,self.finish=control,finish
                save(self.path,self.data)
                self.lock.notify_all()
            def update(**values):
                with self.lock:
                    if job.get("controlTarget") and "state" not in values:
                        return
                    if "state" in values:
                        target=job.pop("controlTarget",None)
                        if target and values["state"] not in ("done","confirm_audio"):
                            values.update(state=target,percent=None,message=self.control_note(target))
                        job.pop("finalizeFirst",None)
                        job.pop("finalizingLive",None)
                    job.update(values)
                    if "state" in values:
                        save(self.path,self.data)
                        self.lock.notify_all()
            try:
                if job.get("browserCapture"):
                    capture.finalize(job,update,control)
                elif job.get("xMedia"):
                    xmedia.download_x(job,update,control)
                elif job.get("profilePhoto"):
                    channels.download_photo(job,update,control)
                else:
                    download(job, update, control, finish)
            except Cancelled:
                update(state="cancelled",message="Téléchargement annulé.")
            except xmedia.ReaderRequired as e:
                update(state="error",errorCode="x_reader",message=str(e))
            except YouTubeAgeRequired as e:
                update(state="error",errorCode=e.code,message=str(e))
            except Exception as e:
                update(state="error",message=str(e))

class API(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def do_POST(self):
        cfg = self.server.config
        if (self.path not in ("/video","/capture") or self.headers.get("Host") != f'127.0.0.1:{cfg["port"]}'
            or self.headers.get("Origin") not in (None,cfg["origin"])
            or not hmac.compare_digest(self.headers.get("Authorization",""), "Bearer "+cfg["token"])):
            self.send_error(403)
            return
        try:
            length = int(self.headers.get("Content-Length","0"))
            if self.path=="/capture":
                if not 0 < length <= 524288: raise ValueError("Taille de morceau invalide.")
                data=self.rfile.read(length)
                if len(data)!=length:raise ValueError("Morceau incomplet.")
                result=self.server.library.append_capture(self.headers.get("X-Capture"),int(self.headers.get("X-Offset","-1")),data)
            elif not 0 < length <= 8 * 1024 * 1024:
                raise ValueError("Requête trop volumineuse.")
            else:
                result = self.server.library.request(json.loads(self.rfile.read(length)))
            status = 200
        except YouTubeAgeRequired as e:
            result, status = {"error":str(e),"code":e.code},400
        except Exception as e:
            result, status = {"error":str(e)},400
        raw = json.dumps(result).encode()
        self.send_response(status)
        self.send_header("Content-Type","application/json")
        self.send_header("Cache-Control","no-store")
        self.send_header("Content-Length",str(len(raw)))
        self.end_headers()
        self.wfile.write(raw)

if __name__ == "__main__":
    root = Path(sys.argv[1])
    cfg = json.loads((root/"connexion.json").read_text())
    server = ThreadingHTTPServer(("127.0.0.1",cfg["port"]),API)
    server.config = cfg
    server.library = Library(root)
    threading.Thread(target=server.library.work,daemon=True).start()
    threading.Thread(target=server.library.work,kwargs={"finalizer":True},daemon=True).start()
    server.serve_forever()
