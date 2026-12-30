#!/bin/bash
set -eu
echo "Installation de Vidéo Brave 1.6.4 pour macOS"
cd "$(dirname "$0")"
export PATH="/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin"
trap 'echo "Installation interrompue. Le message ci-dessus indique l’étape à corriger."' ERR

install_formula() {
  if ! command -v brew >/dev/null; then
    echo "Il manque $1. Installe Homebrew depuis https://brew.sh/fr/ puis relance Installer.command."
    exit 1
  fi
  brew install "$2"
  hash -r
}

if ! command -v python3 >/dev/null || ! python3 -c 'import sys; sys.exit(sys.version_info < (3, 9))' >/dev/null 2>&1; then
  install_formula "Python 3.9 ou ultérieur" python
fi
for tool in yt-dlp ffmpeg ffprobe deno; do
  if ! command -v "$tool" >/dev/null; then
    formula="$tool"
    [[ "$tool" != ffprobe ]] || formula=ffmpeg
    install_formula "$tool" "$formula"
    command -v "$tool" >/dev/null || { echo "$tool reste introuvable. Vérifie la formule Homebrew $formula."; exit 1; }
  fi
done
python3 install.py
