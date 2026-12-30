"""Préparation atomique des lots d’un profil et enregistrement des photos publiées."""
import re
import time
import unicodedata
import urllib.request
import uuid
from pathlib import Path
from tempfile import TemporaryDirectory
from urllib.parse import unquote, urlsplit

import xmedia
from download import publish
from media_tools import checkpoint

X_RESERVED = set("home explore search notifications messages settings compose i login logout signup tos privacy premium jobs communities bookmarks intent share about download".split())
TIKTOK_CDNS = ("tiktokcdn.com", "tiktokcdn-us.com", "tiktokcdn-eu.com", "tiktokcdn-row.com", "byteimg.com", "ibytedtos.com", "tiktokv.com", "tiktokv.us")
YOUTUBE_IMAGES = {"yt3.ggpht.com", "yt3.googleusercontent.com", "lh3.googleusercontent.com", "lh4.googleusercontent.com"}

def batch_limit(message):
    value = message.get("limit", 100)
    if type(value) is not int or not 0 <= value <= 9007199254740991:
        raise ValueError("Maximum de fichiers du lot invalide.")
    return value


def check_count(limit, count):
    if limit and count > limit:
        raise ValueError(f"La sélection dépasse le maximum de {limit} fichiers pour ce lot.")


def profile_site(raw):
    if not isinstance(raw, str) or len(raw) > 400:
        raise ValueError("Adresse du profil invalide.")
    u = urlsplit(raw)
    if u.scheme != "https" or u.query or u.fragment or re.search(r"[\s\\]", raw):
        raise ValueError("Ouvre la page du profil dans Brave.")
    path = unquote(u.path)
    if u.netloc == "x.com" and re.fullmatch(r"/[A-Za-z0-9_]{1,15}", path) and path[1:].lower() not in X_RESERVED:
        return "x"
    if u.netloc == "www.tiktok.com" and re.fullmatch(r"/@[A-Za-z0-9_.]{1,32}", path):
        return "tiktok"
    if u.netloc == "www.youtube.com":
        if re.fullmatch(r"/channel/UC[A-Za-z0-9_-]{22}",path):
            return "youtube"
        handle=re.fullmatch(r"/(?:@|user/|c/)([^/]{1,100})",path)
        if handle and all(c in "_.·-" or unicodedata.category(c)[0] in "LMN" for c in handle[1]):
            return "youtube"
    raise ValueError("Ouvre un profil X.com, un profil TikTok ou une chaîne YouTube.")


def photo_url(raw, site):
    if not isinstance(raw, str) or len(raw) > 8192 or re.search(r"[\s\\]", raw):
        return False
    try:
        u = urlsplit(raw)
        host = u.hostname or ""
        if u.scheme != "https" or u.netloc != host or u.fragment or len(u.path) < 2:
            return False
        return host in YOUTUBE_IMAGES if site == "youtube" else (
            site == "tiktok" and any(host == d or host.endswith("." + d) for d in TIKTOK_CDNS))
    except ValueError:
        return False


def normalize(row, site, profile):
    if not isinstance(row, dict):
        raise ValueError("Média de profil illisible.")
    if site == "x":
        m = xmedia.normalize(row)
        if m["audio"] == "no" and m["kind"] != "photo" and not m["allowSilent"]:
            raise ValueError("Confirme la sélection des médias sans piste audio.")
        return dict(key=m["key"], url=m["post"], name=m["name"], media=m, live=False)
    url, kind = row.get("url"), row.get("kind")
    if not isinstance(url, str) or kind not in ("video", "short", "live", "replay", "photo"):
        raise ValueError("Type de média indisponible.")
    name = xmedia.component(row.get("name"))
    if kind == "photo":
        valid = (re.fullmatch(r"https://www\.youtube\.com/post/[A-Za-z0-9_-]{8,100}", url)
                 if site == "youtube" else re.fullmatch(re.escape(profile) + r"/photo/[0-9]{1,22}", url, re.I))
        asset, slot = row.get("asset"), row.get("slot")
        if not valid or type(slot) is not int or not 1 <= slot <= 1000 or not photo_url(asset, site):
            raise ValueError("Adresse de photo indisponible. Relance la recherche du profil.")
        return dict(key=url + "#" + str(slot), url=url, name=name, photo=dict(site=site, asset=asset, slot=slot), live=False)
    if site=="tiktok" and kind=="live" and url==profile+"/live":
        return dict(key=url,url=url,name=name,live=True,reader=True)
    valid = (re.fullmatch(r"https://www\.youtube\.com/watch\?v=[A-Za-z0-9_-]{11}", url) if site == "youtube"
             else re.fullmatch(re.escape(profile) + r"/video/[0-9]{1,22}", url, re.I))
    if not valid or (site == "tiktok" and kind != "video"):
        raise ValueError("Lien de vidéo invalide pour cette chaîne.")
    return dict(key=url, url=url, name=name, live=kind == "live")


class Selections:
    """Les morceaux reçus ne deviennent visibles dans la file qu’à la validation du lot."""
    def __init__(self):
        self.pending = {}

    def request(self, lib, msg):
        batch, action = msg.get("batch"), msg["type"]
        if not isinstance(batch, str) or not re.fullmatch(r"[a-zA-Z0-9-]{1,64}", batch):
            raise ValueError("Identifiant de lot invalide.")
        receipts = lib.data.setdefault("channelReceipts", {})
        if batch in receipts:
            return {"committed": True, "added": receipts[batch], "batch": batch}
        now = time.monotonic()
        self.pending = {k:v for k,v in self.pending.items() if now - v["touched"] < 3600}
        draft = self.pending.get(batch)
        if action == "channel-part":
            url = msg.get("profile")
            site = profile_site(url)
            part, total, items = msg.get("part"), msg.get("parts"), msg.get("items")
            limit = batch_limit(msg)
            if type(part) is not int or type(total) is not int or not 0 <= part < total or not isinstance(items,list) or not 1 <= len(items) <= 100:
                raise ValueError("Partie de sélection invalide.")
            rows = [normalize(item,site,url) for item in items]
            if draft is None:
                if part != 0:
                    raise ValueError("La préparation a expiré. Relance la validation de la sélection.")
                draft = self.pending[batch] = dict(profile=url, total=total, limit=limit, parts={}, touched=now,
                    folder=lib.data["folder"], quality=lib.data["quality"], format=lib.data["format"])
            if (draft["profile"], draft["total"], draft["limit"]) != (url, total, limit) or (part in draft["parts"] and draft["parts"][part] != rows):
                raise ValueError("La sélection a changé. Prépare un nouveau lot.")
            draft["parts"][part] = rows
            draft["touched"] = now
            return {"prepared": len(draft["parts"])}
        if not draft or len(draft["parts"]) != draft["total"]:
            raise ValueError("Sélection incomplète. Relance la validation.")
        folder = xmedia.folder_for(draft["folder"], "")
        entries = {}
        for index in range(draft["total"]):
            for item in draft["parts"][index]:
                entries.setdefault(item["key"], item)
        check_count(draft["limit"], len(entries))
        jobs = lib.data["jobs"]
        reserved = {str(Path(j["folder"])/j["outputName"]).casefold() for j in jobs if j.get("outputName") and j["state"] in xmedia.BUSY}
        additions = []
        suffixes = {}
        for item in entries.values():
            media = item.get("media")
            ext = (media and media["ext"]) or ("jpg" if item.get("photo") else draft["format"])
            stem = item["name"]
            key=(stem.casefold(),ext)
            n=suffixes.get(key,1)
            candidate=stem if n==1 else f"{stem} ({n})"
            while (folder/(candidate+"."+ext)).exists() or str(folder/(candidate+"."+ext)).casefold() in reserved:
                n += 1
                candidate = f"{stem} ({n})"
            suffixes[key]=n+1
            name = candidate+"."+ext
            reserved.add(str(folder/name).casefold())
            job = dict(id=uuid.uuid4().hex, url=item["url"], title=stem, filename=candidate, outputName=name,
                       folder=str(folder), quality=draft["quality"], format=draft["format"], live=item["live"],
                       batch=batch, profile=draft["profile"], percent=None, state="queued", message="")
            if media:
                job["xMedia"] = media
                if media["kind"] == "live":
                    job.update(state="reader", message="Ouvre ce direct dans X.com pour commencer l’enregistrement.")
            elif item.get("reader"):
                job.update(state="reader",message="Ouvre ce LIVE TikTok et lance sa lecture pour commencer l’enregistrement.")
            elif item.get("photo"):
                job["profilePhoto"] = item["photo"]
            additions.append(job)
        # Écrire l’instantané avant d’exposer les tâches au worker, sous le verrou du service.
        updated = {**lib.data, "jobs":[*jobs,*additions], "channelReceipts":{**receipts,batch:len(additions)}}
        lib.persist(updated)
        jobs.extend(additions)
        lib.data["channelReceipts"] = updated["channelReceipts"]
        self.pending.pop(batch,None)
        lib.lock.notify_all()
        return {"committed":True,"added":len(additions),"batch":batch}


def download_photo(job, update, control):
    photo = job["profilePhoto"]
    site, url = photo["site"], photo["asset"]
    if not photo_url(url,site):
        raise ValueError("Adresse de photo invalide.")
    class Redirect(urllib.request.HTTPRedirectHandler):
        def redirect_request(self, req, fp, code, msg, headers, newurl):
            if not photo_url(newurl,site):
                raise ValueError("Redirection de la photo vers un autre site.")
            return super().redirect_request(req,fp,code,msg,headers,newurl)
    request = urllib.request.Request(url,headers={"Referer":"https://www."+site+".com/","User-Agent":"Mozilla/5.0"})
    folder = xmedia.folder_for(job["folder"],"")
    with TemporaryDirectory(dir=folder,prefix=".videobrave-photo-") as tmp:
        raw = Path(tmp)/"photo"
        with urllib.request.build_opener(Redirect()).open(request,timeout=25) as response, raw.open("wb") as target:
            total = int(response.headers.get("Content-Length") or 0)
            size = 0
            while True:
                checkpoint(control)
                part = response.read(256*1024)
                if not part:
                    break
                target.write(part)
                size += len(part)
                update(percent=min(99,size*100/total) if total else None, message="Téléchargement de la photo…")
            if not size or (total and size != total):
                raise ValueError("Photo incomplète. Relance cette entrée.")
        ext = xmedia.photo_type(raw)
        checkpoint(control)
        update(path=publish(raw,folder/(job["filename"]+"."+ext)),state="done",percent=100,message="Photo enregistrée.")
