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
        job.update(state="cancelled",message="Enregistrement annulé.")
    elif raw.is_file() and raw.stat().st_size:
        job.update(state="queued",message="Capture reçue. Préparation du fichier…",captureNote=explanation)
    else:
        raw.unlink(missing_ok=True)
        job.update(state="error",message=explanation or "Aucune image reçue de Brave.")

def finalize(job,update,cancelled):
    raw=source(job)
    youtube = job.get("captureKind") == "youtube-playback"
    try:
        with tempfile.TemporaryDirectory(dir=job["folder"],prefix=".videobrave-final-") as tmp:
            temp=Path(tmp)
            original=raw
            # Produire un MP4 H.264/AAC pour la lecture dans QuickTime et respecter
            # la hauteur choisie sans agrandir la source.
            if job["format"]=="mp4" or job["quality"]!="max":
                original=temp/"encode.mkv"
                height="ih" if job["quality"]=="max" else f"min(ih,{int(job['quality'])})"
                update(message="Conversion de l’enregistrement YouTube…" if youtube else "Conversion de la capture TikTok…",percent=None)
                args=["ffmpeg","-nostdin","-loglevel","error","-y","-i",str(raw),"-map","0:v:0","-map","0:a?",
                      "-vf",f"scale=-2:'trunc(({height})/2)*2'","-c:v","libx264","-preset","veryfast","-pix_fmt","yuv420p",
                      "-c:a","aac","-b:a","160k",str(original)]
                code,info=run(args,cancelled)
                if code: raise ValueError("Conversion de la capture impossible. "+info[-250:])
            result=convert(original,temp,job["format"],update,cancelled)
            if cancelled.is_set(): raise Cancelled()
            title=re.sub(r"[/\\:\x00-\x1f]"," ",job["title"])[:60].strip(". ") or ("Lecture YouTube" if youtube else "TikTok LIVE")
            while len(title.encode())>140: title=title[:-1]
            name=f"{title} - {datetime.now():%Y-%m-%d %H-%M-%S}.{job['format']}"
            path=publish(result,Path(job["folder"])/name)
        update(state="done",path=path,message=job.get("captureNote",""))
    except Cancelled:
        update(state="cancelled",message="Enregistrement annulé.")
    else:
        raw.unlink(missing_ok=True)
    if cancelled.is_set():raw.unlink(missing_ok=True)
