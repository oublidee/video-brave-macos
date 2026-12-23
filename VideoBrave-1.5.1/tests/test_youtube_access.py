"""Reproduit le refus d’âge et l’enregistrement de lecture dans un service isolé."""
import json
import os
import socket
import subprocess
import sys
import tempfile
import threading
import time
import unittest
import urllib.error
import urllib.request
from pathlib import Path
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from media_tools import YouTubeAgeRequired, run
from service import Library

URL = "https://www.youtube.com/watch?v=abcdefghijk"
AGE_LINE = "ERROR: [youtube] abcdefghijk: Sign in to confirm your age. This video may be inappropriate for some users."


class AccessTests(unittest.TestCase):
    def setUp(self):
        directory = tempfile.TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        self.root = Path(directory.name)
        self.bin = self.root/"bin"
        self.bin.mkdir()
        self.env = {**os.environ, "PYTHONDONTWRITEBYTECODE":"1", "PATH":str(self.bin) + os.pathsep + os.environ["PATH"]}
        self.replace_extractor(AGE_LINE)

    def replace_extractor(self, message):
        # Une sortie plus longue que le tampon de diagnostic ne doit pas masquer la cause.
        stub = self.bin/"yt-dlp"
        stub.write_text("#!/bin/sh\ncat <<'VB'\n" + message + "\n" + "."*1800 + "\nVB\nexit 1\n")
        stub.chmod(0o700)

    def start_service(self):
        with socket.socket() as sock:
            sock.bind(("127.0.0.1",0))
            port = sock.getsockname()[1]
        cfg = dict(port=port,token="test-local",origin="chrome-extension://test")
        (self.root/"connexion.json").write_text(json.dumps(cfg))
        self.endpoint = f"http://127.0.0.1:{port}"
        self.headers = {"Content-Type":"application/json","Authorization":"Bearer "+cfg["token"],"Origin":cfg["origin"]}
        self.http = urllib.request.build_opener(urllib.request.ProxyHandler({}))
        proc = subprocess.Popen([sys.executable, "-B", str(ROOT/"service.py"), str(self.root)], env=self.env)
        def stop():
            proc.terminate()
            proc.wait(timeout=5)
        self.addCleanup(stop)
        deadline = time.monotonic() + 8
        while True:
            try:
                self.post(dict(type="status"))
                break
            except urllib.error.URLError:
                if time.monotonic() > deadline:
                    self.fail("Le service de test ne démarre pas.")
                time.sleep(.05)
        self.post(dict(type="path",folder=str(self.root)))

    def post(self, body):
        req=urllib.request.Request(self.endpoint+"/video",data=json.dumps(body).encode(),headers=self.headers)
        with self.http.open(req,timeout=10) as response:
            return json.load(response)

    def wait_state(self, ident, target):
        deadline = time.monotonic()+15
        while time.monotonic() < deadline:
            job = next(j for j in self.post(dict(type="status"))["jobs"] if j["id"] == ident)
            if job["state"] in (target,"error","done"):
                self.assertEqual(job["state"],target,job.get("message"))
                return job
            time.sleep(.05)
        self.fail("La file n’a pas finalisé la tâche.")

    def test_refus_age_telechargement_analyse_et_direct(self):
        self.start_service()
        for live in (False, True):
            self.post(dict(type="add",url=URL,title="Essai",live=live))
            ident = self.post(dict(type="status"))["jobs"][-1]["id"]
            job = self.wait_state(ident,"error")
            self.assertEqual(job["errorCode"],YouTubeAgeRequired.code)
            self.assertIn("Enregistrer la lecture",job["message"])
            self.assertNotIn("ERROR:",job["message"])
        with self.assertRaises(urllib.error.HTTPError) as err:
            self.post(dict(type="tracks",url=URL))
        with err.exception as response:
            result = json.load(response)
        self.assertEqual(result["code"],YouTubeAgeRequired.code)
        self.assertIn("confirmation d’âge",result["error"])

    def test_limitation_reseau_distincte_de_la_verification_age(self):
        self.replace_extractor("ERROR: [youtube] HTTP Error 429: Too Many Requests")
        with patch.dict(os.environ,self.env):
            code,_ = run(["yt-dlp"], threading.Event())
        self.assertNotEqual(code,0)

    def test_ancien_message_de_la_15(self):
        state=dict(folder=str(self.root),format="mkv",quality="1080",jobs=[
            dict(id="old",url=URL,state="error",message="Le site limite l’accès.\n"+AGE_LINE),
            dict(id="other",url=URL,state="error",message="Connexion interrompue.")])
        (self.root/"etat-v1.1.json").write_text(json.dumps(state))
        lib=Library(self.root)
        first,other=lib.request(dict(type="status"))["jobs"]
        self.assertEqual(first["errorCode"],YouTubeAgeRequired.code)
        self.assertNotIn("ERROR:",first["message"])
        self.assertNotIn("errorCode",other)
        self.assertEqual(lib.data["format"],"mkv")

    def test_capture_youtube_mp4_mkv_et_options_du_lecteur(self):
        self.start_service()
        sample = self.root/"extrait.webm"
        subprocess.run(["ffmpeg","-v","error","-f","lavfi","-i","testsrc2=size=128x72:rate=12:duration=1.5",
                        "-f","lavfi","-i","sine=frequency=880:duration=1.5","-c:v","libvpx","-c:a","libopus",
                        str(sample)],check=True)
        chunk=sample.read_bytes()
        for fmt in ("mp4","mkv"):
            with self.subTest(format=fmt):
                self.post(dict(type="format",format=fmt))
                ident=self.post(dict(type="capture-start",kind="youtube-playback",url=URL,title="Lecture"))["id"]
                with self.assertRaises(urllib.error.HTTPError) as other:
                    self.post(dict(type="capture-start",kind="youtube-playback",url=URL))
                other.exception.close()
                for _ in range(2):
                    req=urllib.request.Request(self.endpoint+"/capture",data=chunk,headers={
                        **self.headers,"Content-Type":"application/octet-stream","X-Capture":ident,"X-Offset":"0"})
                    with self.http.open(req,timeout=5) as response:
                        self.assertEqual(response.status,200)
                self.post(dict(type="finish",id=ident))
                self.assertTrue(self.post(dict(type="capture-control",id=ident))["stop"])
                self.post(dict(type="capture-end",id=ident))
                job=self.wait_state(ident,"done")
                self.assertEqual(job["captureKind"],"youtube-playback")
                self.assertFalse(job["live"])
                self.assertEqual(job["url"],URL)
                self.assertEqual(job["bytes"],len(chunk))
                self.assertNotIn("tracks",job)
                output=Path(job["path"])
                self.assertEqual(output.suffix,"."+fmt)
                info=json.loads(subprocess.check_output(["ffprobe","-v","error","-show_streams","-show_format",
                                                         "-of","json",str(output)]))
                self.assertEqual([s["codec_type"] for s in info["streams"]],["video","audio"])
                self.assertAlmostEqual(float(info["format"]["duration"]),1.5,delta=.2)
                self.assertFalse(any(self.root.glob(".videobrave-*")))

    def test_annuler_et_refuser_une_url_differente(self):
        lib = Library(self.root)
        lib.request(dict(type="path",folder=str(self.root)))
        for unsafe in ("https://www.youtube.com/","https://www.tiktok.com/@exemple/live",URL+"&t=7","https://example.org/"):
            with self.subTest(url=unsafe), self.assertRaises(ValueError):
                lib.request(dict(type="capture-start",kind="youtube-playback",url=unsafe))
        ident = lib.request(dict(type="capture-start",kind="youtube-playback",url=URL))["id"]
        lib.append_capture(ident,0,b"test")
        lib.request(dict(type="cancel",id=ident))
        lib.request(dict(type="capture-end",id=ident))
        self.assertEqual(lib.data["jobs"][0]["state"],"cancelled")
        self.assertFalse(any(self.root.glob(".videobrave-*")))
