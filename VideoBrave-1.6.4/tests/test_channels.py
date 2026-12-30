"""Lots de profils, commandes de la file et reprise, sur des fichiers de synthèse."""
import base64
import io
import sys
import tempfile
import threading
import time
import unittest
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
import capture
import channels
import media_tools
import service

YOUTUBE = "https://www.youtube.com/@atelier"
TIKTOK = "https://www.tiktok.com/@atelier"
XCOM = "https://x.com/atelier"


def video(n, name="Essai"):
    return dict(url="https://www.youtube.com/watch?v="+str(n).zfill(11),kind="video",name=name)


class ChannelTests(unittest.TestCase):
    def setUp(self):
        tmp=tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root=Path(tmp.name)
        self.dest=self.root/"Mes médias"
        self.dest.mkdir()
        self.lib=service.Library(self.root)
        self.send("path",folder=str(self.dest))

    def send(self,op,**params):
        return self.lib.request(dict(type=op,**params))

    def prepare(self,items,batch="lot",part=0,parts=1,profile=YOUTUBE):
        return self.send("channel-part",batch=batch,part=part,parts=parts,profile=profile,items=items)

    def test_maximum_par_defaut_global_et_sans_limite(self):
        def part(batch, n, rows, **params):
            return self.send("channel-part", batch=batch, profile=YOUTUBE, part=n, parts=2, items=rows, **params)
        first=[video(i) for i in range(80)]
        for batch, opts in (("normal", {}), ("libre", {"limit": 0})):
            part(batch, 0, first, **opts)
            part(batch, 1, [video(i) for i in range(79,106)], **opts)
        with self.assertRaisesRegex(ValueError, "maximum de 100"):
            self.send("channel-commit",batch="normal")
        self.assertFalse(self.lib.data["jobs"])
        with self.assertRaisesRegex(ValueError, "changé"):
            part("normal", 0, first, limit=0)
        self.assertEqual(self.send("channel-commit",batch="libre")["added"],106)
        self.assertEqual(self.send("channel-commit",batch="libre")["added"],106)
        for invalid in (-1, 1.5, True, None, "20", 2**53):
            with self.assertRaisesRegex(ValueError, "invalide"):
                part("invalide",0,first,limit=invalid)
        for n in range(2):
            part("deux",n,[video(n),video(1)],limit=2)
        self.assertEqual(self.send("channel-commit",batch="deux")["added"],2)

    def test_maximum_applique_aussi_au_fil_xcom(self):
        rows=[dict(post=XCOM+"/status/101",slot=i,kind="video",audio="yes",name="Fichier") for i in range(1,4)]
        for action in ("x-plan","x-add"):
            with self.assertRaisesRegex(ValueError, "maximum de 2"):
                self.send(action,batch="fil",limit=2,items=rows)
        self.assertFalse(self.lib.data["jobs"])
        self.assertEqual(self.send("x-add",batch="fil",limit=2,items=[rows[0],rows[0],rows[1]])["added"],2)

    def test_parties_atomiques_doublons_noms_recu_persistant(self):
        (self.dest/"Essai.mp4").write_bytes(b"fichier precedent")
        self.prepare([video(1),video(2)],parts=2)
        with self.assertRaisesRegex(ValueError,"incomplète"):
            self.send("channel-commit",batch="lot")
        with self.assertRaises(ValueError):
            self.prepare([video(9)],parts=2)
        self.prepare([video(2),video(3)],part=1,parts=2)
        self.assertEqual(self.send("status")["jobs"],[])
        with patch.object(self.lib,"persist",side_effect=OSError("disque plein")):
            with self.assertRaises(OSError): self.send("channel-commit",batch="lot")
        self.assertFalse(self.lib.data["jobs"])
        self.assertEqual(self.send("channel-commit",batch="lot")["added"],3)
        self.assertEqual([j["outputName"] for j in self.lib.data["jobs"]],[f"Essai ({n}).mp4" for n in (2,3,4)])
        self.lib=service.Library(self.root)
        self.assertTrue(self.prepare([video(1)])["committed"])
        self.assertEqual(len(self.lib.data["jobs"]),3)
        self.assertEqual((self.dest/"Essai.mp4").read_bytes(),b"fichier precedent")

    def test_profil_et_origine_des_medias(self):
        for url in (XCOM,TIKTOK,YOUTUBE,"https://www.youtube.com/@caf%C3%A9","https://www.youtube.com/@%E0%A4%A8%E0%A4%BE%E0%A4%AE"):
            self.assertIn(channels.profile_site(url),("x","tiktok","youtube"))
        for url in ("https://x.com/home","https://x.com/intent","https://x.com/atelier/status/12",TIKTOK+"/video/12","https://www.youtube.com/watch?v=01234567890",YOUTUBE+"?next=1"):
            with self.assertRaises(ValueError): channels.profile_site(url)
        with self.assertRaises(ValueError):
            self.prepare([dict(kind="video",url="https://www.tiktok.com/@voisin/video/123",name="Autre")],profile=TIKTOK)
        item=dict(kind="photo",url=TIKTOK+"/photo/123",name="Image",slot=1,asset="https://p16.tiktokcdn.com/img/image.webp")
        for raw in ("https://p16.tiktokcdn.com.invalid/img","https://p16.tiktokcdn.com@invalid/img","http://p16.tiktokcdn.com/img"):
            with self.assertRaises(ValueError): self.prepare([{**item,"asset":raw}],profile=TIKTOK)
        self.prepare([item],profile=TIKTOK)
        self.assertEqual(self.send("channel-commit",batch="lot")["added"],1)

    def test_photo_reelle_type_png_et_nom_libre(self):
        # Pixel transparent créé pour le test.
        png=base64.b64decode("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jX1sAAAAASUVORK5CYII=")
        row=dict(kind="photo",url="https://www.youtube.com/post/AbcDeFgHi",slot=1,asset="https://yt3.ggpht.com/image",name="Image")
        self.prepare([row])
        self.send("channel-commit",batch="lot")
        job=self.lib.data["jobs"][0]
        (self.dest/"Image.png").write_bytes(b"precedent")
        response=io.BytesIO(png)
        response.headers={"Content-Length":str(len(png))}
        with patch("channels.urllib.request.build_opener") as client:
            client.return_value.open.return_value=response
            channels.download_photo(job,job.update,media_tools.TransferControl())
        self.assertEqual(job["state"],"done")
        self.assertEqual(Path(job["path"]).name,"Image (2).png")
        self.assertEqual(Path(job["path"]).read_bytes(),png)
        self.assertEqual((self.dest/"Image.png").read_bytes(),b"precedent")

    def test_pause_persistante_passer_reprendre_stopper_un_seul_lot(self):
        self.prepare([video(i) for i in range(5)])
        self.send("channel-commit",batch="lot")
        self.prepare([video(6)],batch="voisin")
        self.send("channel-commit",batch="voisin")
        jobs=self.lib.data["jobs"]
        done=self.dest/"Déjà terminé.mp4"
        done.write_bytes(b"termine")
        jobs[0].update(state="done",path=str(done))
        self.send("queue-pause")
        self.send("skip",id=jobs[1]["id"])
        self.lib=service.Library(self.root)
        jobs=self.lib.data["jobs"]
        self.assertIsNone(self.lib.next_job())
        self.assertEqual(jobs[1]["state"],"skipped")
        self.send("queue-resume")
        self.assertEqual(self.lib.next_job()["id"],jobs[2]["id"])
        self.send("resume-item",id=jobs[1]["id"])
        self.assertEqual(self.lib.next_job()["id"],jobs[1]["id"])
        self.send("stop-batch",batch="lot")
        self.assertEqual([j["state"] for j in jobs],["done"]+["cancelled"]*4+["queued"])
        self.assertEqual(self.lib.next_job()["batch"],"voisin")
        self.assertEqual(done.read_bytes(),b"termine")

    def test_worker_actif_suspend_le_transfert_et_passe_au_suivant(self):
        self.prepare([video(1),video(2)])
        self.send("channel-commit",batch="lot")
        first,second=self.lib.data["jobs"]
        ready=threading.Event()
        stopped=threading.Event()
        class EndWorker(Exception):
            pass
        next_job=self.lib.next_job
        def read_next():
            if stopped.is_set(): raise EndWorker()
            return next_job()
        def transfer(job,update,control,finish):
            if job["id"]==second["id"]:
                update(state="done");stopped.set()
                return
            directory=Path(job["folder"])
            command=[sys.executable,"-u","-c","import time\nfor i in range(600):\n print(i,flush=True)\n time.sleep(.025)"]
            def progress(line):
                (directory/"position").write_text(line)
                if int(line)>0: ready.set()
            media_tools.run(command,control,progress)
        def run_worker():
            try: self.lib.work()
            except EndWorker: pass
        with patch.object(self.lib,"next_job",side_effect=read_next), patch.object(service,"download",side_effect=transfer):
            w=threading.Thread(target=run_worker,daemon=True)
            w.start()
            try:
                self.assertTrue(ready.wait(4))
                self.send("queue-pause")
                time.sleep(.1)
                position=(self.dest/"position").read_text()
                time.sleep(.14)
                self.assertEqual((self.dest/"position").read_text(),position)
                self.send("queue-resume")
                end=time.monotonic()+3
                while (self.dest/"position").read_text()==position and time.monotonic()<end: time.sleep(.02)
                self.assertNotEqual((self.dest/"position").read_text(),position)
                self.send("queue-pause")
                self.send("skip",id=first["id"])
                end=time.monotonic()+4
                while first["state"]!="skipped" and time.monotonic()<end: time.sleep(.02)
                self.assertEqual(first["state"],"skipped")
                self.assertEqual(second["state"],"queued")
                self.send("queue-resume")
                w.join(4)
                self.assertFalse(w.is_alive())
                self.assertEqual(second["state"],"done")
            finally:
                stopped.set()
                with self.lib.lock:
                    self.lib.cancel.set()
                    self.lib.lock.notify_all()
                w.join(3)

    def test_direct_tiktok_du_profil_et_fin_prioritaire_en_pause(self):
        live=dict(kind="live",name="Mon direct",url=TIKTOK+"/live")
        self.prepare([live],profile=TIKTOK)
        self.send("channel-commit",batch="lot")
        job=self.lib.data["jobs"][0]
        self.assertEqual(job["state"],"reader")
        self.send("queue-pause")
        self.send("capture-start",kind="tiktok-live",url=live["url"],resumeId=job["id"])
        self.assertFalse(self.send("capture-control",id=job["id"])["pause"])
        self.lib.append_capture(job["id"],0,b"fragment")
        self.send("stop-batch",batch="lot")
        self.assertTrue(self.send("capture-control",id=job["id"])["stop"])
        self.send("capture-end",id=job["id"])
        self.assertEqual(self.lib.next_job()["id"],job["id"])
        self.assertEqual(capture.source(job).read_bytes(),b"fragment")

    def test_capture_differee_passee_reprise_meme_tache_et_dossier(self):
        url=video(7)["url"]
        ident=self.send("capture-start",kind="youtube-playback",url=url,filename="Voyage")["id"]
        self.send("queue-pause")
        self.assertTrue(self.send("capture-control",id=ident)["pause"])
        self.send("skip",id=ident)
        self.assertTrue(self.send("capture-control",id=ident)["stop"])
        self.send("capture-end",id=ident)
        job=self.lib.data["jobs"][0]
        self.assertEqual(job["state"],"skipped")
        self.assertFalse(capture.source(job).exists())
        self.send("clear")
        self.send("queue-resume")
        with self.assertRaises(ValueError):
            self.send("capture-start",kind="youtube-playback",url=video(8)["url"],resumeId=ident)
        self.send("path",folder=str(self.root))
        self.assertEqual(self.send("capture-start",kind="youtube-playback",url=url,resumeId=ident)["id"],ident)
        self.assertEqual((len(self.lib.data["jobs"]),job["filename"],job["folder"]),(1,"Voyage",str(self.dest)))

    def test_xcom_muets_confirment_avant_ajout(self):
        row=dict(kind="gif",post=XCOM+"/status/101",slot=1,name="Animation",audio="no")
        with self.assertRaisesRegex(ValueError,"sans piste audio"): self.prepare([row],profile=XCOM)
        self.prepare([{**row,"allowSilent":True}],profile=XCOM)
        self.send("channel-commit",batch="lot")
        self.assertTrue(self.lib.data["jobs"][0]["xMedia"]["allowSilent"])

    def test_un_direct_en_finalisation_survit_a_stopper_le_lot(self):
        self.prepare([{**video(1),"kind":"live"}])
        self.send("channel-commit",batch="lot")
        job=self.lib.data["jobs"][0]
        job.update(state="active",finalizingLive=True,recording=False)
        self.send("stop-batch",batch="lot")
        self.assertFalse(self.lib.cancel.is_set())
        self.assertTrue(self.lib.finish.is_set())

    def test_direct_finalize_pendant_un_autre_telechargement_en_pause(self):
        self.prepare([video(1)])
        self.send("channel-commit",batch="lot")
        current=self.lib.data["jobs"][0]
        current["state"]="active"
        self.send("queue-pause")
        ident=self.send("capture-start",kind="tiktok-live",url=TIKTOK+"/live")["id"]
        self.lib.append_capture(ident,0,b"fragment")
        self.send("finish",id=ident)
        self.send("capture-end",id=ident)
        done=threading.Event()
        class EndWorker(Exception):
            pass
        choose=self.lib.next_finalization
        def select():
            if done.is_set(): raise EndWorker()
            return choose()
        def finalize(job,update,control):
            self.assertEqual(job["state"],"finalizing")
            self.assertIsNone(control.paused_at)
            update(state="done")
            done.set()
        with patch.object(self.lib,"next_finalization",side_effect=select), patch.object(capture,"finalize",side_effect=finalize):
            try: self.lib.work(finalizer=True)
            except EndWorker: pass
        self.assertTrue(done.is_set())
        self.assertEqual(current["state"],"active")
        self.assertIsNotNone(self.lib.cancel.paused_at)

    def test_passer_un_direct_en_attente_du_lecteur(self):
        self.prepare([dict(kind="live",name="Direct",url=TIKTOK+"/live")],profile=TIKTOK)
        self.send("channel-commit",batch="lot")
        job=self.lib.data["jobs"][0]
        self.send("skip",id=job["id"])
        self.assertEqual(job["state"],"skipped")
        self.send("resume-item",id=job["id"])
        self.assertEqual(job["state"],"reader")
