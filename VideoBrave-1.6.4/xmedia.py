"""Médias X.com explicitement choisis dans le panneau. Le profil de Brave reste dans Brave."""
from media_tools import checkpoint
import json
import re
import time
import urllib.error
import urllib.request
from pathlib import Path
from tempfile import TemporaryDirectory
from urllib.parse import parse_qs, urlencode, urlsplit, urlunsplit

from download import convert, publish
from media_tools import Cancelled, run
from tracks import streams_of

POST = re.compile(r"https://x\.com/(?P<author>[A-Za-z0-9_]{1,15}|i/web)/status/(?P<id>[0-9]{1,22})")
CAST = re.compile(r"https://x\.com/i/broadcasts/([A-Za-z0-9]{5,32})")
PHOTO_TYPES = {"jpg", "jpeg", "png", "webp", "gif", "avif"}
BUSY = {"queued", "active", "capturing", "confirm_audio", "reader", "skipped", "finalizing"}


class ReaderRequired(ValueError):
    """Le transfert direct ne donne pas accès à la vidéo choisie."""


def component(value):
    """Un composant de nom macOS, jamais un chemin, avec une marge pour le suffixe."""
    if not isinstance(value, str) or re.search(r'[/\\:\x00-\x1f\x7f]', value):
        raise ValueError("Le nom contient un séparateur ou un caractère interdit.")
    value = value.strip().rstrip(". ")
    if not value or value.startswith(".") or len(value.encode()) > 205:
        raise ValueError("Choisis un nom visible de 1 à 205 octets, sans point initial.")
    return value


def cdn(url, photo):
    if not isinstance(url, str) or len(url) > 4000 or re.search(r"[\s\\]", url):
        return False
    try:
        u = urlsplit(url)
        return (u.scheme == "https" and not u.fragment and u.netloc == ("pbs.twimg.com" if photo else "video.twimg.com")
                and (u.path.startswith("/media/") if photo else u.path.lower().endswith(".mp4")))
    except ValueError:
        return False


def normalize(item):
    if not isinstance(item, dict):
        raise ValueError("Média X.com illisible.")
    post, kind, slot = item.get("post", ""), item.get("kind"), item.get("slot")
    if not isinstance(post, str) or not (POST.fullmatch(post) or CAST.fullmatch(post)):
        raise ValueError("Ouvre la publication ou la diffusion sur X.com.")
    if kind not in ("photo", "video", "gif", "live") or type(slot) is not int or not 1 <= slot <= 32:
        raise ValueError("Type ou position du média X.com inconnu.")
    asset = item.get("asset") or ""
    if (asset and not cdn(asset, kind == "photo")) or (kind == "photo" and not asset):
        raise ValueError("Adresse du média X.com indisponible. Actualise le fil.")
    name = component(item.get("name"))
    if kind != "photo":
        name = component(re.sub(r"\.(?:mkv|mp4)$", "", name, flags=re.I))
    u = urlsplit(asset)
    ext = parse_qs(u.query).get("format", [Path(u.path).suffix.lstrip(".")])[0].lower()
    if ext == "jpeg":
        ext = "jpg"
    if kind == "photo" and ext in PHOTO_TYPES and name.lower().endswith("."+ext):
        name = component(name[:-(len(ext)+1)])
    return dict(post=post, kind=kind, slot=slot, asset=asset, name=name,
                key=post.rsplit("/", 1)[-1]+"/"+str(slot),
                audio=item.get("audio") if item.get("audio") in ("yes", "no") else "unknown",
                ext=ext if kind == "photo" and ext in PHOTO_TYPES else ("jpg" if kind == "photo" else ""),
                allowSilent=item.get("allowSilent") is True)


def folder_for(base, subfolder, create=False):
    base = Path(base)
    if not base.is_absolute() or not base.is_dir():
        raise ValueError("Le dossier de destination est indisponible. Rebranche le disque ou choisis un autre dossier.")
    if not subfolder:
        return base
    dest = base/component(subfolder)
    if dest.is_symlink() or (dest.exists() and not dest.is_dir()):
        raise ValueError("Choisis un autre nom de sous-dossier.")
    if create:
        dest.mkdir(exist_ok=True)
    return dest


def plan(items, folder, fmt, jobs):
    reserved = {str(Path(j["folder"])/j["outputName"]).casefold() for j in jobs
                if j.get("state") in BUSY and j.get("outputName")}
    planned, seen = [], set()
    for raw in items:
        item = normalize(raw)
        if item["key"] in seen:
            continue
        seen.add(item["key"])
        ext = item["ext"] or fmt
        candidate, number = item["name"], 1
        while (folder/(candidate+"."+ext)).exists() or str(folder/(candidate+"."+ext)).casefold() in reserved:
            number += 1
            candidate = f"{item['name']} ({number})"
        out = candidate+"."+ext
        reserved.add(str(folder/out).casefold())
        planned.append((item, out))
    return planned


def open_media(url, photo):
    class MediaRedirect(urllib.request.HTTPRedirectHandler):
        def redirect_request(self, req, fp, code, msg, headers, newurl):
            if not cdn(newurl, photo):
                raise ValueError("X.com a redirigé vers une adresse de média inattendue.")
            return super().redirect_request(req, fp, code, msg, headers, newurl)
    if not cdn(url, photo):
        raise ValueError("Adresse de média X.com invalide.")
    request = urllib.request.Request(url, headers={"User-Agent":"Mozilla/5.0", "Referer":"https://x.com/"})
    return urllib.request.build_opener(MediaRedirect()).open(request, timeout=20)


def transfer(url, target, photo, update, cancelled):
    with open_media(url, photo) as response, target.open("wb") as output:
        total = int(response.headers.get("Content-Length") or 0)
        size, last = 0, 0
        while True:
            checkpoint(cancelled)
            part = response.read(256 * 1024)
            if not part:
                break
            output.write(part)
            size += len(part)
            if time.monotonic() - last >= .4:
                update(percent=min(99, size * 100 / total) if total else None, message="Transfert depuis X.com…")
                last = time.monotonic()
        if not size or (total and size != total):
            raise OSError("Transfert incomplet. Réessaie cette entrée.")


def photo_type(path):
    with path.open("rb") as f:
        h = f.read(48)
    if h.startswith(b"\xff\xd8\xff"):
        return "jpg"
    if h.startswith(b"\x89PNG\r\n\x1a\n"):
        return "png"
    if h[:4] == b"RIFF" and h[8:12] == b"WEBP":
        return "webp"
    if h[:6] in (b"GIF87a", b"GIF89a"):
        return "gif"
    if h[4:8] == b"ftyp" and (b"avif" in h or b"avis" in h):
        return "avif"
    raise ValueError("Le site n’a pas fourni un fichier image reconnu. Actualise la publication puis réessaie.")


def held(job):
    return Path(job["folder"])/(".videobrave-sans-son-"+job["id"]+"."+job["format"])


def has_audio(path):
    return any(s["codec_type"] == "audio" for s in streams_of(path))


def store_video(job, result, update, cancelled, **details):
    checkpoint(cancelled)
    note = details.pop("message", "")
    silent_capture = details.pop("silent_capture", False)
    audible = has_audio(result)
    if not audible and job["xMedia"]["audio"] == "yes":
        raise ReaderRequired("La piste audio annoncée manque. Ouvre la publication et enregistre sa lecture avec le son activé.")
    if (not audible or silent_capture) and not job["xMedia"]["allowSilent"]:
        result.replace(held(job))
        reason = "Aucun son détecté sur la totalité de la capture." if silent_capture else "Cette vidéo n’a pas de piste audio."
        update(state="confirm_audio", percent=None, message=" ".join(filter(None,[note,reason,"Veux-tu l’enregistrer quand même ?"])), **details)
        return
    path = publish(result, Path(job["folder"])/job["outputName"])
    note = note or ("Vidéo et audio vérifiés." if audible else "Vidéo enregistrée sans piste audio.")
    update(state="done", path=path, percent=100, message=note, **details)


def extract_video(item, temp, quality, update, cancelled):
    files = []
    def observe(line):
        if line.startswith("XFILE "):
            files.append(Path(json.loads(line[6:])))
        elif line.startswith("XPROG "):
            match = re.search(r"([\d.]+)%", line)
            if match:
                update(percent=float(match[1]), message="Téléchargement de la vidéo X.com…")
    limit = "" if quality == "max" else f"[height<={int(quality)}]"
    url = item["post"]
    if POST.fullmatch(url):
        url += "/video/"+str(item["slot"])
    args = ["yt-dlp","--ignore-config","--no-playlist","--no-simulate","--no-colors","--socket-timeout","12",
            "--retries","2","--match-filter","!is_live","-f",f"bv{limit}+ba/b{limit}/bv+ba/b/bv",
            "--newline","--progress","--progress-delta","0.5","--progress-template","download:XPROG %(progress._percent_str)s",
            "--print","after_move:XFILE %(filepath)j","-P",str(temp),"-o","x-source.%(ext)s","--",url]
    code, _ = run(args, cancelled, observe)
    if code or len(files) != 1 or files[0].parent != temp or not files[0].is_file():
        raise ReaderRequired("Téléchargement direct indisponible. Ouvre cette vidéo dans ta session X.com puis choisis « Enregistrer la lecture X.com ».")
    return files[0]


def download_x(job, update, cancelled):
    item = job["xMedia"]
    folder = folder_for(job["folder"], "")
    with TemporaryDirectory(dir=folder, prefix=".videobrave-x-") as directory:
        temp = Path(directory)
        if item["kind"] == "photo":
            raw = temp/"photo"
            parts = urlsplit(item["asset"])
            query = parse_qs(parts.query)
            query["name"] = ["orig"]
            original = urlunsplit(parts._replace(query=urlencode(query, doseq=True)))
            try:
                transfer(original, raw, True, update, cancelled)
            except urllib.error.HTTPError:
                transfer(item["asset"], raw, True, update, cancelled)
            ext = photo_type(raw)
            checkpoint(cancelled)
            dest = (folder/job["outputName"]).with_suffix("."+ext)
            update(state="done", path=publish(raw, dest), percent=100, message="Photo enregistrée.")
            return
        if item["kind"] == "live":
            raise ReaderRequired("Ouvre le direct dans l’onglet X.com puis lance son enregistrement.")
        raw = None
        validated_direct = None
        if item["asset"]:
            try:
                direct = temp/"lecteur.mp4"
                transfer(item["asset"], direct, False, update, cancelled)
                streams = streams_of(direct)
                if any(s["codec_type"] == "video" for s in streams):
                    validated_direct = direct
                    if any(s["codec_type"] == "audio" for s in streams) or item["audio"] == "no":
                        raw = direct
            except (OSError, ValueError):
                pass
        if raw is None:
            try:
                raw = extract_video(item, temp, job["quality"], update, cancelled)
            except ReaderRequired:
                if validated_direct is None or item["audio"] == "yes":
                    raise
                # Une copie vidéo valide et muette sera toujours soumise au choix de l’utilisateur.
                raw = validated_direct
        result = convert(raw, temp, job["format"], update, cancelled, job["quality"])
        if has_audio(raw) and not has_audio(result):
            raise ValueError("La conversion n’a pas conservé la piste audio. Réessaie la tâche.")
        store_video(job, result, update, cancelled)

