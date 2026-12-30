# Installer Vidéo Brave 1.6.4 sur le Mac

## Première installation

1. Installe Brave pour macOS si nécessaire. Télécharge l’archive de la version 1.6.4 et décompresse-la dans le Finder. Si tu as cloné le projet, ouvre son dossier **VideoBrave-1.6.4**.
2. Double-clique sur **Installer.command**. Le Terminal vérifie Python 3.9 ou ultérieur, yt-dlp, FFmpeg, FFprobe et Deno. Si un outil manque, le script utilise Homebrew. Un accès Internet est nécessaire pour installer les dépendances manquantes et pour récupérer les vidéos. [Homebrew pour macOS](https://brew.sh/fr/)
3. Attends le message **Connexion locale 1.6.4 vérifiée**. L’installateur a démarré le service sur le Mac, vérifié sa version et préparé le dossier de l’extension.
4. Ouvre `brave://extensions` dans Brave. Active **Mode développeur**, puis clique sur **Charger l’extension non empaquetée**.
5. Dans le sélecteur, appuie sur **⌘ ⇧ G** et colle le chemin ci-dessous. Valide puis sélectionne le dossier. Il contient le fichier de connexion généré pour ton compte macOS.

   ```text
   ~/Library/Application Support/VideoBrave/Extension
   ```

6. Vérifie que la carte **Vidéo Brave** affiche **1.6.4**. Épingle-la dans le menu des extensions et recharge avec **⌘ R** les onglets YouTube, TikTok et X.com déjà ouverts.
7. Clique sur **↓ → Choisir…** et sélectionne ton dossier. Si le panneau se ferme pendant la sélection, rouvre-le pour vérifier le chemin affiché.

## Installer la 1.6.4 quand une version précédente est présente

Termine les enregistrements et les téléchargements en cours. Exécute **Installer.command** depuis le nouveau dossier, puis clique sur **↻** sur la carte **Vidéo Brave** dans `brave://extensions`. Vérifie que la carte affiche **1.6.4**. Dans les onglets YouTube, TikTok et X.com ouverts, appuie sur **⌘ R**. Depuis les versions 1.1 à 1.6.3, le service reprend la destination, le format, la qualité et l’historique enregistrés sur le Mac. Depuis la 1.0, choisis à nouveau ton dossier. Ferme les anciens catalogues et ouvre le nouveau depuis le profil.

Brave peut demander de confirmer l’accès aux pages YouTube, TikTok et X.com. Le catalogue lit les rubriques dans un onglet temporaire du même profil Brave. Il utilise un second onglet quand il doit examiner le détail d’une publication. Le service macOS utilise aussi yt-dlp pour lire l’index public des chaînes YouTube. Connecte-toi directement sur le site quand il te le demande. Une première installation commence avec une file vide.

Pour vérifier l’installation, ouvre un profil, clique sur **↓ → Tous les médias de la chaîne…** et vérifie le nom du compte puis le dossier dans l’onglet du catalogue. Lance une recherche et sélectionne un fichier pour ton premier essai.

## En cas de difficulté

| Ce que tu vois | Action |
| --- | --- |
| Le Terminal demande Homebrew ou signale un outil manquant | Installe Homebrew ou répare l’outil indiqué, puis relance **Installer.command**. FFprobe est fourni avec la formule `ffmpeg`. |
| « Le service Vidéo Brave 1.6.4 ne répond pas » | Relance l’installateur, attends la confirmation, puis recharge la carte dans Brave. Le journal se trouve dans `~/Library/Application Support/VideoBrave/service.log`. |
| La configuration est introuvable | Charge la copie de l’étape 5. L’installateur y a ajouté la configuration locale. |
| YouTube demande une confirmation d’âge | Lance la vidéo sur YouTube dans Brave et suis la confirmation si elle apparaît. Quand elle joue, ouvre **Enregistrer depuis le lecteur YouTube → Enregistrer la lecture**. |
| Le dossier a disparu ou l’écriture est refusée | Rebranche le disque, vérifie son espace libre ou essaie **Saisir un chemin** avec `~/Downloads`. |
| Sur « Pour vous », le lecteur est visible et « Télécharger » est grisé | Vérifie **v1.6.4** en bas du panneau et la présence du dossier de destination. Recharge l’onglet X.com avec **⌘ R**, fais apparaître la vidéo et rouvre **↓**. Si le post arrive après quelques secondes, utilise **Actualiser la détection**. |
| Le panneau signale que le lien de la publication est en attente | Lorsque le post a fini de s’afficher, relance la détection. Tu peux aussi ouvrir le post et rouvrir **↓**. |
| Le lot affiche « À confirmer » | La vérification finale a trouvé une vidéo muette ou une capture silencieuse. Clique sur **Télécharger** pour la conserver ou sur **Annuler**. |
| « Tous les médias de la chaîne… » est grisé | Ouvre le profil de l’auteur en cliquant sur son nom, puis rouvre le menu depuis cette page. |
| Une rubrique X.com reste en attente | Clique sur **Afficher l’onglet de lecture** quand le bouton apparaît. Vérifie que le site affiche le profil. Si X.com te demande de te connecter, utilise sa page, puis reviens au catalogue et relance la recherche au besoin. |
| Une vidéo YouTube porte la mention « Titre à vérifier » | YouTube n’a pas encore fourni de titre exploitable. Tu peux saisir ton propre nom avant de télécharger la sélection. |
| Le compteur affiche 100 fichiers cochés et davantage de médias trouvés | Le maximum initial est de 100. Modifie **Maximum de fichiers par lot** ou coche **Sans limite**, puis clique sur **Tout sélectionner**. |
| Le bouton de téléchargement est grisé après avoir diminué le maximum | Décoche des fichiers, augmente la valeur, ou clique sur **Tout sélectionner** pour garder les premiers fichiers déjà cochés jusqu’au nouveau maximum. |
| Une seule photo apparaît pour l’instant dans un album X.com | Laisse le catalogue et ses onglets de lecture ouverts. Le nombre de publications en attente diminue à mesure que le détail des albums arrive. |
| Le catalogue indique une recherche incomplète ou limitée | Vérifie que le site montre les publications dans ton profil Brave. Dans les détails de l’extension, autorise l’accès au site concerné. Recharge l’onglet, puis relance la recherche. Les médias déjà trouvés restent sélectionnables. |
| Le lot attend et aucun fichier ne démarre | Dans le menu, vérifie le dossier. Si **File en pause** apparaît, clique sur **Reprendre la file**. Une diffusion à démarrer dans le lecteur attend ton clic sur **Enregistrer ce direct**. |
| macOS bloque l’ouverture du script | Vérifie la provenance de l’archive et consulte l’alerte dans **Réglages Système → Confidentialité et sécurité**. |

## Désinstallation

Termine les captures, supprime la carte Vidéo Brave dans `brave://extensions`, puis arrête le service de ton compte dans le Terminal.

```sh
launchctl bootout "gui/$(id -u)/fr.videobrave.service"
```

Dans le Finder, déplace ensuite `~/Library/LaunchAgents/fr.videobrave.service.plist` dans la Corbeille pour empêcher son lancement à la prochaine session. Le dossier `~/Library/Application Support/VideoBrave` contient le service et tes préférences. Les vidéos se trouvent dans le dossier de destination que tu as choisi.
