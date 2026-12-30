"""Vérifier le flux réel d'un sous-processus de test, y compris les lectures interrompues."""
import json
import os
import sys
import time
import unittest
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import youtube_index as index


class IndexTests(unittest.TestCase):
    def test_listing_retry_cursor_and_end(self):
        script = ("import json;\nfor n in range(355): print(json.dumps(dict(id=str(n).zfill(11), title='Étoile '+str(n))))\n"
                  "print(json.dumps(dict(id='invalide', title='Ignoré')))")
        reader = index.Reading([sys.executable, "-c", script])
        self.addCleanup(reader.close)
        reader.process.wait(timeout=5)
        cursor = 0
        sizes, ids = [], []
        while True:
            page = reader.read(cursor, False)
            self.assertEqual(reader.read(cursor, False), page)
            sizes.append(len(page["rows"]))
            ids.extend(r["id"] for r in page["rows"])
            cursor = page["cursor"]
            if page["done"]:
                break
        self.assertEqual(sizes, [160, 160, 35])
        self.assertEqual(ids, [str(n).zfill(11) for n in range(355)])
        self.assertFalse(page["warning"])
        self.assertEqual(reader.read(cursor, False)["rows"], [])
        with self.assertRaises(ValueError):
            reader.read(cursor + 1, False)

    def test_partial_json_pause_retry_expiry(self):
        pool = index.Indexes()
        args = [sys.executable, "-c", "import time; time.sleep(120)"]
        msg = dict(type="index-read", scan="essai", section="shorts", profile="https://www.youtube.com/@atelier")
        try:
            with patch.object(index, "command", return_value=args):
                self.assertEqual(pool.request(msg)["rows"], [])
                reader = pool.readings["essai"]
                data = json.dumps(dict(id="01234567890", title="Étoile")).encode()
                os.write(reader.output.fileno(), data[:9])
                self.assertEqual(pool.request(msg)["cursor"], 0)
                self.assertEqual(pool.request({**msg, "paused": True})["rows"], [])
                self.assertTrue(reader.paused)
                os.write(reader.output.fileno(), data[9:] + b"\n")
                self.assertEqual(pool.request(msg)["rows"][0]["title"], "Étoile")
                self.assertFalse(reader.paused)
                reader.touched = time.monotonic() - 150
                pool.timer.cancel()
                pool._expire()
                self.assertFalse(pool.readings)
                self.assertIsNotNone(reader.process.returncode)
        finally:
            pool.request(dict(type="index-close", scan="essai"))

    def test_only_channel_tabs_and_public_metadata(self):
        profile = "https://www.youtube.com/@atelier"
        for section in ("videos", "shorts", "streams"):
            args = index.command(profile, section)
            self.assertEqual(args[-2:], ["--", profile + "/" + section])
            self.assertIn("--flat-playlist", args)
            self.assertIn("--skip-download", args)
            self.assertNotIn("--cookies-from-browser", args)
        for base, tab in [(profile, "posts"), (profile, "../watch"), ("https://x.com/atelier", "videos")]:
            with self.assertRaises(ValueError):
                index.command(base, tab)

    def test_failure_after_valid_entries_is_partial(self):
        record = json.dumps(dict(id="01234567890", title="Déjà reçu"))
        reader = index.Reading([sys.executable, "-c", "import sys; print(sys.argv[1]); sys.exit(1)", record])
        self.addCleanup(reader.close)
        reader.process.wait(timeout=5)
        result = reader.read(0, False)
        self.assertTrue(result["done"] and result["warning"])
        self.assertEqual(result["rows"][0]["title"], "Déjà reçu")
