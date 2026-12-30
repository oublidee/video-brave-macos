"""Lancer le véritable service dans un dossier isolé, sans enregistrer de LaunchAgent."""
import contextlib
import io
import json
import os
import plistlib
import subprocess
import sys
import tempfile
import unittest
import urllib.request
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import install


class InstallationTest(unittest.TestCase):
    def test_premiere_installation_et_reprise_dans_un_compte_isole(self):
        real_run = subprocess.run
        original_umask = os.umask(0o077)
        self.addCleanup(os.umask, original_umask)
        with tempfile.TemporaryDirectory() as d:
            base = Path(d)
            root = base/"Application Support"/"VideoBrave"
            ext = root/"Extension"
            plist = base/"LaunchAgents"/"fr.videobrave.service.plist"
            conf = root/"connexion.json"
            processes = []
            def stop():
                if processes:
                    p = processes.pop()
                    p.terminate()
                    p.wait(timeout=5)
            def launch(args, **opts):
                if args[0] != install.ctl:
                    return real_run(args, **opts)
                verb = args[1]
                if verb == "print":
                    return subprocess.CompletedProcess(args, 0 if processes else 1)
                if verb == "bootout":
                    stop()
                elif verb == "bootstrap":
                    spec = plistlib.loads(Path(args[-1]).read_bytes())
                    self.assertEqual(spec["Label"], "fr.videobrave.service")
                    processes.append(subprocess.Popen(spec["ProgramArguments"], env={**os.environ,"PYTHONDONTWRITEBYTECODE":"1"},
                                                      stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL))
                else:
                    self.fail("Commande launchctl inattendue")
                return subprocess.CompletedProcess(args, 0)
            try:
                with patch.multiple(install, root=root, ext=ext, plist=plist, conf=conf), patch.object(install.subprocess, "run", launch):
                    for attempt in range(2):
                        with contextlib.redirect_stdout(io.StringIO()) as out:
                            install.main()
                        self.assertIn("Connexion locale 1.6.4 vérifiée", out.getvalue())
                        self.assertEqual(json.loads((ext/"manifest.json").read_text())["version"], "1.6.4")
                        cfg = json.loads((ext/"connexion.json").read_text())
                        self.assertEqual(cfg, json.loads(conf.read_text()))
                        self.assertEqual(cfg["origin"], "chrome-extension://bmdenddpnbmcpekpohlidkbkebjffjhd")
                        def request(body):
                            req=urllib.request.Request(f'http://127.0.0.1:{cfg["port"]}/video',
                                data=json.dumps(body).encode(),headers={"Content-Type":"application/json","Authorization":"Bearer "+cfg["token"],"Origin":cfg["origin"]})
                            http=urllib.request.build_opener(urllib.request.ProxyHandler({}))
                            with http.open(req,timeout=3) as response:
                                return json.load(response)
                        if not attempt:
                            request(dict(type="path", folder=str(base)))
                        self.assertEqual(request(dict(type="status"))["folder"], str(base))
                        self.assertTrue(all((ext/name).is_file() for name in ("tracks.js","catalogue.html","catalogue.js","profile-source.js","profile-reader.js","profiles.js")))
                        self.assertTrue(all((root/name).is_file() for name in ("tracks.py","languages.json","media_tools.py","channels.py","youtube_index.py")))
            finally:
                stop()
