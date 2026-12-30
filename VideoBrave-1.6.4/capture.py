from media_tools import checkpoint
import json
import subprocess
import os
import re
import tempfile
from datetime import datetime
from pathlib import Path

from download import Cancelled, convert, publish, run

def source(job):
    return Path(job["folder"])/(".videobrave-"+job["id"]+".webm")

def append(job, offset, data):
    path = source(job)
    with path.open("r+b") as f:
        end = f.seek(0,os.SEEK_END)
        if end != offset:
            if 0 <= offset <= end-len(data):
                f.seek(offset)
                if f.read(len(data)) == data:
                    return end
            raise ValueError("Morceau reçu dans le désordre.")
        try:
            f.write(data)
            f.flush()
        except OSError:
            f.truncate(offset)
            raise
        return offset+len(data)

def close_job(job, explanation=""):
    raw=source(job)
    job["recording"]=False
    if job.get("discard"):
        raw.unlink(missing_ok=True)
        if job.pop("controlTarget",None)=="skipped":
            job.update(state="skipped",restartFromTab=True,message="À reprendre dans le lecteur. Replace la vidéo au début pour l’enregistrer en entier.")
        else:
            job.update(state="cancelled",message="Enregistrement annulé.")
    elif raw.is_file() and raw.stat().st_size:
        if job.get("live"): job["finalizeFirst"]=True
        job.update(state="queued",message="Capture reçue. Préparation du fichier…",captureNote=explanation)
    else:
        raw.unlink(missing_ok=True)
        job.update(state="error",message=explanation or "Aucune image reçue de Brave.")

def finalize(job,update,cancelled):
    raw=source(job)
    on_x = bool(job.get("xMedia"))
    youtube = job.get("captureKind") == "youtube-playback"
    try:
        with tempfile.TemporaryDirectory(dir=job["folder"],prefix=".videobrave-final-") as tmp:
            temp=Path(tmp)
            original=raw
            if on_x and job.get("captureNote"):
                # Les derniers octets peuvent s’arrêter au milieu d’un paquet WebM.
                salvage = temp/"partie.mkv"
                code, _ = run(["ffmpeg","-nostdin","-v","error","-y","-fflags","+discardcorrupt",
                               "-err_detect","ignore_err","-i",str(raw),"-map","0:v:0","-map","0:a?",
                               "-c","copy",str(salvage)], cancelled)
                if salvage.is_file() and salvage.stat().st_size:
                    import xmedia
                    try:
                        if any(s["codec_type"]=="video" for s in xmedia.streams_of(salvage)):
                            original=salvage
                    except ValueError:
                        pass
            if on_x and job["xMedia"]["audio"]=="no" and job["xMedia"]["allowSilent"]:
                silent=temp/"muet.mkv"
                code,_=run(["ffmpeg","-nostdin","-v","error","-y","-i",str(original),"-map","0:v:0","-c","copy",str(silent)],cancelled)
                if code:
                    raise ValueError("La préparation de l’enregistrement muet a échoué.")
                original=silent
            # Produire un MP4 H.264/AAC pour la lecture dans QuickTime et respecter
            # la hauteur choisie sans agrandir la source.
            if job["format"]=="mp4" or job["quality"]!="max":
                encode_input=original
                original=temp/"encode.mkv"
                height="ih" if job["quality"]=="max" else f"min(ih,{int(job['quality'])})"
                update(message="Conversion de l’enregistrement de l’onglet…",percent=None)
                args=["ffmpeg","-nostdin","-loglevel","error","-y","-i",str(encode_input),"-map","0:v:0","-map","0:a?",
                      "-vf",f"scale=-2:'trunc(({height})/2)*2'","-c:v","libx264","-preset","veryfast","-pix_fmt","yuv420p",
                      "-c:a","aac","-b:a","160k",str(original)]
                code,info=run(args,cancelled)
                if code: raise ValueError("Conversion de la capture impossible. "+info[-250:])
            result=convert(original,temp,job["format"],update,cancelled)
            checkpoint(cancelled)
            title=re.sub(r"[/\\:\x00-\x1f]"," ",job["title"])[:60].strip(". ") or ("Lecture YouTube" if youtube else "TikTok LIVE")
            while len(title.encode())>140: title=title[:-1]
            name=f"{title} - {datetime.now():%Y-%m-%d %H-%M-%S}.{job['format']}"
            if on_x:
                import xmedia
                probe = subprocess.run(["ffprobe","-v","error","-show_entries","format=duration","-of","json",str(result)],
                                       capture_output=True,text=True,check=True)
                seconds = float(json.loads(probe.stdout).get("format",{}).get("duration") or 0)
                note = job.get("captureNote","")
                silent = False
                if xmedia.has_audio(result) and not job["xMedia"]["allowSilent"]:
                    def peaks(line):
                        nonlocal silent
                        if "Peak level dB:" in line:
                            silent = line.endswith("-inf")
                    code, _ = run(["ffmpeg","-nostdin","-hide_banner","-nostats","-i",str(result),"-vn",
                                   "-af","astats=reset=0:measure_perchannel=none:measure_overall=Peak_level",
                                   "-f","null","-"],cancelled,peaks)
                    if code:
                        raise ValueError("Le contrôle sonore de la capture a échoué. Les fragments sont conservés.")
                xmedia.store_video(job,result,update,cancelled,duration=seconds,partial=bool(note),
                                   message=note,silent_capture=silent)
                raw.unlink(missing_ok=True)
                return
            if job.get("filename"):
                name = job["filename"]+"."+job["format"]
            path=publish(result,Path(job["folder"])/name)
        update(state="done",path=path,message=job.get("captureNote",""))
    except Cancelled:
        keep_source=job.get("controlTarget")=="skipped"
        update(state="cancelled",message="Enregistrement annulé.")
        if keep_source: return
    else:
        raw.unlink(missing_ok=True)
    if cancelled.is_set():raw.unlink(missing_ok=True)
