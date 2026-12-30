# Vidéo Brave pour macOS

Vidéo Brave enregistre les vidéos, les photos et les directs de YouTube, TikTok et X.com dans le dossier de votre choix sur le Mac. L’extension propose les formats MP4 et MKV pour les vidéos et mémorise la destination, y compris sur un disque externe.

**[Télécharger Vidéo Brave 1.6.4 pour macOS](./VideoBrave-macOS-1.6.4.zip?raw=true)** · [Empreinte SHA-256](./VideoBrave-macOS-1.6.4.zip.sha256)

## Installer ou mettre à jour

1. Décompressez l’archive, ouvrez le dossier **VideoBrave-1.6.4** et double-cliquez sur **Installer.command**. Si une version précédente est installée, terminez d’abord les transferts en cours.
2. Attendez **Connexion locale 1.6.4 vérifiée**, puis ouvrez `brave://extensions` dans Brave.
3. **Première installation** — Activez le mode développeur et cliquez sur **Charger l’extension non empaquetée**. Appuyez sur **⌘ ⇧ G**, collez `~/Library/Application Support/VideoBrave/Extension` et sélectionnez ce dossier.
4. **Mise à jour** — Cliquez sur **↻** sur la carte Vidéo Brave. Rechargez les onglets des sites ouverts avec **⌘ R**, puis rouvrez le menu **↓**. Le bas du panneau indique **v1.6.4**.

L’installateur vérifie Python 3, yt-dlp, FFmpeg, FFprobe et Deno. Il utilise Homebrew lorsqu’une dépendance manque. [Guide d’installation et de dépannage](./VideoBrave-1.6.4/docs/INSTALLATION.md)

## Télécharger les médias d’un profil

Ouvrez une chaîne YouTube ou un profil TikTok ou X.com, puis choisissez **↓ → Tous les médias de la chaîne… → Rechercher les médias**. Vous pouvez renommer les fichiers et les sélectionner sur plusieurs pages.

- **X.com** — Une seule vignette peut représenter un album. Le catalogue lit les pièces de la publication et poursuit la recherche quand la suite du profil tarde à charger. Deux options permettent d’inclure les réponses et les republications.
- **YouTube** — Le catalogue réunit les vidéos trouvées dans Brave et celles de l’index public de la chaîne. Les doublons sont regroupés par identifiant. Le titre reste modifiable.
- **Maximum par lot** — La valeur initiale est de **100 fichiers**. Avec un maximum de 5, vous pouvez parcourir 200 résultats et en choisir cinq. Le réglage **Sans limite** permet de tout sélectionner. Brave mémorise votre choix.

Le menu permet aussi d’enregistrer la vidéo en cours, de choisir les pistes audio et les sous-titres disponibles sur YouTube ou TikTok et de gérer un direct avec **Terminer et garder**. L’accès aux publications dépend des pages que le site rend disponibles. [Mode d’emploi](./VideoBrave-1.6.4/docs/UTILISATION.md) · [Nouveautés et vérifications](./VideoBrave-1.6.4/docs/VERSION-1.6.4.md)

## Sources et versions précédentes

Le service s’exécute sur le Mac et communique avec Brave sur l’adresse locale `127.0.0.1`. La distribution contient l’extension, l’installateur, le service, les guides et les tests. Utilisez Vidéo Brave pour les contenus que vous êtes autorisé à enregistrer. [Sources de la 1.6.4](./VideoBrave-1.6.4/) · [Vérifier et reconstruire l’archive](./VideoBrave-1.6.4/docs/PUBLICATION.md)

| Version précédente | Sources | Installation |
| --- | --- | --- |
| 1.5.1 | [Dossier 1.5.1](./VideoBrave-1.5.1/) | [ZIP 1.5.1](./VideoBrave-macOS-1.5.1.zip?raw=true) |
| 1.4 | [Dossier 1.4](./VideoBrave-1.4/) | [ZIP 1.4](./VideoBrave-macOS-1.4.zip?raw=true) |
