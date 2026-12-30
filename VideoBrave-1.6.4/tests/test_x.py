"""Validation du service avec des images et vidéos de synthèse, dans des dossiers temporaires."""
import io
import json
import shutil
import subprocess
import sys
import tempfile
import threading
import time
import unittest
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
import capture
import service
import xmedia


class Response(io.BytesIO):
    def __init__(self, data, length=None):
        super().__init__(data)
        self.headers={"Content-Length":str(len(data) if length is None else length)}


class XTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.media_dir=tempfile.TemporaryDirectory()
        cls.addClassCleanup(cls.media_dir.cleanup)
        cls.media=Path(cls.media_dir.name)
        def ff(*args):
            subprocess.run(["ffmpeg","-v","error","-y",*map(str,args)],check=True)
        ff("-f","lavfi","-i","testsrc2=size=128x72:rate=12","-f","lavfi","-i","sine=frequency=440",
           "-t","2","-c:v","libx264","-c:a","aac",cls.media/"son.mp4")
        ff("-i",cls.media/"son.mp4","-an","-c:v","copy",cls.media/"muet.mp4")
        ff("-i",cls.media/"son.mp4","-c:v","libvpx","-c:a","libopus",cls.media/"capture.webm")
        ff("-i",cls.media/"muet.mp4","-f","lavfi","-i","anullsrc","-shortest","-c:v","libvpx","-c:a","libopus",cls.media/"silence.webm")
        ff("-i",cls.media/"son.mp4","-frames:v","1",cls.media/"photo.png")

    def setUp(self):
        tmp=tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root=Path(tmp.name)
        self.folder=self.root/"Médias"
        self.folder.mkdir()
        self.lib=service.Library(self.root)
        self.lib.request({"type":"path","folder":str(self.folder)})
        self.event=threading.Event()
        self.post="https://x.com/atelier/status/1234567890123456789"
        self.item=dict(kind="video",post=self.post,slot=1,name="Mon fichier",asset="https://video.twimg.com/ext_tw_video/123/clip.mp4",audio="yes")
        self.photo=dict(kind="photo",post=self.post,slot=2,name="Mon image",asset="https://pbs.twimg.com/media/exemple?format=png&name=small")

    def add(self,*items,action="x-add",**kwargs):
        return self.lib.request(dict(type=action,items=list(items),batch="groupe-1",**kwargs))

    def capture_job(self, item=None, **options):
        record=self.lib.request(dict(type="capture-start",kind="x-live",url=self.post,media=item or {**self.item,"kind":"live"},**options))
        return next(j for j in self.lib.data["jobs"] if j["id"]==record["id"])

    def test_selection_doublons_noms_sous_dossier_et_reessai_idempotent(self):
        (self.folder/"Mon fichier.mp4").write_bytes(b"ancien")
        self.assertEqual(self.add(self.item,self.item,action="x-plan")["names"][0]["name"],"Mon fichier (2).mp4")
        self.assertEqual(self.add(self.item,self.photo)["added"],2)
        self.assertEqual(self.add(self.item,self.photo)["added"],0)
        self.assertEqual((self.folder/"Mon fichier.mp4").read_bytes(),b"ancien")
        self.assertEqual(self.lib.data["jobs"][0]["outputName"],"Mon fichier (2).mp4")
        self.add({**self.item,"slot":3},subfolder="Discussion")
        self.assertTrue((self.folder/"Discussion").is_dir())
        self.assertEqual(service.Library(self.root).data["jobs"][0]["batch"],"groupe-1")

    def test_dossier_debranche_et_requete_invalide_sans_ajout_partiel(self):
        for bad in [{"name":"../mon.mp4"},{"asset":"https://exemple.invalid/a.mp4"},{"post":"https://x.com.evil.invalid/a/status/2"}]:
            with self.assertRaises(ValueError): self.add(self.photo,{**self.item,**bad})
        for sub in ("../ailleurs",".secret","a/b"):
            with self.assertRaises(ValueError): self.add(self.item,subfolder=sub)
        (self.folder/"lien").symlink_to(self.root,target_is_directory=True)
        with self.assertRaises(ValueError): self.add(self.item,subfolder="lien")
        (self.folder/"lien").unlink()
        self.folder.rmdir()
        with self.assertRaises(ValueError): self.add(self.item)
        self.assertEqual(self.lib.data["jobs"],[])

    def test_photo_originale_et_type_reel(self):
        self.add(self.photo)
        j=self.lib.data["jobs"][0]
        with patch.object(xmedia,"open_media",return_value=Response((self.media/"photo.png").read_bytes())) as opener:
            xmedia.download_x(j,j.update,self.event)
        self.assertIn("name=orig",opener.call_args.args[0])
        self.assertEqual(Path(j["path"]).read_bytes(),(self.media/"photo.png").read_bytes())

    def test_audio_conserve_en_mp4_et_mkv(self):
        for index,fmt in enumerate(("mp4","mkv"),1):
            self.lib.request(dict(type="format",format=fmt))
            self.add({**self.item,"slot":index})
            j=self.lib.data["jobs"][-1]
            with patch.object(xmedia,"open_media",return_value=Response((self.media/"son.mp4").read_bytes())):
                xmedia.download_x(j,j.update,self.event)
            self.assertTrue(xmedia.has_audio(j["path"]))
            self.assertEqual(Path(j["path"]).suffix,"."+fmt)

    def test_absence_audio_inconnue_confirmation_apres_reception_et_annulation(self):
        for slot,action in [(1,"keep-silent"),(2,"cancel")]:
            self.add({**self.item,"slot":slot,"audio":"unknown"})
            j=self.lib.data["jobs"][-1]
            with patch.object(xmedia,"open_media",return_value=Response((self.media/"muet.mp4").read_bytes())), \
                 patch.object(xmedia,"extract_video",side_effect=xmedia.ReaderRequired("session")):
                xmedia.download_x(j,j.update,self.event)
            self.assertEqual(j["state"],"confirm_audio")
            self.assertTrue(xmedia.held(j).exists())
            self.lib.request({"type":"clear"})
            self.lib.request({"type":action,"id":j["id"]})
            self.assertFalse(xmedia.held(j).exists())
            if action=="keep-silent": self.assertFalse(xmedia.has_audio(j["path"]))

    def test_gif_sans_son_consentement_explicite(self):
        gif={**self.item,"kind":"gif","audio":"no"}
        with self.assertRaises(ValueError): self.add(gif)
        self.add({**gif,"allowSilent":True})
        j=self.lib.data["jobs"][0]
        with patch.object(xmedia,"open_media",return_value=Response((self.media/"muet.mp4").read_bytes())):
            xmedia.download_x(j,j.update,self.event)
        self.assertEqual(j["state"],"done")
        self.assertFalse(xmedia.has_audio(j["path"]))

    def test_index_dans_une_publication_mixte_et_format_audio(self):
        directory=self.folder
        def fake(args,cancelled,observe):
            self.assertEqual(args[-1],self.post+"/video/3")
            self.assertIn("bv+ba",args[args.index("-f")+1])
            target=directory/"x-source.mp4"
            shutil.copyfile(self.media/"son.mp4",target)
            observe("XFILE "+json.dumps(str(target)))
            return 0,""
        with patch.object(xmedia,"run",side_effect=fake):
            file=xmedia.extract_video({**self.item,"slot":3},directory,"max",lambda **kw:None,self.event)
        self.assertTrue(xmedia.has_audio(file))

    def test_coupure_d_un_transfert_direct_ne_publie_pas_un_fichier_partiel(self):
        self.add(self.item)
        j=self.lib.data["jobs"][0]
        data=(self.media/"son.mp4").read_bytes()
        with patch.object(xmedia,"open_media",return_value=Response(data,len(data)+1)), \
             patch.object(xmedia,"extract_video",side_effect=xmedia.ReaderRequired("Ouvre la publication")):
            with self.assertRaises(xmedia.ReaderRequired): xmedia.download_x(j,j.update,self.event)
        self.assertEqual(list(self.folder.iterdir()),[])

    def test_arret_programme_et_recuperation_apres_redemarrage_du_service(self):
        deadline=time.time()+1800
        j=self.capture_job(stopAt=deadline)
        self.assertFalse(self.lib.request(dict(type="capture-control",id=j["id"]))["stop"])
        with patch.object(service.time,"time",return_value=deadline+1):
            j["lastPacket"]=deadline
            self.assertTrue(self.lib.request(dict(type="capture-control",id=j["id"]))["stop"])
        raw=(self.media/"capture.webm").read_bytes()
        self.lib.append_capture(j["id"],0,raw[:-100])
        restarted=service.Library(self.root)
        j=restarted.data["jobs"][0]
        self.assertEqual(j["state"],"queued")
        capture.finalize(j,j.update,self.event)
        self.assertTrue(j["partial"])
        self.assertGreater(j["duration"],1)
        self.assertTrue(xmedia.has_audio(j["path"]))
        self.assertFalse(capture.source(j).exists())

    def test_direct_du_lot_repris_dans_sa_tache_et_son_dossier(self):
        self.add({**self.item,"kind":"live"},subfolder="Fil")
        j=self.lib.data["jobs"][0]
        self.assertEqual(j["state"],"reader")
        self.lib.request(dict(type="path",folder=str(self.root)))
        self.capture_job(resumeId=j["id"])
        self.assertEqual(len(self.lib.data["jobs"]),1)
        self.assertEqual(j["folder"],str(self.folder/"Fil"))
        self.assertEqual(j["state"],"capturing")
        self.assertEqual(j["batch"],"groupe-1")

    def test_capture_entierement_silencieuse_requiert_un_choix(self):
        j=self.capture_job(item={**self.item,"audio":"unknown"})
        self.lib.append_capture(j["id"],0,(self.media/"silence.webm").read_bytes())
        self.lib.request(dict(type="capture-end",id=j["id"]))
        capture.finalize(j,j.update,self.event)
        self.assertEqual(j["state"],"confirm_audio")
        self.assertIn("totalité",j["message"])

    def test_reprendre_seulement_les_echecs(self):
        self.add(self.item,self.photo)
        good,bad=self.lib.data["jobs"]
        good.update(state="done");bad.update(state="error")
        self.lib.request(dict(type="x-retry-batch",batch="groupe-1"))
        self.assertEqual([j["state"] for j in self.lib.data["jobs"]],["done","queued"])

