"""Parcourir une seule fois les pages publiques d'une rubrique, avec reprise de lecture par curseur."""
import json
import os
import re
import signal
import subprocess
import tempfile
import threading
import time

from channels import profile_site


def command(profile, section):
    if profile_site(profile) != "youtube" or section not in ("videos", "shorts", "streams"):
        raise ValueError("Rubrique YouTube invalide.")
    return ["yt-dlp", "--ignore-config", "--flat-playlist", "--lazy-playlist", "--skip-download",
            "--no-cache-dir", "--no-warnings", "--no-progress", "--socket-timeout", "12",
            "--retries", "2", "--extractor-retries", "2", "--print",
            "%(.{id,title,duration,live_status,availability,ie_key})j", "--", profile + "/" + section]


class Reading:
    def __init__(self, args):
        self.args = args
        self.output = tempfile.TemporaryFile()
        self.errors = tempfile.TemporaryFile()
        try:
            self.process = subprocess.Popen(args, stdin=subprocess.DEVNULL, stdout=self.output, stderr=self.errors)
        except Exception:
            self.output.close()
            self.errors.close()
            raise
        self.touched = time.monotonic()
        self.paused = False

    def close(self):
        if self.process.poll() is None:
            self.process.kill()
        self.process.wait()
        self.output.close()
        self.errors.close()

    def read(self, cursor, paused):
        self.touched = time.monotonic()
        code = self.process.poll()
        if paused != self.paused and code is None:
            self.process.send_signal(signal.SIGSTOP if paused else signal.SIGCONT)
        self.paused = paused
        length = os.fstat(self.output.fileno()).st_size
        if type(cursor) is not int or not 0 <= cursor <= length:
            raise ValueError("Position de lecture du catalogue invalide.")
        if paused:
            return dict(rows=[], cursor=cursor, done=False)
        # pread laisse intacte la position d’écriture de yt-dlp. Une réponse perdue se relit à l’identique.
        data = os.pread(self.output.fileno(), 256 * 1024, cursor)
        lines = data.split(b"\n")
        incomplete = lines.pop()
        if (len(data) == 256 * 1024 and not lines) or (code is not None and incomplete and cursor + len(data) == length):
            raise ValueError("L’index YouTube a renvoyé une entrée incomplète. La lecture dans Brave continue.")
        rows = []
        for line in lines[:160]:
            cursor += len(line) + 1
            row = json.loads(line)
            if isinstance(row, dict) and re.fullmatch(r"[a-zA-Z0-9_-]{11}", str(row.get("id", ""))) and row.get("ie_key") in (None, "Youtube"):
                rows.append(row)
        done = code is not None and cursor == length
        warning = ""
        if done and code:
            end = os.fstat(self.errors.fileno()).st_size
            reason = os.pread(self.errors.fileno(), 8192, max(0, end - 8192)).lower()
            if b"does not have a" not in reason or b" tab" not in reason:
                warning = "YouTube a interrompu la lecture de son index public."
        return dict(rows=rows, cursor=cursor, done=done, warning=warning)


class Indexes:
    def __init__(self):
        self.lock = threading.Lock()
        self.readings = {}
        self.timer = None

    def _schedule(self):
        if self.readings and self.timer is None:
            self.timer = threading.Timer(30, self._expire)
            self.timer.daemon = True
            self.timer.start()

    def _expire(self):
        with self.lock:
            self.timer = None
            for key, reading in list(self.readings.items()):
                if time.monotonic() - reading.touched > 120:
                    self.readings.pop(key).close()
            self._schedule()

    def request(self, msg):
        key = msg.get("scan")
        if not isinstance(key, str) or not re.fullmatch(r"[a-zA-Z0-9-]{1,64}", key):
            raise ValueError("Identifiant de recherche invalide.")
        with self.lock:
            if msg["type"] == "index-close":
                reading = self.readings.pop(key, None)
                if reading:
                    reading.close()
                return {}
            args = command(msg.get("profile"), msg.get("section"))
            reading = self.readings.get(key)
            if reading is None:
                if msg.get("cursor", 0) != 0:
                    raise ValueError("L’index a expiré. Relance la recherche pour le reprendre.")
                if len(self.readings) >= 4:
                    raise ValueError("Quatre recherches YouTube sont déjà ouvertes.")
                reading = self.readings[key] = Reading(args)
                self._schedule()
            if reading.args != args:
                raise ValueError("La chaîne ou la rubrique a changé.")
            return reading.read(msg.get("cursor", 0), msg.get("paused") is True)
