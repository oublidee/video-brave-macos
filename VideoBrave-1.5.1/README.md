# Vidéo Brave 1.5.1 pour macOS

Enregistre une vidéo YouTube ou TikTok dans le dossier de ton choix sur le Mac. La version **1.5.1 est complète** et s’installe directement. Sur les vidéos qui proposent plusieurs langues, elle peut réunir l’image, plusieurs pistes audio et des sous-titres activables dans un seul MP4 ou MKV.

## Première installation

1. Décompresse l’archive. Dans le dossier **VideoBrave-1.5.1**, double-clique sur **Installer.command** et attends **Connexion locale 1.5.1 vérifiée**.
2. Ouvre `brave://extensions` dans Brave. Active **Mode développeur**, puis clique sur **Charger l’extension non empaquetée**.
3. Appuie sur **⌘ ⇧ G**, colle `~/Library/Application Support/VideoBrave/Extension`, puis sélectionne ce dossier. La carte **Vidéo Brave** doit afficher **1.5.1**.
4. Épingle l’extension. Ouvre une vidéo, clique sur **↓**, puis sur **Choisir…** pour définir le dossier de destination.

L’installateur utilise Python 3, yt-dlp, FFmpeg avec FFprobe et Deno. Il s’appuie sur Homebrew si un outil manque. [Installation et dépannage](docs/INSTALLATION.md)

## Ton premier fichier multilingue

1. Ouvre la vidéo dans Brave et choisis **MP4** ou **MKV**.
2. Déplie **Pistes audio et sous-titres**, puis clique sur **Analyser les pistes**.
3. Coche les langues souhaitées, par exemple le français et l’anglais. Choisis l’**Audio à lire en premier**. Pour les sous-titres, recherche une langue, coche ses pistes et choisis ton **Sous-titre préféré**.
4. Clique sur **Ajouter aux téléchargements**. Une fois la tâche terminée, clique sur **Afficher dans le Finder**. Dans VLC, les menus **Audio → Piste audio** et **Sous-titres → Piste de sous-titres** permettent de changer de langue ou de masquer le texte.

Pour un téléchargement rapide, clique directement sur **Ajouter aux téléchargements**. Le dossier, la qualité et le format sont mémorisés. Les pistes se choisissent pour chaque vidéo. [Mode d’emploi complet](docs/UTILISATION.md)

## Quand YouTube demande une confirmation d’âge

Le service de téléchargement sur le Mac et le lecteur de Brave utilisent des sessions distinctes. Si la vidéo joue dans Brave, ouvre **↓ → Enregistrer depuis le lecteur YouTube → Enregistrer la lecture**. Ce mode enregistre en temps réel à partir de la position actuelle, dans le dossier et le format choisis. Le fichier contient le son entendu et les sous-titres visibles dans l’image. **Terminer et garder** permet de finir avant la fin de la vidéo.

## Contenu de la distribution

| Emplacement | Contenu |
| --- | --- |
| `Installer.command`, `install.py` | Installation du service macOS et de l’extension Brave |
| `Extension/` | Panneau en français, détection de la vidéo, capture d’onglet et icônes |
| `service.py`, `download.py`, `capture.py` | File de téléchargement, vidéos et enregistrements en direct |
| `tracks.py`, `media_tools.py`, `languages.json` | Détection des pistes, assemblage, codes de langue et contrôle des fichiers |
| `tests/` | Tests reproductibles avec de petits médias de synthèse |
| `docs/` | Installation, utilisation, notes de version et préparation de la publication |

[Détail de la version 1.5.1](docs/VERSION-1.5.1.md) · [Préparer la publication sur GitHub](docs/PUBLICATION.md)
