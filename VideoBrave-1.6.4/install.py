import base64
import hashlib
import json
import os
import plistlib
import secrets
import shutil
import socket
import subprocess
import sys
import time
import urllib.request
from pathlib import Path

root = Path.home()/"Library/Application Support/VideoBrave"
ext = root/"Extension"
label = "fr.videobrave.service"
domain = "gui/"+str(os.getuid())
plist = Path.home()/"Library/LaunchAgents"/(label+".plist")
conf = root/"connexion.json"
source = Path(__file__).resolve().parent
ctl = "/bin/launchctl"

def main():
    os.umask(0o077)
    root.mkdir(parents=True,exist_ok=True)
    key = json.loads((source/"Extension/manifest.json").read_text())["key"]
    digest = hashlib.sha256(base64.b64decode(key)).hexdigest()[:32]
    ext_id = "".join(chr(97+int(x,16)) for x in digest)
    cfg = json.loads(conf.read_text()) if conf.exists() else {}
    # Stopper seulement notre propre service lors de la mise à jour.
    if subprocess.run([ctl,"print",domain+"/"+label],capture_output=True).returncode == 0:
        subprocess.run([ctl,"bootout",domain+"/"+label],check=True)
    with socket.socket() as probe:
        probe.bind(("127.0.0.1",0))
        port = probe.getsockname()[1]
    cfg.update(origin="chrome-extension://"+ext_id,port=port,token=secrets.token_urlsafe(32))
    for filename in ("service.py","download.py","capture.py","media_tools.py","tracks.py","xmedia.py","channels.py","youtube_index.py","languages.json"):
        shutil.copyfile(source/filename,root/filename)
    conf.write_text(json.dumps(cfg))
    plist.parent.mkdir(parents=True,exist_ok=True)
    entry = dict(Label=label,ProgramArguments=[sys.executable,str(root/"service.py"),str(root)],
                 EnvironmentVariables={"PATH":os.environ["PATH"]},RunAtLoad=True,KeepAlive=True,
                 StandardErrorPath=str(root/"service.log"))
    plist.write_bytes(plistlib.dumps(entry))
    subprocess.run([ctl,"bootstrap",domain,str(plist)],check=True)
    http = urllib.request.build_opener(urllib.request.ProxyHandler({}))
    req = urllib.request.Request(f"http://127.0.0.1:{port}/video",data=b'{"type":"status"}',
            headers={"Authorization":"Bearer "+cfg["token"],"Content-Type":"application/json","Origin":cfg["origin"]})
    for attempt in range(30):
        try:
            with http.open(req,timeout=1) as res:
                if json.load(res).get("version") == "1.6.4":
                    break
        except OSError:
            pass
        time.sleep(.3)
    else:
        log=root/"service.log"
        detail=log.read_text(errors="replace")[-1200:] if log.exists() else ""
        raise SystemExit("Le test de connexion au service 1.6.4 a échoué. "+detail)
    shutil.copytree(source/"Extension",ext,dirs_exist_ok=True)
    (ext/"connexion.json").write_text(json.dumps(cfg))
    print("Connexion locale 1.6.4 vérifiée.")
    print("Première installation : dans brave://extensions, active le Mode développeur, puis clique sur Charger l’extension non empaquetée. Sélectionne ce dossier :")
    print(ext)
    print("Installation existante : clique sur ↻ sur la carte Vidéo Brave, puis recharge les onglets YouTube, TikTok et X.com ouverts.")

if __name__ == "__main__":
    main()
