# Utiliser Vidéo Brave sur macOS

## Version 1.6.4

Dans **↓ → Tous les médias de la chaîne…**, recherchez les publications puis choisissez les fichiers à enregistrer. Le maximum initial est de **100 fichiers par lot**. Vous pouvez le modifier ou choisir **Sans limite**. Les pages de résultats restent consultables après avoir atteint le maximum.

[Guide complet 1.6.4](../VideoBrave-1.6.4/docs/UTILISATION.md) · [Télécharger le ZIP d’installation](../VideoBrave-macOS-1.6.4.zip?raw=true)

## Version 1.5.1

Le guide 1.5.1 détaille le téléchargement de la vidéo en cours, les pistes audio et les sous-titres, l’enregistrement d’un direct et la capture d’une lecture autorisée dans YouTube.

[Guide complet 1.5.1](https://github.com/oublidee/video-brave-macos/blob/v1.5.1/VideoBrave-1.5.1/docs/UTILISATION.md) · [Télécharger le ZIP d’installation](https://github.com/oublidee/video-brave-macos/releases/download/v1.5.1/VideoBrave-macOS-1.5.1.zip)

## Version 1.4

### Choisir le dossier, la qualité et le format

Cliquez sur l’icône **↓**, puis sur **Choisir…**. Sélectionnez un dossier sur le Mac ou un disque externe. Si le panneau se ferme, rouvrez-le. Le chemin affiché sous **Destination** confirme la mémorisation. **Saisir un chemin** accepte aussi un dossier existant comme `~/Downloads`.

Choisissez **Meilleure disponible**, **1080p** ou **720p**, puis **MP4** ou **MKV**. Chaque vidéo ajoutée garde les réglages choisis à cet instant. MP4 est le format par défaut. Pour une vidéo téléchargée, FFmpeg conserve les flux compatibles et les convertit si nécessaire. Le service vérifie le fichier final avant de signaler la réussite.

### Télécharger la vidéo en cours

**YouTube.** Ouvrez une vidéo ou un Short, cliquez sur **↓**, puis sur **Ajouter aux téléchargements**.

**TikTok.** Dans le fil, laissez jouer la vidéo souhaitée puis ouvrez **↓**. L’extension recherche la publication associée au lecteur visible et vérifie de nouveau la vidéo au clic sur **Ajouter aux téléchargements**. Si la détection échoue, rechargez la page avec **⌘ R** et relancez la lecture. Vous pouvez aussi utiliser **Partager → Copier le lien** dans TikTok, puis **Coller un lien TikTok → Utiliser ce lien** dans l’extension.

### Enregistrer un direct

| | YouTube LIVE | TikTok LIVE |
| --- | --- | --- |
| Démarrer | Ouvrez la page du direct et cliquez sur **Enregistrer le direct**. | Lancez le LIVE dans l’onglet actif puis cliquez sur **Enregistrer l’onglet LIVE TikTok**. |
| Pendant l’enregistrement | Le service récupère le flux à partir du moment où le travail démarre dans la file. Vous pouvez changer d’onglet. | Gardez Brave ouvert et laissez le direct en lecture. Vous pouvez fermer le panneau de l’extension. Le compteur en Mo indique la quantité reçue. |
| Contenu enregistré | Le flux vidéo et audio fourni par YouTube. | L’image visible et le son de l’onglet. Passez le lecteur en plein écran avant la capture pour masquer le chat. |
| Conserver le résultat | Cliquez sur **Terminer et garder**. | Cliquez sur **Terminer et garder**, puis attendez la fin de la conversion. |

Gardez le Mac éveillé et prévoyez assez d’espace pour la capture temporaire et le fichier final. **Annuler** abandonne l’enregistrement.

### Suivre et retrouver les fichiers

- **En attente** indique qu’une autre vidéo occupe la file. **Retirer** enlève une tâche en attente.
- Le pourcentage correspond au flux en cours. Il peut repartir de zéro lorsque l’audio est téléchargé après l’image.
- **Réessayer** relance un téléchargement en échec. Si une capture TikTok est encore disponible après un échec de conversion, le service peut retenter sa conversion.
- **Afficher dans le Finder** sélectionne le fichier terminé. **Effacer l’historique** conserve les vidéos enregistrées sur le disque.

Si un site modifie son lecteur et qu’un téléchargement échoue, vérifiez d’abord que la vidéo est toujours accessible. Pour mettre à jour un yt-dlp installé avec Homebrew, exécutez `brew update` puis `brew upgrade yt-dlp`. Consultez le [guide d’installation](INSTALLATION.md) pour les erreurs de connexion au service local.
