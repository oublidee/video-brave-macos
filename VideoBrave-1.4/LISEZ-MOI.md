# Vidéo Brave 1.4 pour macOS

**La version 1.4 est complète.** Tu peux l’installer directement sur un Mac équipé de Brave. [Télécharger le ZIP d’installation](../VideoBrave-macOS-1.4.zip?raw=true)

## Première installation

1. Décompresse le ZIP dans le Finder. Ouvre le dossier **VideoBrave-1.4** et double-clique sur **Installer.command**.
2. Attends le message **« Connexion locale 1.4 vérifiée »**. Si une dépendance manque, l’installateur utilise Homebrew. Si le Terminal demande d’installer Homebrew, suis le [guide d’installation](../docs/INSTALLATION.md), puis relance **Installer.command**.
3. Dans Brave, ouvre `brave://extensions`, active le **Mode développeur** et clique sur **Charger l’extension non empaquetée**.
4. Appuie sur **⌘ ⇧ G**, colle `~/Library/Application Support/VideoBrave/Extension`, puis valide. Sélectionne ce dossier préparé par l’installateur.
5. Vérifie que la carte **Vidéo Brave** affiche **1.4.0**. Épingle l’extension dans le menu en forme de pièce de puzzle. Si TikTok était déjà ouvert, recharge son onglet avec **⌘ R**.

## Si tu utilises déjà une version précédente

Termine les enregistrements en cours, décompresse la version 1.4 et lance **Installer.command**. Après la confirmation, ouvre `brave://extensions` et clique sur **↻** sur la carte **Vidéo Brave**. Accepte la permission de capture si Brave la demande, puis recharge les onglets TikTok ouverts avec **⌘ R**.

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

La version 1.4 utilise un service du compte macOS démarré à l’ouverture de session par launchd. Il écoute sur 127.0.0.1, avec un port et un secret générés à l’installation. Le dossier, la qualité et la liste 1.4 sont mémorisés pour ce compte Mac. La liste et les réglages de 1.0 restent dans l’ancien stockage de Brave. La mise à jour depuis la 1.1, la 1.2 ou la 1.3 reprend le même dossier, la qualité et l’historique. Depuis 1.0, sélectionne ton dossier une première fois. Tes vidéos déjà enregistrées restent dans leurs dossiers.

- « Le service ne répond pas » : relance l’installateur 1.4 et recharge ensuite la carte de l’extension. Si le test intégré échoue, le Terminal affiche le diagnostic. Le journal technique se trouve dans ~/Library/Application Support/VideoBrave/service.log.
- Un disque externe doit être monté et accessible en écriture. Libère de l’espace si le transfert échoue pendant le téléchargement ou l’assemblage.
- Les contenus privés nécessitant une connexion, publications photo et contenus protégés par DRM sortent du périmètre. Enregistre les vidéos que tu es autorisé à télécharger. L’extension ne lit pas les cookies.
- Si le site change, mets yt-dlp à jour. Pour une installation Homebrew, exécute brew update puis brew upgrade yt-dlp.
- Pour désactiver le service, utilise launchctl bootout gui/$(id -u)/fr.videobrave.service dans le Terminal. Pour empêcher son prochain démarrage automatique, retire ensuite le fichier ~/Library/LaunchAgents/fr.videobrave.service.plist. Tu peux supprimer l’extension dans brave://extensions.
