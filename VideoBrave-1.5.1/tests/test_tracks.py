"""Tests sur de petits médias de synthèse, dans un répertoire temporaire."""
import array
import copy
import functools
import json
import subprocess
import sys
import tempfile
import threading
import unittest
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import capture
import download
import service
import tracks
from media_tools import run


def ff(*args):
    return subprocess.check_output(["ffmpeg", "-nostdin", "-hide_banner", "-loglevel", "error", "-y", *map(str, args)])


def probe(path):
    return json.loads(subprocess.check_output(["ffprobe", "-v", "error", "-show_streams", "-show_format",
                                                "-of", "json", str(path)]))


class QuietFiles(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


class MediaTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tmp = tempfile.TemporaryDirectory()
        cls.root = Path(cls.tmp.name)
        ff("-f", "lavfi", "-i", "testsrc2=size=128x72:rate=12:duration=1.5",
           "-an", "-c:v", "libx264", "-pix_fmt", "yuv420p", cls.root/"image.mp4")
        for lang, freq in (("fr", 440), ("en", 880)):
            ff("-f", "lavfi", "-i", f"sine=frequency={freq}:duration=1.5", "-c:a", "aac", cls.root/(lang+".m4a"))
        (cls.root/"fr.vtt").write_text("WEBVTT\n\n00:00:00.250 --> 00:00:01.100\nBonjour à tous !\n")
        cls.server = ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(QuietFiles, directory=cls.root))
        cls.thread = threading.Thread(target=cls.server.serve_forever, daemon=True)
        cls.thread.start()
        cls.url = f"http://127.0.0.1:{cls.server.server_port}/"

    @classmethod
    def tearDownClass(cls):
        cls.server.shutdown()
        cls.thread.join()
        cls.server.server_close()
        cls.tmp.cleanup()

    def setUp(self):
        self.dest = tempfile.TemporaryDirectory()
        self.addCleanup(self.dest.cleanup)
        self.job = dict(id="fixture", url="https://www.youtube.com/watch?v=123456789ab",
                        folder=self.dest.name, title="Deux langues", quality="720", format="mp4")
        self.info = dict(id="123456789ab", title="Échantillon", extractor="generic", extractor_key="Generic",
                         webpage_url=self.job["url"], duration=1.5, is_live=False, formats=[
            dict(format_id="v-test", url=self.url+"image.mp4", ext="mp4", protocol="http",
                 vcodec="h264", acodec="none", height=72),
            dict(format_id="en-low", url=self.url+"en.m4a", ext="m4a", protocol="http",
                 vcodec="none", acodec="aac", language="en", abr=32),
            dict(format_id="en-best", url=self.url+"en.m4a", ext="m4a", protocol="http",
                 vcodec="none", acodec="aac", language="en", abr=124),
            dict(format_id="fr-best", url=self.url+"fr.m4a", ext="m4a", protocol="http",
                 vcodec="none", acodec="aac", language="fr", format_note="French original (default)"),
        ], subtitles={"fr":[dict(ext="vtt", url=self.url+"fr.vtt")],
                      "live_chat":[dict(ext="json", url=self.url+"chat")]},
            automatic_captions={"fr":[dict(ext="srt", data="1\n00:00:00,250 --> 00:00:01,100\nTexte automatique\n")],
                                "en":[dict(ext="srt", data="1\n00:00:00,250 --> 00:00:01,100\nHello there!\n")]})
        self.cancel = threading.Event()
        self.status = {}
        self.mock = patch.object(tracks, "metadata", side_effect=lambda *_: copy.deepcopy(self.info))
        self.mock.start()
        self.addCleanup(self.mock.stop)

    def transfer(self, fmt, audio, subs, default_audio="", default_sub="", live=False):
        self.job.update(format=fmt, live=live, tracks=tracks.selection(dict(audio=audio, subs=subs,
                        defaultAudio=default_audio, defaultSub=default_sub, mediaId=self.info["id"])))
        download.download(self.job, self.status.update, self.cancel, threading.Event())
        self.assertEqual(self.status["state"], "done")
        return Path(self.status["path"])

    def test_mp4_et_mkv_contenu_reel(self):
        for fmt in ("mp4", "mkv"):
            with self.subTest(format=fmt):
                path = self.transfer(fmt, ["fr","en"], ["source:fr","auto:en"], "en", "auto:en")
                media = probe(path)["streams"]
                self.assertEqual([s["codec_type"] for s in media], ["video","audio","audio","subtitle","subtitle"])
                for idx, lang in enumerate(("en", "fr")):
                    def pcm(file, n):
                        return ff("-i", file, "-map", f"0:a:{n}", "-t", "1", "-f", "s16le", "-")
                    # Les passages par zéro distinguent les deux fréquences, même après remuxage.
                    values = array.array("h", pcm(path, idx))
                    middle = values[len(values)//4:3*len(values)//4]
                    crossings = sum(a < 0 <= b for a,b in zip(middle, middle[1:]))
                    self.assertAlmostEqual(crossings, (880 if lang == "en" else 440)/2, delta=3)
                for idx, expected in enumerate(("Bonjour à tous !", "Hello there!")):
                    text = ff("-i", path, "-map", f"0:s:{idx}", "-f", "srt", "-").decode()
                    self.assertIn(expected, text)
                    self.assertIn("00:00:00,250 --> 00:00:01,100", text)
                self.assertFalse(any(Path(self.dest.name).glob(".videobrave-*")))

    def test_sous_titres_seuls_et_deux_origines_meme_langue(self):
        path = self.transfer("mkv", [], ["auto:fr","source:fr"], default_sub="source:fr")
        streams = probe(path)["streams"]
        self.assertEqual([s.get("tags",{}).get("language") for s in streams[1:]], ["fra","fra","fra"])
        self.assertIn("Texte automatique", ff("-i",path,"-map","0:s:0","-f","srt","-").decode())
        self.assertIn("Bonjour", ff("-i",path,"-map","0:s:1","-f","srt","-").decode())

    def test_piste_unique_sans_sous_titres(self):
        path = self.transfer("mp4", ["en"], [])
        self.assertEqual([s["codec_type"] for s in probe(path)["streams"]], ["video","audio"])

    def test_mode_automatique_video_et_direct(self):
        snapshot = self.root/"automatique.json"
        def local_source(args, *params, **opts):
            if args[0] == "yt-dlp":
                args = args[:args.index("--")] + ["--load-info-json", str(snapshot)]
            return run(args, *params, **opts)
        for live in (False, True):
            with self.subTest(direct=live):
                self.info.update(is_live=live, live_status="is_live" if live else "not_live")
                snapshot.write_text(json.dumps(self.info))
                self.job.update(live=live)
                with patch.object(download, "run", local_source):
                    download.download(self.job, self.status.update, self.cancel, threading.Event())
                self.assertEqual(self.status["state"], "done")
                streams = probe(self.status["path"])["streams"]
                self.assertEqual([s["codec_type"] for s in streams], ["video","audio"])

    def test_originale_et_audiodescription_dans_la_meme_langue(self):
        extra = dict(self.info["formats"][-1], format_id="description", language="fr-desc", format_note="descriptive")
        self.info["formats"].append(extra)
        cat = tracks.public_catalog(self.info)
        roles = {a["key"]:a["role"] for a in cat["audio"]}
        self.assertEqual((roles["fr"], roles["fr-desc"]), ("","description"))
        path = self.transfer("mkv", ["fr","fr-desc"], [], "fr-desc")
        sounds = [s for s in probe(path)["streams"] if s["codec_type"] == "audio"]
        self.assertEqual(sounds[0]["disposition"]["visual_impaired"], 1)
        self.assertNotEqual(sounds[0]["tags"]["title"], sounds[1]["tags"]["title"])

    def test_flux_tiktok_avec_son_deja_dans_la_video(self):
        ff("-i", self.root/"image.mp4", "-i", self.root/"fr.m4a", "-map","0:v","-map","1:a",
           "-c", "copy", self.root/"mix.mp4")
        self.info["formats"] = [dict(format_id="mix", url=self.url+"mix.mp4", ext="mp4", protocol="http",
                                     vcodec="h264", acodec="aac", height=72)]
        self.job["url"] = "https://www.tiktok.com/@exemple/video/1234567890123456789"
        path = self.transfer("mp4", [], ["source:fr"])
        self.assertEqual([s["codec_type"] for s in probe(path)["streams"]], ["video","audio","subtitle"])

    def test_direct_avec_deux_pistes(self):
        self.info["is_live"] = True
        self.assertFalse(tracks.public_catalog(self.info)["subs"])  # légendes statiques d’un direct
        path = self.transfer("mkv", ["fr","en"], [], "fr", live=True)
        sound = [s for s in probe(path)["streams"] if s["codec_type"]=="audio"]
        self.assertEqual([s["tags"]["language"] for s in sound],["fra","eng"])

    def test_direct_avec_legende_hls(self):
        playlist = self.root/"legendes.m3u8"
        playlist.write_text("#EXTM3U\n#EXT-X-VERSION:3\n#EXT-X-TARGETDURATION:2\n"
                            "#EXT-X-MEDIA-SEQUENCE:0\n#EXTINF:1.5,\nfr.vtt\n#EXT-X-ENDLIST\n")
        self.info.update(is_live=True, subtitles={"fr":[dict(ext="vtt", url=self.url+playlist.name,
                                                             protocol="m3u8_native")]})
        path = self.transfer("mp4", ["fr","en"], ["source:fr"], live=True)
        self.assertIn("Bonjour à tous !", ff("-i",path,"-map","0:s:0","-f","srt","-").decode())

    def test_qualite_plafonnee_et_conversion_mp4(self):
        ff("-f", "lavfi", "-i", "color=size=100x800:rate=5:duration=1", "-f", "lavfi",
           "-i", "sine=frequency=250:duration=1", "-c:v", "mpeg4", "-c:a", "libmp3lame", self.root/"haut.mp4")
        self.info["formats"] = [dict(format_id="portrait", url=self.url+"haut.mp4", ext="mp4", protocol="http",
                                     vcodec="mpeg4", acodec="mp3", height=800)]
        path = self.transfer("mp4", ["und"], [])
        streams = probe(path)["streams"]
        self.assertEqual((streams[0]["height"],streams[0]["codec_name"],streams[1]["codec_name"]), (720,"h264","aac"))

    def test_capture_onglet_tiktok_et_finalisation(self):
        webm = self.root/"capture-onglet.webm"
        ff("-i",self.root/"image.mp4","-i",self.root/"fr.m4a","-map","0:v","-map","1:a",
           "-c:v","libvpx","-c:a","libopus",webm)
        lib = service.Library(Path(self.dest.name))
        lib.request(dict(type="path",folder=self.dest.name))
        reply = lib.request(dict(type="capture-start",url="https://www.tiktok.com/@exemple/live",title="LIVE de test"))
        raw = webm.read_bytes()
        lib.append_capture(reply["id"],0,raw)
        lib.append_capture(reply["id"],0,raw)
        lib.request(dict(type="capture-end",id=reply["id"]))
        job = lib.data["jobs"][-1]
        capture.finalize(job,job.update,self.cancel)
        self.assertEqual(job["state"],"done")
        self.assertEqual([s["codec_name"] for s in probe(job["path"])["streams"]],["h264","aac"])
        self.assertFalse(capture.source(job).exists())

    def test_piste_disparue_et_nettoyage(self):
        with self.assertRaisesRegex(ValueError, "plus disponible"):
            self.transfer("mp4", ["es"], [])
        self.assertEqual(list(Path(self.dest.name).iterdir()), [])

    def test_sous_titre_vide_et_nettoyage(self):
        self.info["subtitles"]["fr"] = [dict(ext="srt", data="Aucun texte minuté")]
        with self.assertRaisesRegex(ValueError, "absents, vides"):
            self.transfer("mp4", [], ["source:fr"])
        self.assertEqual(list(Path(self.dest.name).iterdir()), [])

    def test_annulation_sans_publication(self):
        self.cancel.set()
        self.job["tracks"] = tracks.selection({"audio":["fr"]})
        download.download(self.job, self.status.update, self.cancel)
        self.assertEqual(self.status["state"], "cancelled")
        self.assertEqual(list(Path(self.dest.name).iterdir()), [])

    def test_service_catalogue_file_et_reprise_14(self):
        parent = Path(self.dest.name)
        old_job = dict(id="ancien",state="error",title="Ancienne tâche",url=self.job["url"])
        state = dict(folder=str(parent),quality="720",format="mkv",jobs=[old_job])
        (parent/"etat-v1.1.json").write_text(json.dumps(state))
        lib = service.Library(parent)
        reply = lib.request(dict(type="tracks",url=self.job["url"]))
        self.assertEqual({a["key"] for a in reply["audio"]}, {"en","fr"})
        self.assertEqual(reply["preferred"],"fr")
        self.assertNotIn("live_chat", str(reply))
        self.assertNotIn("http", json.dumps(reply))
        self.assertIsNone(tracks.selection({}))
        lib.request(dict(type="retry",id="ancien"))
        task = lib.data["jobs"][-1]
        self.assertIsNone(task["tracks"])
        lib.request(dict(type="cancel",id=task["id"]))
        lib.request(dict(type="add",url=self.job["url"],tracks={"audio":["en"],"subs":["source:fr"]}))
        task = lib.data["jobs"][-1]
        lib.request(dict(type="cancel",id=task["id"]))
        lib.request(dict(type="retry",id=task["id"]))
        self.assertEqual(task["tracks"],lib.data["jobs"][-1]["tracks"])
        self.assertEqual(lib.request(dict(type="status"))["version"],"1.5.1")

    def test_selection_invalide_ou_media_different(self):
        self.assertEqual(tracks.selection(dict(audio=["en"],mediaId="_123456789-"))["mediaId"],"_123456789-")
        for bad in ({"audio":"fr"}, {"audio":["../fr"]}, {"audio":["en","en"]}, {"subs":["auto:http://bad"]},
                    {"audio":["en"],"defaultAudio":"xx"}):
            with self.assertRaises(ValueError):
                tracks.selection(bad)
        with self.assertRaisesRegex(ValueError,"publication a changé"):
            tracks.plan(self.info, tracks.selection(dict(audio=["fr"],mediaId="autre")), "max")


if __name__ == "__main__":
    unittest.main(verbosity=2)
