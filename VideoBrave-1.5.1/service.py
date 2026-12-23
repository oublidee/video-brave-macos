import capture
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

def save(path, data):
    with tempfile.NamedTemporaryFile(dir=path.parent, mode="w", delete=False) as f:
        json.dump(data, f, ensure_ascii=False)
    os.replace(f.name, path)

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
        self.lock = threading.Condition()
        self.analyses = threading.BoundedSemaphore(2)
        self.picking = False
        self.notice = ""
        self.cancel = threading.Event()
        self.finish = threading.Event()
        for j in self.data["jobs"]:
            if j["state"] == "capturing":
                capture.close_job(j,"Brave a été interrompu. Partie reçue conservée.")
            elif j["state"] == "active":
                j.update(state="error",message="Session interrompue. Vérifie le dossier avant de réessayer.")
            elif (j["state"] == "error" and j.get("url","").startswith("https://www.youtube.com/") and
                  reports_age_check(j.get("message",""))):
                j.update(errorCode=YouTubeAgeRequired.code, message=str(YouTubeAgeRequired()))
        save(self.path,self.data)

    def append_capture(self, ident, offset, data):
        with self.lock:
            job=next((j for j in self.data["jobs"] if j["id"]==ident and j["state"]=="capturing"),None)
            if not job or job.get("discard"): raise ValueError("La capture est fermée.")
            job["bytes"]=capture.append(job,offset,data)
            job["lastPacket"]=time.time()
            return {}

    def expire_captures(self):
        for job in self.data["jobs"]:
            if job["state"]=="capturing" and time.time()-job["lastPacket"]>90:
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

    def request(self, m):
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
            if action=="capture-start":
                if any(j["state"]=="capturing" for j in jobs):
                    raise ValueError("Un onglet est déjà en cours d’enregistrement.")
                kind = m.get("kind", "tiktok-live")
                url = m.get("url", "")
                if kind == "youtube-playback":
                    if not re.fullmatch(r"https://www\.youtube\.com/watch\?v=[A-Za-z0-9_-]{11}", url):
                        raise ValueError("Ouvre la page de la vidéo YouTube en lecture.")
                    label = "Lecture YouTube"
                elif kind == "tiktok-live" and re.fullmatch(r"https://(?:(?:www|m)\.)?tiktok\.com/[^?#\s]*", url):
                    label = "TikTok LIVE"
                else:
                    raise ValueError("Ouvre la vidéo dans l’onglet correspondant à l’enregistrement choisi.")
                ident=uuid.uuid4().hex
                job=dict(id=ident, browserCapture=True,captureKind=kind,live=kind=="tiktok-live",recording=True,state="capturing",bytes=0,
                         lastPacket=time.time(),url=url,title=str(m.get("title") or label)[:200],
                         folder=checked_folder(self.data["folder"]),quality=self.data["quality"],format=self.data["format"],
                         percent=None,message="Capture de l’image et du son de l’onglet…")
                capture.source(job).touch(mode=0o600,exist_ok=False)
                jobs.append(job)
                save(self.path,self.data)
                return {"id":ident}
            if action in ("capture-end","capture-control"):
                job=next((j for j in jobs if j["id"]==m.get("id") and j.get("browserCapture")),None)
                if not job or job["state"]!="capturing": return {"stop":True}
                if action=="capture-control": return {"stop":bool(job.get("stop") or job.get("discard"))}
                capture.close_job(job,str(m.get("error",""))[:300])
                save(self.path,self.data)
                self.lock.notify_all()
                return {}
            if action == "status":
                return {**self.data,"jobs":[j.copy() for j in jobs],"picking":self.picking,"notice":self.notice,"version":"1.5.1"}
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
            elif action == "clear":
                self.data["jobs"] = [j for j in jobs if j["state"] in ("queued","active","capturing")
                                     or (j.get("browserCapture") and capture.source(j).is_file())]
            else:
                item = next((j for j in jobs if j["id"] == m.get("id")),None)
                if item and item["state"]=="capturing" and action in ("cancel","finish"):
                    item["stop"]=True
                    item["discard"]=action=="cancel"
                    item["message"]="Arrêt en cours…"
                elif action=="retry" and item and item.get("browserCapture"):
                    if not capture.source(item).exists():
                        if item.get("captureKind") == "youtube-playback":
                            raise ValueError("Rouvre la vidéo YouTube, lance sa lecture, puis clique sur « Enregistrer la lecture ».")
                        raise ValueError("Rouvre le direct TikTok puis clique sur Enregistrer l’onglet LIVE.")
                    item.update(state="queued",message="Nouvelle tentative de conversion…")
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
                                     tracks=choices,percent=None))
                elif action == "finish" and item and item["state"]=="active" and item.get("recording"):
                    self.finish.set()
                elif action == "cancel" and item:
                    if item["state"] == "active":
                        self.cancel.set()
                    elif item["state"] == "queued":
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

    def work(self):
        while True:
            with self.lock:
                self.expire_captures()
                if not self.lock.wait_for(lambda:any(j["state"]=="queued" for j in self.data["jobs"]),timeout=15):
                    continue
                job = next(j for j in self.data["jobs"] if j["state"]=="queued")
                job["state"] = "active"
                self.cancel.clear()
                self.finish.clear()
                save(self.path,self.data)
            def update(**values):
                with self.lock:
                    job.update(values)
                    if "state" in values:
                        save(self.path,self.data)
            try:
                if job.get("browserCapture"):
                    capture.finalize(job,update,self.cancel)
                else:
                    download(job, update, self.cancel, self.finish)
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
            elif not 0 < length <= 16384:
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
    server.serve_forever()
