# Vidéo Brave pour macOS

Téléchargez la vidéo YouTube ou TikTok en cours de lecture et enregistrez des directs en MP4 ou MKV. L’extension mémorise votre dossier de destination, y compris sur un disque externe. Son interface est en français.

**[Télécharger Vidéo Brave 1.4 pour macOS](./VideoBrave-macOS-1.4.zip?raw=true)**

## Installation rapide

1. Décompressez le ZIP, ouvrez le dossier `VideoBrave-1.4` et double-cliquez sur `Installer.command`. Attendez le message **Connexion locale 1.4 vérifiée**.
2. Ouvrez `brave://extensions` dans Brave. Activez le **Mode développeur**, puis cliquez sur **Charger l’extension non empaquetée**.
3. Dans la fenêtre de sélection, appuyez sur **⌘ ⇧ G**, collez `~/Library/Application Support/VideoBrave/Extension` et validez. Épinglez **Vidéo Brave** dans le menu des extensions.
4. Ouvrez une vidéo, cliquez sur l’icône **↓**, choisissez votre dossier et cliquez sur **Ajouter aux téléchargements**.

L’installateur vérifie Python 3, yt-dlp, FFmpeg et Deno. Si un outil manque, il utilise Homebrew. Pour une mise à jour ou un dépannage, suivez le [guide d’installation](docs/INSTALLATION.md).

## Vidéos et directs

| Contenu | Commande dans Brave |
| --- | --- |
| Vidéo YouTube ou Short | Ouvrez sa page puis cliquez sur **Ajouter aux téléchargements**. |
| Vidéo du fil TikTok | Lancez la lecture puis ouvrez l’extension. Le lien de partage peut aussi être collé manuellement. |
| YouTube en direct | Cliquez sur **Enregistrer le direct**. L’enregistrement démarre à son tour dans la file. |
| TikTok LIVE | Cliquez sur **Enregistrer l’onglet LIVE TikTok**. La capture démarre immédiatement et inclut l’image et le son de cet onglet. |

Pour conserver un direct, cliquez sur **Terminer et garder**. Retrouvez les réglages de qualité, les formats et les commandes de la file dans le [mode d’emploi](docs/UTILISATION.md).

## Fichiers du projet

Le [dossier de la version 1.4](VideoBrave-1.4/) contient chaque fichier source, l’installateur et les icônes. Le ZIP téléchargeable contient cette même version. Son empreinte SHA-256 est `a8acbd48777071c2b1cfca2a62a0696a4f226fefc8f78a46cf8f2fb87e07830d`.

Le service vidéo s’exécute sur le Mac et communique avec Brave sur l’adresse locale 127.0.0.1. L’installation génère une configuration propre au compte macOS. Utilisez l’extension pour les contenus que vous êtes autorisé à enregistrer.
