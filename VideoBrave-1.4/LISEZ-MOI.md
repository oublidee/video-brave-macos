# Vidéo Brave 1.4 pour macOS

## Installer la mise à jour depuis la version 1.2, 1.1 ou 1.0

1. Décompresse entièrement le ZIP. Double-clique sur Installer.command dans le nouveau dossier VideoBrave-1.4. Utilise ton compte macOS habituel. Si le Terminal signale une erreur, conserve le message affiché.
2. Attends « Connexion locale 1.4 vérifiée ». L’installateur vérifie Python 3, yt-dlp, FFmpeg et Deno et utilise Homebrew si une dépendance manque.
3. Dans Brave, ouvre brave://extensions. Sur la carte Vidéo Brave, clique sur la flèche circulaire de rechargement. Vérifie que la carte affiche 1.4.0. Recharge les onglets TikTok déjà ouverts avec ⌘R pour activer la détection du fil. Si Brave demande une confirmation pour l’accès local, valide-la.
4. Pour une première installation, active le mode développeur sur cette page puis choisis « Charger l’extension non empaquetée ». Avec ⌘⇧G, ouvre ~/Library/Application Support/VideoBrave/Extension et sélectionne ce dossier. Cette copie installée contient la configuration de connexion propre à ton Mac.

## Choisir un dossier

Clique sur l’icône de Vidéo Brave, puis sur « Choisir… ». Une fenêtre macOS permet de sélectionner le dossier, y compris sur un disque externe. Tu peux faire ce choix depuis n’importe quel onglet. Rouvre le panneau s’il s’est refermé pendant la sélection. Le chemin affiché sous Destination confirme l’enregistrement. Annuler conserve le dossier précédent.

« Saisir un chemin » permet aussi de coller directement un chemin existant, par exemple ~/Downloads, puis de cliquer sur Enregistrer. Dans les deux cas, le service contrôle qu’il peut écrire dans le dossier avant de mémoriser le choix. En cas de refus macOS, choisis un autre dossier accessible ou vérifie les autorisations dans Réglages Système → Confidentialité et sécurité.

## Télécharger

Ouvre une vidéo publique YouTube, un Short ou la page individuelle d’une vidéo TikTok. Depuis le fil TikTok, clique sur l’icône pendant la lecture. L’extension repère le lecteur visible en lecture, lit les métadonnées de sa publication et, si nécessaire, utilise la ressource TikTok fournie à ce lecteur. Elle vérifie de nouveau la vidéo au clic sur Ajouter. Le lien manuel reste disponible. Avec une ressource directe, le site fournit la qualité effectivement lue dans Brave. Si cette adresse expire, rouvre le panneau sur la vidéo pour actualiser la détection. Si plusieurs vidéos sont ambiguës, utilise Partager → Copier le lien dans TikTok, puis « Coller un lien TikTok » → « Utiliser ce lien » dans l’extension. Les liens courts vm.tiktok.com, vt.tiktok.com et tiktok.com/t/ sont acceptés. Choisis la meilleure qualité disponible, 1080p ou 720p, sélectionne MP4 (par défaut) ou MKV, puis clique sur Ajouter aux téléchargements. Le format est mémorisé et chaque ajout conserve le format choisi. La file traite une vidéo à la fois. Chaque entrée garde sa destination et sa qualité. Pendant la récupération de flux vidéo et audio séparés, le pourcentage correspond au flux en cours. FFmpeg copie les flux dans le conteneur choisi. En cas d’incompatibilité, il réencode en H.264 et AAC. FFprobe vérifie le conteneur et la présence d’une piste vidéo avant l’enregistrement final.

Le service continue quand le panneau se ferme. Annuler interrompt un transfert, Retirer enlève une vidéo en attente. Les fichiers de travail sont nettoyés après un transfert terminé, annulé ou en échec. Réessayer utilise le dossier et la qualité actuellement sélectionnés. Afficher dans le Finder sélectionne le fichier terminé. Effacer l’historique conserve les fichiers sur disque.

## Enregistrer un direct public

Pour TikTok, ouvre le LIVE dans Brave et démarre sa lecture. Pour obtenir uniquement la vidéo, mets d’abord le lecteur en plein écran. Clique sur l’icône de Vidéo Brave puis sur « Enregistrer l’onglet LIVE TikTok ». Le bouton capture le contenu visible et le son de cet onglet, y compris les commentaires ou contrôles affichés. Tu peux refermer le panneau. Garde Brave ouvert et le direct en lecture. « Terminer et garder » prépare le fichier MP4 ou MKV dans ton dossier habituel. « Annuler » abandonne la capture. Si tu quittes la page ou fermes l’onglet, le service essaie de finaliser les données déjà reçues.

Pour YouTube, ouvre le direct et clique sur « Enregistrer le direct ». Le service récupère le flux de la plateforme quand son tour arrive dans la file. Utilise « Terminer et garder » pour terminer le fichier. Un direct TikTok capturé depuis Brave démarre immédiatement ; sa conversion peut attendre si le service termine un autre téléchargement.

Laisse le Mac éveillé, avec assez d’espace pour l’enregistrement et sa conversion. La qualité de TikTok dépend de l’image affichée, de la taille de l’onglet et de la qualité choisie. Brave peut demander d’accepter les nouvelles permissions de capture à la mise à jour. La capture est déclenchée par ton clic.

## Fonctionnement et dépannage

La version 1.4 utilise un service du compte macOS démarré à l’ouverture de session par launchd. Il écoute sur 127.0.0.1, avec un port et un secret générés à l’installation. Le dossier, la qualité et la liste 1.4 sont mémorisés pour ce compte Mac. La liste et les réglages de 1.0 restent dans l’ancien stockage de Brave. La mise à jour depuis 1.1 ou 1.2 reprend le même dossier, la qualité et l’historique. Depuis 1.0, sélectionne ton dossier une première fois. Tes vidéos déjà enregistrées restent dans leurs dossiers.

- « Le service ne répond pas » : relance l’installateur 1.4 et recharge ensuite la carte de l’extension. Si le test intégré échoue, le Terminal affiche le diagnostic. Le journal technique se trouve dans ~/Library/Application Support/VideoBrave/service.log.
- Un disque externe doit être monté et accessible en écriture. Libère de l’espace si le transfert échoue pendant le téléchargement ou l’assemblage.
- Les contenus privés nécessitant une connexion, publications photo et contenus protégés par DRM sortent du périmètre. Enregistre les vidéos que tu es autorisé à télécharger. L’extension ne lit pas les cookies.
- Si le site change, mets yt-dlp à jour. Pour une installation Homebrew, exécute brew update puis brew upgrade yt-dlp.
- Pour désactiver le service, utilise launchctl bootout gui/$(id -u)/fr.videobrave.service dans le Terminal. Pour empêcher son prochain démarrage automatique, retire ensuite le fichier ~/Library/LaunchAgents/fr.videobrave.service.plist. Tu peux supprimer l’extension dans brave://extensions.
