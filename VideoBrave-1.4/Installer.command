#!/bin/bash
set -eu
cd "$(dirname "$0")"
export PATH="/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin"
trap 'echo "Installation interrompue. Le message ci-dessus indique l’étape à corriger."' ERR
for cmd in python3 yt-dlp ffmpeg deno; do
  if ! command -v "$cmd" >/dev/null; then
    command -v brew >/dev/null || { echo "Installe Homebrew depuis https://brew.sh/fr/ puis relance cet installateur."; exit 1; }
    formula="$cmd"
    [[ "$cmd" != python3 ]] || formula=python
    brew install "$formula"
  fi
done
python3 install.py
