# Vidéo Brave pour macOS

Téléchargez la vidéo YouTube ou TikTok en cours de lecture et enregistrez des directs en MP4 ou MKV. L’extension mémorise votre dossier de destination, y compris sur un disque externe. Son interface est en français.

**[Télécharger la version complète 1.5.1 pour macOS](./VideoBrave-macOS-1.5.1.zip?raw=true)**

L’archive contient l’extension, l’installateur macOS, les guides en français, les sources et les tests. Elle permet une première installation.

## Installation rapide

1. Décompressez le ZIP, ouvrez le dossier `VideoBrave-1.5.1` et double-cliquez sur `Installer.command`. Attendez le message **Connexion locale 1.5.1 vérifiée**.
2. Ouvrez `brave://extensions` dans Brave. Activez le **Mode développeur**, puis cliquez sur **Charger l’extension non empaquetée**.
3. Dans la fenêtre de sélection, appuyez sur **⌘ ⇧ G**, collez `~/Library/Application Support/VideoBrave/Extension` et validez. Épinglez **Vidéo Brave** dans le menu des extensions.
4. Ouvrez une vidéo, cliquez sur l’icône **↓**, choisissez votre dossier et cliquez sur **Ajouter aux téléchargements**.

L’installateur vérifie Python 3, yt-dlp, FFmpeg et Deno. Si un outil manque, il utilise Homebrew. Pour une mise à jour ou un dépannage, suivez le [guide d’installation](docs/INSTALLATION.md).

## Choisir les langues ou enregistrer depuis le lecteur

Pour intégrer plusieurs langues dans un même fichier, ouvrez **Pistes audio et sous-titres → Analyser les pistes**. Cochez les bandes-son et les légendes proposées par la vidéo, puis choisissez les pistes à lire par défaut.

Si YouTube demande une confirmation d’âge, lancez d’abord la vidéo dans Brave et suivez les indications du lecteur. Une fois la lecture autorisée, cliquez sur **Enregistrer depuis le lecteur YouTube → Enregistrer la lecture**. Ce mode enregistre en temps réel à partir de la position actuelle, avec le son entendu et les sous-titres visibles dans l’image. [Notes de version 1.5.1](VideoBrave-1.5.1/docs/VERSION-1.5.1.md)

## Vidéos et directs

| Contenu | Commande dans Brave |
| --- | --- |
| Vidéo YouTube ou Short | Ouvrez sa page puis cliquez sur **Ajouter aux téléchargements**. |
| Vidéo du fil TikTok | Lancez la lecture puis ouvrez l’extension. Le lien de partage peut aussi être collé manuellement. |
| YouTube en direct | Cliquez sur **Enregistrer le direct**. L’enregistrement démarre à son tour dans la file. |
| TikTok LIVE | Cliquez sur **Enregistrer l’onglet LIVE TikTok**. La capture démarre immédiatement et inclut l’image et le son de cet onglet. |

Pour conserver un direct, cliquez sur **Terminer et garder**. Retrouvez les réglages de qualité, les formats et les commandes de la file dans le [mode d’emploi](docs/UTILISATION.md).

## Fichiers du projet

Le [dossier de la version 1.5.1](VideoBrave-1.5.1/) contient les 34 fichiers de la distribution. L’empreinte SHA-256 du ZIP est `e168097d3a72a373dbb2949dfcc73a5734323084c0c240f9f82366357d0cc037`. [Fichier de vérification](VideoBrave-macOS-1.5.1.zip.sha256)

La version 1.4 est également disponible. [Sources 1.4](VideoBrave-1.4/) · [ZIP 1.4](./VideoBrave-macOS-1.4.zip?raw=true)

Le service vidéo s’exécute sur le Mac et communique avec Brave sur l’adresse locale 127.0.0.1. L’installation génère une configuration propre au compte macOS. Utilisez l’extension pour les contenus que vous êtes autorisé à enregistrer.
