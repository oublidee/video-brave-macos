import os
import signal
import subprocess
import threading
import time

class YouTubeAgeRequired(ValueError):
    code = "youtube_age_required"

    def __init__(self):
        super().__init__("YouTube demande une confirmation d’âge. Le téléchargement direct utilise une session distincte de Brave. "
                         "Lance la vidéo sur YouTube. Dès qu’elle joue, clique sur « Enregistrer la lecture » dans l’extension.")


def reports_age_check(message):
    if not isinstance(message, str):
        return False
    text = message.casefold()
    return any(phrase in text for phrase in ("confirm your age", "verify your age", "sign in to confirm you’re old enough",
                                              "sign in to confirm you're old enough", "this video is age-restricted",
                                              "this video is age restricted", "age verification is required"))


def explain(detail):
    cases = [
        (("no space left",), "Espace insuffisant. Libère de la place ou choisis un autre disque."),
        (("permission denied", "operation not permitted", "read-only"), "Écriture refusée. Vérifie les permissions du dossier ou choisis Téléchargements."),
        (("private", "login", "sign in", "members-only", "403", "429", "captcha"), "Le site limite l’accès. Vérifie que la vidéo est publique et réessaie plus tard."),
        (("unavailable", "removed", "not available"), "Vidéo indisponible. Vérifie son lien et sa disponibilité."),
        (("timed out", "resolve", "network"), "Connexion interrompue. Vérifie le réseau et réessaie."),
    ]
    for words, message in cases:
        if any(w in detail.lower() for w in words):
            return message
    return "Échec de yt-dlp. Vérifie le lien ou mets yt-dlp à jour avec Homebrew."

class Cancelled(Exception):
    pass

class TransferControl(threading.Event):
    """Un transfert et ses sous-processus forment une seule unité de pause."""
    def __init__(self):
        super().__init__()
        self.lock = threading.Condition()
        self.paused_at = None
        self.paused_time = 0.0
        self.processes = set()

    def clock(self):
        with self.lock:
            return (self.paused_at or time.monotonic()) - self.paused_time

    @staticmethod
    def signal_group(proc, sig):
        if proc.poll() is None:
            try:
                os.killpg(proc.pid, sig)
            except ProcessLookupError:
                pass

    def pause(self):
        with self.lock:
            if self.paused_at is None and not self.is_set():
                self.paused_at = time.monotonic()
                for proc in self.processes:
                    self.signal_group(proc, signal.SIGSTOP)

    def resume(self):
        with self.lock:
            if self.paused_at is not None:
                self.paused_time += time.monotonic() - self.paused_at
                self.paused_at = None
                for proc in self.processes:
                    self.signal_group(proc, signal.SIGCONT)
                self.lock.notify_all()

    def set(self):
        with self.lock:
            super().set()
            self.resume()
            self.lock.notify_all()

    def attach(self, proc):
        with self.lock:
            self.processes.add(proc)
            if self.paused_at is not None:
                self.signal_group(proc, signal.SIGSTOP)

    def detach(self, proc):
        with self.lock:
            self.processes.discard(proc)

    def checkpoint(self):
        with self.lock:
            self.lock.wait_for(lambda: self.paused_at is None or self.is_set())
            if self.is_set():
                raise Cancelled()


def checkpoint(control):
    if isinstance(control, TransferControl):
        control.checkpoint()
    elif control.is_set():
        raise Cancelled()

def run(args, cancelled, observe=None, finish=None, timeout=None):
    checkpoint(cancelled)
    proc = subprocess.Popen(args, stdout=subprocess.PIPE, stderr=subprocess.STDOUT,
                            text=True, errors="replace", start_new_session=True)
    managed = isinstance(cancelled, TransferControl)
    if managed:
        cancelled.attach(proc)
    clock = cancelled.clock if managed else time.monotonic
    deadline = None if timeout is None else clock() + timeout
    timed_out = threading.Event()
    def monitor():
        while proc.poll() is None:
            cancelled.wait(.2)
            if deadline is not None and clock() >= deadline:
                timed_out.set()
            if proc.poll() is not None:
                return
            if cancelled.is_set() or timed_out.is_set() or (finish is not None and finish.is_set()):
                try:
                    os.killpg(proc.pid, signal.SIGINT if finish and finish.is_set() else signal.SIGTERM)
                    try:
                        proc.wait(timeout=5)
                    except subprocess.TimeoutExpired:
                        os.killpg(proc.pid, signal.SIGKILL)
                except ProcessLookupError:
                    pass
                return
    threading.Thread(target=monitor,daemon=True).start()
    tail = ""
    age_check = False
    downloader = os.path.basename(args[0]) == "yt-dlp"
    try:
        with proc.stdout as lines:
            for line in lines:
                line = line.strip()
                if line:
                    if downloader and line.startswith("ERROR:") and "[youtube]" in line.lower() and reports_age_check(line):
                        age_check = True
                    tail = (tail+"\n"+line)[-1200:]
                    if observe:
                        observe(line)
        code = proc.wait()
    finally:
        if proc.poll() is None:
            TransferControl.signal_group(proc, signal.SIGKILL)
            proc.wait()
        if managed:
            cancelled.detach(proc)
    checkpoint(cancelled)
    if timed_out.is_set():
        raise ValueError("Le site a mis trop de temps à répondre. Réessaie dans quelques instants.")
    if code and age_check:
        raise YouTubeAgeRequired()
    return code, tail

