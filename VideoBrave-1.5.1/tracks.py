"""Choix par langue, transfert des pistes et vérification du fichier assemblé."""
import json
import re
import subprocess
from pathlib import Path
from urllib.parse import urlsplit

from media_tools import explain, run

LANGUAGES = json.loads(Path(__file__).with_name("languages.json").read_text())
CODE = re.compile(r"[A-Za-z0-9][A-Za-z0-9_.-]{0,62}", re.ASCII)
CUE = re.compile(r"(?m)^\d+:\d\d:\d\d[,.]\d+\s+-->\s+\d+:\d\d:\d\d[,.]\d+[^\n]*\n[^\S\n]*\S")
TEXT_FORMATS = ("vtt", "srt", "ass", "ssa", "ttml", "dfxp")
YTDLP = ["yt-dlp", "--ignore-config", "--no-playlist", "--no-colors",
         "--socket-timeout", "15", "--retries", "2", "--extractor-retries", "1"]
LIVE_PROTOCOLS = {"http", "https", "m3u8", "m3u8_native"}


def metadata(url, cancelled):
    lines = []
    def collect(line):
        if line.startswith("{"):
            lines.append(line)
    # Certains extracteurs ne recherchent les légendes qu’avec --write-subs.
    # -J simule le téléchargement et conserve le catalogue des pistes dans le JSON.
    args = YTDLP + ["-J", "--write-subs", "--write-auto-subs", "--sub-langs", "^vb-unselected$",
                    "--", url]
    code, detail = run(args, cancelled, collect, timeout=70)
    if code or not lines:
        raise ValueError("Analyse des pistes impossible. " + explain(detail))
    info = json.loads(lines[-1])
    if info.get("_type", "video") != "video" or not info.get("formats"):
        raise ValueError("Le site ne fournit pas de formats pour cette vidéo.")
    return info


def selection(value):
    """Les demandes du panneau ne contiennent que des clés, jamais des URL de pistes."""
    if value is None:
        return None
    if not isinstance(value, dict):
        raise ValueError("Choix de pistes invalide.")
    selected = {}
    for kind, primary in (("audio", "defaultAudio"), ("subs", "defaultSub")):
        keys = value.get(kind, [])
        if not isinstance(keys, list) or len(keys) > 32:
            raise ValueError("Sélectionne au maximum 32 pistes de chaque type.")
        for key in keys:
            if not isinstance(key, str):
                raise ValueError("Identifiant de piste invalide.")
            parts = key.split(":", 1)
            valid = (len(parts) == 1 if kind == "audio" else
                     len(parts) == 2 and parts[0] in ("source", "auto"))
            if not valid or not CODE.fullmatch(parts[-1]):
                raise ValueError("Identifiant de piste invalide.")
        if len(set(keys)) != len(keys):
            raise ValueError("Une piste a été sélectionnée plusieurs fois.")
        default = value.get(primary, "")
        if not isinstance(default, str) or (default and default not in keys):
            raise ValueError("La piste par défaut doit faire partie de ta sélection.")
        selected[kind] = list(keys)
        selected[primary] = default or (keys[0] if kind == "audio" and keys else "")
    ident = value.get("mediaId", "")
    if not isinstance(ident, str) or (ident and not re.fullmatch(r"[A-Za-z0-9_-]{1,80}", ident)):
        raise ValueError("Identifiant de vidéo invalide.")
    selected["mediaId"] = ident
    if selected["subs"] and not selected["defaultSub"]:
        selected["defaultSub"] = selected["subs"][0]
    return selected if selected["audio"] or selected["subs"] else None


def iso(code):
    base = code.lower().split("-")[0].split("_")[0]
    return LANGUAGES.get(base, base if re.fullmatch("[a-z]{3}", base) else "und")


def hls_sub(entry):
    url = entry.get("url") or ""
    return (entry.get("ext") in (None, "vtt", "webvtt", "m3u8") and urlsplit(url).scheme in ("http", "https") and
            (entry.get("protocol") in ("m3u8", "m3u8_native") or urlsplit(url).path.endswith(".m3u8")))


def formats(info):
    result = []
    for fmt in info.get("formats", []):
        if fmt.get("has_drm") or not fmt.get("url") or fmt.get("ext") in ("mhtml", "images"):
            continue
        if fmt.get("vcodec") == fmt.get("acodec") == "none":
            continue
        if info.get("is_live") and (fmt.get("protocol") not in LIVE_PROTOCOLS or
                                    urlsplit(fmt["url"]).scheme not in ("http", "https")):
            continue
        result.append(fmt)
    return result


def catalog(info):
    audio, subs = {}, {}
    streams = formats(info)
    named = any(f.get("language") and f.get("acodec") != "none" for f in streams)
    for position, fmt in enumerate(streams):
        if fmt.get("acodec") == "none":
            continue
        lang = fmt.get("language") or "und"
        if not CODE.fullmatch(lang) or (lang == "und" and named and fmt.get("vcodec") != "none"):
            continue
        note = str(fmt.get("format_note") or "").lower()
        desc = lang.endswith("-desc") or "descriptive" in note or "audio description" in note
        lang = lang.removesuffix("-desc") if desc else lang
        role = "description" if desc else "commentary" if "commentary" in note else ""
        key = lang + {"description":"-desc", "commentary":"-commentary", "":""}[role]
        entry = audio.setdefault(key, dict(key=key, lang=lang, role=role, original=False, preference=-100))
        entry["original"] |= "original" in note
        priority = fmt.get("language_preference")
        entry["preference"] = max(entry["preference"], priority if priority is not None else -1)
        # Formats sont classés du moins au plus souhaitable par yt-dlp.
        # Préférer un flux audio seul évite de transférer une seconde image.
        rank = (fmt.get("vcodec") == "none", position)
        if "rank" not in entry or rank > entry["rank"]:
            entry.update(rank=rank, stream=fmt)
    for origin, field in (("source", "subtitles"), ("auto", "automatic_captions")):
        for lang, entries in (info.get(field) or {}).items():
            if lang in ("live_chat", "comments") or not CODE.fullmatch(lang):
                continue
            usable = [e for e in entries if isinstance(e, dict) and
                      (hls_sub(e) if info.get("is_live") else
                       e.get("ext") in TEXT_FORMATS and (e.get("url") or e.get("data")))]
            if usable:
                key = origin + ":" + lang
                subs[key] = dict(key=key, lang=lang, origin=origin, entries=usable,
                                 name=str(usable[-1].get("name") or "")[:100])
    return audio, subs


def preferred(audio):
    if not audio:
        return ""
    return max(audio, key=lambda k: (audio[k]["original"], audio[k]["preference"],
                                     not audio[k]["role"] and audio[k]["lang"] != "und"))


def public_catalog(info):
    audio, subs = catalog(info)
    return dict(audio=[{k: row[k] for k in ("key", "lang", "role", "original")} for row in audio.values()],
                subs=[{k: row[k] for k in ("key", "lang", "origin", "name")} for row in subs.values()],
                preferred=preferred(audio), live=bool(info.get("is_live")), mediaId=str(info["id"]))


def plan(info, choices, quality):
    if choices.get("mediaId") and choices["mediaId"] != str(info.get("id")):
        raise ValueError("La publication a changé. Ouvre-la et analyse ses pistes de nouveau.")
    audio, subs = catalog(info)
    audio_keys = list(choices["audio"])
    default = choices["defaultAudio"] or preferred(audio)
    if not audio_keys and default:
        audio_keys = [default]
    if default in audio_keys:
        audio_keys.remove(default)
        audio_keys.insert(0, default)
    for key in audio_keys + choices["subs"]:
        if key not in (subs if ":" in key else audio):
            raise ValueError("La piste « " + key + " » n’est plus disponible. Analyse de nouveau la vidéo et ajuste le choix.")
    videos = [f for f in formats(info) if f.get("vcodec") != "none"]
    if not videos:
        raise ValueError("Le site ne fournit aucune piste vidéo exploitable.")
    if quality != "max":
        limit = int(quality)
        below = [f for f in videos if f.get("height") and f["height"] <= limit]
        if below:
            videos = below
        else:
            smallest = min((f["height"] for f in videos if f.get("height")), default=None)
            if smallest:
                videos = [f for f in videos if f.get("height") == smallest]
    return videos[-1], [audio[k] for k in audio_keys], [subs[k] for k in choices["subs"]]


def title(row):
    lang = row["lang"]
    if lang == "und":
        lang = "Langue non précisée"
    if "origin" in row:
        detail = "sous-titres automatiques" if row["origin"] == "auto" else "sous-titres de la publication"
    else:
        detail = {"description":"audiodescription", "commentary":"commentaire"}.get(row["role"])
        detail = detail or ("audio original" if row["original"] else "audio")
    return f"{lang} · {detail}"


def tag_args(kind, rows, default):
    args = []
    for index, row in enumerate(rows):
        spec = f"{kind}:{index}"
        disposition = ["default"] if row["key"] == default else []
        if row.get("role") == "description":
            disposition.append("visual_impaired")
        args += ["-metadata:s:" + spec, "language=" + iso(row["lang"]),
                 "-metadata:s:" + spec, "title=" + title(row),
                 "-metadata:s:" + spec, "handler_name=" + title(row),
                 "-disposition:" + spec, "+".join(disposition) or "0"]
    return args


def streams_of(path):
    probe = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "stream=codec_type,codec_name,height",
                            "-of", "json", str(path)], capture_output=True, text=True)
    if probe.returncode:
        raise ValueError("FFprobe ne peut pas lire une des pistes reçues.")
    return json.loads(probe.stdout)["streams"]


def codec_attempts(fmt, video, audio, quality):
    resize = quality != "max" and video.get("height", 0) > int(quality)
    encode = resize or (fmt == "mp4" and video["codec_name"] not in ("h264", "hevc"))
    picture = ["-c:v", "libx264" if encode else "copy"]
    fallback = ["-c:v", "libx264"]
    if resize:
        scale = ["-vf", f"scale=-2:{int(quality)}"]
        picture += scale
        fallback += scale
    elif fmt == "mp4" and video["codec_name"] == "hevc":
        picture += ["-tag:v", "hvc1"]
    sound = ["-c:a", "copy"]
    if fmt == "mp4":
        for i, stream in enumerate(audio):
            if stream["codec_name"] != "aac":
                sound += [f"-c:a:{i}", "aac", f"-b:a:{i}", "192k"]
    aac = ["-c:a", "aac", "-b:a", "192k"]
    attempts = [picture + sound, picture + aac, fallback + aac]
    return list(dict.fromkeys(tuple(args) for args in attempts))


def verify(path, fmt, audio, subs, default_sub, quality):
    probe = subprocess.run(["ffprobe", "-v", "error", "-show_streams", "-show_format", "-of", "json", str(path)],
                           capture_output=True, text=True)
    if probe.returncode:
        raise ValueError("FFprobe ne peut pas lire le fichier assemblé.")
    data = json.loads(probe.stdout)
    expected = "mp4" if fmt == "mp4" else "matroska"
    streams = data["streams"]
    if expected not in data["format"]["format_name"].split(",") or sum(s["codec_type"] == "video" for s in streams) != 1:
        raise ValueError("Le contrôle final du conteneur ou de l’image a échoué.")
    if quality != "max" and any(s["height"] > int(quality) for s in streams if s["codec_type"] == "video"):
        raise ValueError("La hauteur de l’image dépasse la qualité demandée.")
    for kind, rows, default in (("audio", audio, audio[0]["key"] if audio else ""),
                                ("subtitle", subs, default_sub)):
        found = [s for s in streams if s["codec_type"] == kind]
        if len(found) != len(rows):
            raise ValueError("Le fichier assemblé ne contient pas toutes les pistes choisies.")
        for stream, row in zip(found, rows):
            tags = stream.get("tags", {})
            if tags.get("language", "und") != iso(row["lang"]):
                raise ValueError("La langue de la piste « " + row["key"] + " » ne correspond pas au choix.")
            if tags.get("handler_name" if fmt == "mp4" else "title") != title(row):
                raise ValueError("Le nom de la piste « " + row["key"] + " » n’a pas été conservé.")
            if bool(stream.get("disposition", {}).get("default")) != (row["key"] == default):
                raise ValueError("Le conteneur n’a pas conservé la piste par défaut choisie.")
            if kind == "subtitle" and stream["codec_name"] != ("mov_text" if fmt == "mp4" else "subrip"):
                raise ValueError("Le format de la piste de sous-titres est incorrect.")
            if fmt == "mp4" and kind == "audio" and stream["codec_name"] != "aac":
                raise ValueError("La piste audio MP4 n’a pas pu être enregistrée en AAC.")


def mux(temp, fmt, video, audio_inputs, sub_inputs, audio, subs, default_sub, update, cancelled, quality="max"):
    # Chaque entrée est (chemin, index du flux de ce type). Un fichier partagé, par
    # exemple une vidéo TikTok avec son, n’est ouvert qu’une fois.
    args = ["ffmpeg", "-nostdin", "-hide_banner", "-loglevel", "error", "-y"]
    paths = list(dict.fromkeys([video] + [path for path, _ in audio_inputs + sub_inputs]))
    for path in paths:
        args += ["-i", str(path)]
    args += ["-map", f"{paths.index(video)}:v:0"]
    for typ, entries in (("a", audio_inputs), ("s", sub_inputs)):
        for path, index in entries:
            args += ["-map", f"{paths.index(path)}:{typ}:{index}"]
    args += tag_args("a", audio, audio[0]["key"] if audio else "") + tag_args("s", subs, default_sub)
    tail = ["-c:s", "mov_text" if fmt == "mp4" else "srt"] if subs else []
    if fmt == "mp4":
        tail += ["-movflags", "+faststart"]
    target = temp / ("final." + fmt)
    update(message="Intégration des pistes dans le " + fmt.upper() + "…", percent=None)
    streams = {path: streams_of(path) for path in dict.fromkeys([video] + [path for path, _ in audio_inputs])}
    try:
        picture = next(s for s in streams[video] if s["codec_type"] == "video")
        sounds = [[s for s in streams[path] if s["codec_type"] == "audio"][i] for path, i in audio_inputs]
    except (StopIteration, IndexError):
        raise ValueError("Un flux reçu ne contient pas la piste annoncée par le site.") from None
    attempts = codec_attempts(fmt, picture, sounds, quality)
    for codecs in attempts:
        code, detail = run(args + list(codecs) + tail + [str(target)], cancelled)
        if not code:
            break
    if code:
        raise ValueError("FFmpeg n’a pas pu assembler les pistes. " + detail[-300:])
    verify(target, fmt, audio, subs, default_sub, quality)
    return target


def selected_video(job, temp, update, cancelled):
    update(message="Vérification des pistes disponibles…", percent=None)
    info = metadata(job["url"], cancelled)
    if info.get("is_live"):
        raise ValueError("Cette vidéo est en direct. Utilise « Enregistrer le direct ».")
    choices = job["tracks"]
    video, audio, subs = plan(info, choices, job["quality"])
    # Seul le service crée cet instantané. Le répertoire temporaire est privé
    # et supprimé à la fin de la tâche, y compris en cas d’annulation.
    snapshot = temp / "media.json"
    info["subtitles"] = {f"vb{i}": row["entries"] for i, row in enumerate(subs)}
    info["automatic_captions"] = {}
    for key in ("requested_subtitles", "requested_formats", "requested_downloads"):
        info.pop(key, None)
    snapshot.write_text(json.dumps(info), encoding="utf-8")
    base = YTDLP + ["--load-info-json", str(snapshot)]
    sub_inputs = []
    for i, row in enumerate(subs):
        label = "Sous-titres « " + row["key"] + " »"
        update(message=f"{label} · {i + 1}/{len(subs)}", percent=None)
        args = base + ["--skip-download", "--write-subs", "--sub-langs", f"vb{i}",
                       "--sub-format", "/".join(TEXT_FORMATS), "--convert-subs", "srt",
                       "-P", str(temp), "-o", "legende.%(ext)s"]
        refused = []
        def watch_sub(line):
            if "HTTP Error 429" in line or "HTTP Error 403" in line:
                refused.append("Le site limite l’accès à cette légende. Réessaie plus tard ou retire cette piste.")
        code, detail = run(args, cancelled, watch_sub)
        path = temp / f"legende.vb{i}.srt"
        if refused and (code or not path.is_file()):
            raise ValueError(label + ". " + refused[0])
        if code:
            raise ValueError(label + " introuvables ou refusés. " + explain(detail))
        if not path.is_file() or not CUE.search(path.read_text(encoding="utf-8-sig", errors="replace")):
            raise ValueError(label + " absents, vides ou refusés. Réessaie ou retire cette piste.")
        sub_inputs.append((path, 0))

    targets = {}
    for stream in [video] + [row["stream"] for row in audio]:
        ident = str(stream["format_id"])
        if ident in targets:
            continue
        # Identifiant extrait du catalogue. Un sélecteur exact permet aussi les
        # identifiants dont le nom contient des tirets ou des points.
        if not CODE.fullmatch(ident):
            raise ValueError("La plateforme utilise un identifiant de format non pris en charge.")
        number = len(targets)
        name = f"flux-{number}"
        label = "Transfert de l’image" if not number else "Transfert de la piste audio " + str(number)
        update(message=label, percent=None)
        def progress(line):
            if line.startswith("PROG "):
                match = re.search(r"([0-9.]+)%", line)
                if match:
                    update(message=label, percent=min(float(match[1]), 100))
        args = base + ["--no-simulate", "--newline", "--progress", "--progress-delta", "0.5",
                       "--progress-template", "download:PROG %(progress._percent_str)s", "-f", ident,
                       "-P", str(temp), "-o", name + ".%(ext)s"]
        code, detail = run(args, cancelled, progress)
        files = list(temp.glob(name + ".*"))
        if code or len(files) != 1 or not files[0].stat().st_size:
            raise ValueError(label + " impossible. " + explain(detail))
        targets[ident] = files[0]
    audio_inputs = [(targets[str(row["stream"]["format_id"])], 0) for row in audio]
    result = mux(temp, job["format"], targets[str(video["format_id"])], audio_inputs, sub_inputs,
                 audio, subs, choices["defaultSub"], update, cancelled, job["quality"])
    label = re.sub(r"[/\\:\x00-\x1f]", " ", str(info.get("title") or job.get("title") or "Vidéo")).strip(". ")
    label = (label or "Vidéo").encode("utf-8")[:140].decode("utf-8", "ignore")
    media_id = re.sub(r"[^A-Za-z0-9_-]", "", str(info.get("id") or ""))[:50]
    return result, label + (f" [{media_id}]" if media_id else "")
