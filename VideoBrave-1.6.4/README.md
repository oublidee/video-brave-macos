# Vidéo Brave 1.6.4 pour macOS

**Vidéo Brave** enregistre les vidéos, les photos publiées et les directs dans le dossier que tu choisis sur ton Mac. Depuis le menu de l’extension, tu peux enregistrer une seule vidéo, les médias d’une discussion X.com ou ta sélection sur une chaîne YouTube, un profil TikTok ou un profil X.com. La **1.6.4** est une distribution complète.

## Ce que corrige la 1.6.4

Sur **X.com**, une seule vignette peut cacher plusieurs photos ou vidéos. Le catalogue ouvre ces publications dans un onglet de lecture distinct et ajoute chaque pièce au bon emplacement. Il relance aussi le défilement quand la suite du profil tarde à arriver.

Sur **YouTube**, Vidéo Brave réunit les vidéos trouvées dans Brave et celles de l’index public de la chaîne. Les deux sources partagent une seule ligne par vidéo. Le maximum de **100 fichiers par lot** est modifiable et mémorisé. [Notes de version](docs/VERSION-1.6.4.md)

## Télécharger les médias d’un profil

1. Ouvre la chaîne ou le profil voulu dans Brave. Dans **↓**, vérifie le nom du compte à côté de **Tous les médias de la chaîne…**.
2. Clique sur ce bouton. Sur X.com, coche au besoin **Les réponses du profil** ou **Les republications du profil**. Clique sur **Rechercher les médias**.
3. Règle **Maximum de fichiers par lot** ou coche **Sans limite**. Coche les fichiers à garder, ou clique sur **Tout sélectionner** pour remplir le lot dans l’ordre du catalogue. Tu peux choisir des éléments sur plusieurs pages, modifier leurs noms et terminer la recherche dès que tu as trouvé ce que tu veux.
4. Vérifie le dossier et le format affichés, puis télécharge ta sélection. Rouvre **↓** pour suivre le lot. **Pause**, **Reprendre la file**, **Passer** et **Stopper le lot** permettent de gérer les transferts. Sur un direct en cours, **Terminer et garder** conserve la partie reçue.

Le compteur distingue les médias sélectionnés des médias trouvés. Par exemple, **25 sur 180 sélectionnés** te permet de parcourir les 180 résultats et d’envoyer 25 fichiers. Le même réglage s’applique aux discussions X.com. [Fonctionnement du catalogue et de la file](docs/UTILISATION.md)

## Première installation

1. Décompresse l’archive. Dans le dossier **VideoBrave-1.6.4**, double-clique sur **Installer.command** et attends **Connexion locale 1.6.4 vérifiée**.
2. Ouvre `brave://extensions` dans Brave. Active **Mode développeur**, puis clique sur **Charger l’extension non empaquetée**.
3. Appuie sur **⌘ ⇧ G**, colle `~/Library/Application Support/VideoBrave/Extension`, puis sélectionne ce dossier. La carte **Vidéo Brave** doit afficher **1.6.4**.
4. Épingle l’extension. Ouvre une vidéo, clique sur **↓**, puis sur **Choisir…** pour définir le dossier de destination.

L’installateur utilise Python 3, yt-dlp, FFmpeg avec FFprobe et Deno. Il s’appuie sur Homebrew si un outil manque. [Installation et dépannage](docs/INSTALLATION.md)

Si une version précédente est installée, termine les transferts puis lance le nouvel installateur. Recharge ensuite la carte Vidéo Brave et les pages ouvertes des trois sites avec **⌘ R**.

## Télécharger depuis X.com

Ouvre X.com dans le profil Brave où tu utilises ton compte. Dans **↓**, vérifie la vignette et le nom proposé, choisis la destination puis clique sur **Télécharger**. En cas de nom déjà pris, le panneau propose par exemple **Nom (2).mp4**. Pour une discussion entière, ouvre **Tous les médias du fil…**. Les réponses des autres comptes sont cochées par défaut.

Dans **Pour vous**, le panneau repère la première vidéo visible du haut vers le bas, même si les commandes de lecture recouvrent l’image. **Actualiser la détection** relance la recherche quand le lien du post arrive en retard.

Un direct X.com s’enregistre dans l’onglet actuel. Tu peux choisir un arrêt dans 30 minutes ou à une heure précise, fermer le panneau et retrouver la progression en le rouvrant. Le numéro de version se lit en bas du panneau.

## Ton premier fichier multilingue sur YouTube ou TikTok

1. Ouvre la vidéo dans Brave et choisis **MP4** ou **MKV**.
2. Déplie **Pistes audio et sous-titres**, puis clique sur **Analyser les pistes**.
3. Coche les langues souhaitées, par exemple le français et l’anglais. Choisis l’**Audio à lire en premier**. Pour les sous-titres, recherche une langue, coche ses pistes et choisis ton **Sous-titre préféré**.
4. Clique sur **Télécharger**. Une fois la tâche terminée, clique sur **Afficher dans le Finder**. Dans VLC, les menus **Audio → Piste audio** et **Sous-titres → Piste de sous-titres** permettent de changer de langue ou de masquer le texte.

Pour un téléchargement rapide, clique directement sur **Télécharger**. Le dossier, la qualité et le format sont mémorisés. Les pistes se choisissent pour chaque vidéo. [Mode d’emploi complet](docs/UTILISATION.md)

## Quand YouTube demande une confirmation d’âge

Le service de téléchargement sur le Mac et le lecteur de Brave utilisent des sessions distinctes. Si la vidéo joue dans Brave, ouvre **↓ → Enregistrer depuis le lecteur YouTube → Enregistrer la lecture**. Ce mode enregistre en temps réel à partir de la position actuelle, dans le dossier et le format choisis. Le fichier contient le son entendu et les sous-titres visibles dans l’image. **Terminer et garder** permet de finir avant la fin de la vidéo.

## Contenu de la distribution

| Emplacement | Contenu |
| --- | --- |
| `Installer.command`, `install.py` | Installation du service macOS et de l’extension Brave |
| `Extension/` | Panneau en français, détection de la vidéo, capture d’onglet et icônes |
| `service.py`, `channels.py`, `youtube_index.py`, `download.py`, `capture.py`, `xmedia.py` | Lots, index public YouTube, file, photos, vidéos et enregistrements en direct |
| `tracks.py`, `media_tools.py`, `languages.json` | Détection des pistes, assemblage, codes de langue et contrôle des fichiers |
| `tests/` | Tests reproductibles avec de petits médias de synthèse |
| `docs/` | Installation, utilisation, notes de version et préparation de la publication |

[Détail de la version 1.6.4](docs/VERSION-1.6.4.md) · [Préparer la publication sur GitHub](docs/PUBLICATION.md)
