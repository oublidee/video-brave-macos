# Installer Vidéo Brave sur macOS

## Version 1.6.4

Décompressez la distribution et lancez **Installer.command**. Quand le Terminal affiche **Connexion locale 1.6.4 vérifiée**, chargez le dossier installé dans Brave ou rechargez la carte existante. Pour les étapes détaillées, suivez le guide de cette version.

[Guide complet 1.6.4](../VideoBrave-1.6.4/docs/INSTALLATION.md) · [Télécharger le ZIP d’installation](../VideoBrave-macOS-1.6.4.zip?raw=true)

## Version 1.5.1

Pour une première installation, décompressez l’archive 1.5.1 puis lancez **Installer.command**. Si Vidéo Brave est déjà installée, terminez vos enregistrements avant de lancer l’installateur, puis rechargez l’extension dans Brave.

[Guide complet 1.5.1](https://github.com/oublidee/video-brave-macos/blob/v1.5.1/VideoBrave-1.5.1/docs/INSTALLATION.md) · [Télécharger le ZIP d’installation](https://github.com/oublidee/video-brave-macos/releases/download/v1.5.1/VideoBrave-macOS-1.5.1.zip)

## Version 1.4

### Première installation

1. Utilisez Brave stable sur macOS. Téléchargez [VideoBrave-macOS-1.4.zip](https://github.com/oublidee/video-brave-macos/raw/refs/tags/v1.5.1/VideoBrave-macOS-1.4.zip) et décompressez complètement l’archive dans le Finder. Si vous avez cloné ce dépôt, ouvrez directement son dossier `VideoBrave-1.4`.
2. Dans ce dossier, double-cliquez sur **Installer.command** avec votre compte macOS habituel. Le Terminal affiche les étapes. Le script utilise les outils déjà installés et installe les dépendances manquantes via Homebrew. S’il demande Homebrew, suivez les instructions du [site officiel](https://brew.sh/fr/) puis relancez le script.
3. Attendez **Connexion locale 1.4 vérifiée**. Cela confirme que le service local répond. Vous pouvez fermer le Terminal.
4. Saisissez `brave://extensions` dans la barre d’adresse de Brave. Activez le **Mode développeur**, puis cliquez sur **Charger l’extension non empaquetée**.
5. Appuyez sur **⌘ ⇧ G** et collez le chemin ci-dessous. Validez avec Entrée, puis sélectionnez le dossier. Cette copie installée contient la configuration générée pour votre Mac.

   ```text
   ~/Library/Application Support/VideoBrave/Extension
   ```

6. Vérifiez que la carte affiche **Vidéo Brave 1.4.0**. Dans le menu en forme de pièce de puzzle, épinglez l’extension. Rechargez les onglets TikTok déjà ouverts avec **⌘ R**.

### Mettre à jour une installation existante

Terminez les enregistrements en cours. Exécutez le nouvel **Installer.command**, attendez la confirmation, puis cliquez sur **↻** sur la carte de l’extension dans `brave://extensions`. Validez les nouvelles permissions de capture si Brave le demande. Depuis les versions 1.1 à 1.3, le service reprend le dossier, les réglages et l’historique. Depuis la 1.0, choisissez à nouveau le dossier de destination.

### En cas de difficulté

| Symptôme | Action |
| --- | --- |
| Le Terminal affiche une erreur | Relevez la première erreur. Si elle concerne Homebrew ou une dépendance, corrigez-la puis relancez le script. |
| Brave indique que le service ne répond pas | Relancez l’installateur, vérifiez son message de réussite puis rechargez la carte de l’extension. Le journal se trouve dans `~/Library/Application Support/VideoBrave/service.log`. |
| Brave ne trouve pas la configuration | Rechargez l’extension depuis le chemin de l’étape 5. |
| Le dossier de destination est refusé | Vérifiez que le disque est monté et accessible en écriture. Essayez **Saisir un chemin** avec `~/Downloads`. |

### Désinstaller l’extension et arrêter le service

Terminez les captures, puis supprimez **Vidéo Brave** dans `brave://extensions`. Pour arrêter le service du compte macOS, exécutez dans le Terminal :

```sh
launchctl bootout "gui/$(id -u)/fr.videobrave.service"
```

Dans le Finder, déplacez ensuite `~/Library/LaunchAgents/fr.videobrave.service.plist` vers la Corbeille pour empêcher son démarrage à la prochaine ouverture de session. Le dossier `~/Library/Application Support/VideoBrave` contient le service et vos préférences. Vos vidéos sont enregistrées dans le dossier de destination que vous avez choisi.
