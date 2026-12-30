"""Créer l’archive de distribution depuis les sources, avec un seul dossier racine."""
import json
import os
import sys
import tempfile
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
PACKAGE_FILES = [
    "README.md", "LISEZ-MOI.md", "Installer.command", "install.py", "service.py",
    "xmedia.py","channels.py","youtube_index.py", "download.py", "capture.py", "tracks.py", "media_tools.py", "languages.json",
    "Extension/manifest.json", "scripts/emballer.py",
]


def build(destination=None):
    version = json.loads((ROOT/"Extension/manifest.json").read_text())["version"]
    release = version
    prefix = "VideoBrave-" + release
    destination = Path(destination) if destination else ROOT.parent / ("VideoBrave-macOS-" + release + ".zip")
    files = [ROOT / name for name in PACKAGE_FILES]
    for pattern in ("Extension/*.js", "Extension/*.html", "Extension/*.css", "Extension/icone-*.png",
                    "docs/*.md", "tests/test_*.py", "tests/test_*.cjs"):
        files.extend(p for p in ROOT.glob(pattern) if not p.name.startswith("."))
    with tempfile.NamedTemporaryFile(dir=destination.parent, delete=False) as handle:
        temp = Path(handle.name)
    try:
        with zipfile.ZipFile(temp, "w") as archive:
            for path in sorted(files):
                entry = zipfile.ZipInfo(prefix + "/" + path.relative_to(ROOT).as_posix(), (2026,12,30,12,0,0))
                entry.create_system = 3
                entry.external_attr = (0o100755 if path.name == "Installer.command" else 0o100644) << 16
                archive.writestr(entry, path.read_bytes(), compress_type=zipfile.ZIP_DEFLATED, compresslevel=9)
        with zipfile.ZipFile(temp) as archive:
            if archive.testzip() is not None:
                raise ValueError("Échec du contrôle d’intégrité du ZIP.")
        os.replace(temp, destination)
    finally:
        temp.unlink(missing_ok=True)
    return destination


if __name__ == "__main__":
    print(build(sys.argv[1] if len(sys.argv) > 1 else None))
