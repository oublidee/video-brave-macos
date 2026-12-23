# Préparer la publication sur GitHub

La distribution et les sources sont prévues pour le dépôt public **oublidee/video-brave-macos**. Le dossier de la version 1.5.1 s’installe indépendamment des versions précédentes.

## Vérifier et reconstruire l’archive

Depuis le dossier **VideoBrave-1.5.1**, avec Python 3.9 ou ultérieur, yt-dlp, FFmpeg et FFprobe dans le PATH, exécute les commandes ci-dessous. Les tests utilisent une petite source HTTP locale et des fichiers de synthèse temporaires. Les tests du panneau de capture utilisent Node.js (20 ou ultérieur), uniquement pour le développement. Le test d’installation lance le vrai service dans un dossier isolé et simule les commandes launchctl.

```sh
python3 -B -m unittest discover -s tests -v
node --test tests/test_playback.cjs
python3 scripts/emballer.py
unzip -t ../VideoBrave-macOS-1.5.1.zip
shasum -a 256 ../VideoBrave-macOS-1.5.1.zip
```

Le script inclut les sources de distribution, les guides et les tests. Il conserve le droit d’exécution d’**Installer.command**. Le fichier de connexion, les journaux et l’historique sont générés sur le Mac de l’utilisateur et ne font pas partie de la distribution.

## Emplacements pour le dépôt

| À la racine du dépôt | À publier |
| --- | --- |
| `VideoBrave-1.5.1/` | Le dossier source complet décompressé, avec son README, son installateur, ses guides et ses tests. |
| `VideoBrave-macOS-1.5.1.zip` | L’archive d’installation vérifiée, identique au téléchargement proposé aux utilisateurs. |
| `README.md` | Présenter la 1.5.1, donner le lien direct du ZIP, son empreinte et les liens vers l’installation et l’utilisation. |
| `docs/INSTALLATION.md` et `docs/UTILISATION.md` | Donner accès aux guides de la 1.5.1 et aux instructions de la version précédente. |

Conserver les dossiers sources et archives des versions précédentes. Pour une release GitHub, le tag proposé est **v1.5.1**. Joindre l’archive d’installation puis reprendre les notes de **VERSION-1.5.1.md**. Le lien vers le fichier du dépôt a la forme `./VideoBrave-macOS-1.5.1.zip?raw=true`.

Une fois la publication effectuée, télécharger le ZIP depuis la page publique et comparer son empreinte SHA-256 à celle de la copie préparée localement.
