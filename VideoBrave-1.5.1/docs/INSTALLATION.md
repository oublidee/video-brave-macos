# Installer Vidéo Brave 1.5.1 sur le Mac

## Première installation

1. Installe Brave pour macOS si nécessaire. Télécharge l’archive de la version 1.5.1 et décompresse-la dans le Finder. Si tu as cloné le projet, ouvre son dossier **VideoBrave-1.5.1**.
2. Double-clique sur **Installer.command**. Le Terminal vérifie Python 3.9 ou ultérieur, yt-dlp, FFmpeg, FFprobe et Deno. Si un outil manque, le script utilise Homebrew. Un accès Internet est nécessaire pour installer les dépendances manquantes et pour récupérer les vidéos. [Homebrew pour macOS](https://brew.sh/fr/)
3. Attends le message **Connexion locale 1.5.1 vérifiée**. L’installateur a démarré le service sur le Mac, vérifié sa version et préparé le dossier de l’extension.
4. Ouvre `brave://extensions` dans Brave. Active **Mode développeur**, puis clique sur **Charger l’extension non empaquetée**.
5. Dans le sélecteur, appuie sur **⌘ ⇧ G** et colle le chemin ci-dessous. Valide puis sélectionne le dossier. Il contient le fichier de connexion généré pour ton compte macOS.

   ```text
   ~/Library/Application Support/VideoBrave/Extension
   ```

6. Vérifie que la carte **Vidéo Brave** affiche **1.5.1**. Épingle-la dans le menu des extensions et recharge avec **⌘ R** les onglets TikTok déjà ouverts.
7. Clique sur **↓ → Choisir…** et sélectionne ton dossier. Si le panneau se ferme pendant la sélection, rouvre-le pour vérifier le chemin affiché.

## Installer la 1.5.1 quand une version précédente est présente

Termine les enregistrements et les téléchargements en cours. Exécute **Installer.command** depuis le nouveau dossier, puis clique sur **↻** sur la carte **Vidéo Brave** dans `brave://extensions`. Recharge les onglets TikTok. Depuis les versions 1.1 à 1.5, la destination, le format, la qualité et l’historique existants sont repris lorsqu’ils ont été enregistrés. Les choix de pistes déjà enregistrés dans une tâche de la 1.5 sont repris. Depuis la 1.0, choisis à nouveau ton dossier.

## En cas de difficulté

| Ce que tu vois | Action |
| --- | --- |
| Le Terminal demande Homebrew ou signale un outil manquant | Installe Homebrew ou répare l’outil indiqué, puis relance **Installer.command**. FFprobe est fourni avec la formule `ffmpeg`. |
| « Le service Vidéo Brave 1.5.1 ne répond pas » | Relance l’installateur, attends la confirmation, puis recharge la carte dans Brave. Le journal se trouve dans `~/Library/Application Support/VideoBrave/service.log`. |
| La configuration est introuvable | Charge la copie de l’étape 5. L’installateur y a ajouté la configuration locale. |
| YouTube demande une confirmation d’âge | Lance la vidéo sur YouTube dans Brave et suis la confirmation si elle apparaît. Quand elle joue, ouvre **Enregistrer depuis le lecteur YouTube → Enregistrer la lecture**. |
| Le dossier a disparu ou l’écriture est refusée | Rebranche le disque, vérifie son espace libre ou essaie **Saisir un chemin** avec `~/Downloads`. |
| macOS bloque l’ouverture du script | Vérifie la provenance de l’archive et consulte l’alerte dans **Réglages Système → Confidentialité et sécurité**. |

## Désinstallation

Termine les captures, supprime la carte Vidéo Brave dans `brave://extensions`, puis arrête le service de ton compte dans le Terminal.

```sh
launchctl bootout "gui/$(id -u)/fr.videobrave.service"
```

Dans le Finder, déplace ensuite `~/Library/LaunchAgents/fr.videobrave.service.plist` dans la Corbeille pour empêcher son lancement à la prochaine session. Le dossier `~/Library/Application Support/VideoBrave` contient le service et tes préférences. Les vidéos se trouvent dans le dossier de destination que tu as choisi.
