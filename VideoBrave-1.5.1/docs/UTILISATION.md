# Télécharger et choisir les langues

## Vidéo en cours de lecture

Sur YouTube, ouvre une vidéo, un Short ou une rediffusion. Sur TikTok, lance la vidéo souhaitée dans le fil ou ouvre sa publication. Clique sur **↓**. Vérifie le titre affiché. Si la détection du fil est ambiguë, ouvre la publication ou utilise **Partager → Copier le lien**, puis **Coller un lien TikTok → Utiliser ce lien**. Les liens courts sont acceptés.

Choisis le dossier, la qualité et le format. Si le site propose uniquement une image plus haute que le plafond choisi, la conversion peut prendre davantage de temps. La destination peut être sur le Mac ou sur un disque externe. Un clic sur **Ajouter aux téléchargements** lance le mode automatique.

## Plusieurs pistes dans le même fichier

Ouvre **Pistes audio et sous-titres → Analyser les pistes**. Garde le panneau ouvert pendant l’analyse et jusqu’à l’ajout. La recherche porte sur la publication affichée. Les choix sont ensuite enregistrés avec la tâche et le service continue même si tu fermes le panneau.

| Réglage | Effet dans le fichier |
| --- | --- |
| **Pistes audio à intégrer** | Coche une ou plusieurs langues. Lorsque la plateforme les identifie, la version originale, l’audiodescription et le commentaire apparaissent dans le libellé. Sans choix audio explicite, le service garde une piste recommandée si la vidéo contient du son. |
| **Audio à lire en premier** | Désigne la piste placée en tête et marquée par défaut. Les autres restent accessibles dans le lecteur. |
| **Sous-titres à intégrer** | Recherche par nom ou code, par exemple `fr`. **Publication** désigne les légendes fournies avec la vidéo. **Automatiques** regroupe la transcription ou les traductions que la plateforme met à disposition. Les deux peuvent coexister dans la même langue. |
| **Sous-titre préféré** | Si plusieurs légendes sont cochées, choisis celle à marquer par défaut. Le lecteur peut appliquer ses propres préférences de langue et d’affichage. Décoche toutes les légendes pour exporter sans piste de texte ajoutée. |
| **Revenir au téléchargement automatique** | Efface les choix pour la vidéo affichée et rétablit le téléchargement rapide. |

La recherche conserve les cases cochées même lorsqu’elles sont masquées par un filtre. **Afficher la suite** parcourt les longues listes. Le service accepte jusqu’à 32 pistes audio et 32 pistes de sous-titres par fichier. Il vérifie de nouveau leur disponibilité au début du travail. Une piste devenue indisponible provoque un message et permet d’ajuster le choix.

**Exemple.** Pour une vidéo qui propose ces langues, coche *français* et *anglais* dans l’audio et choisis *français* en premier. Coche les sous-titres anglais, puis ajoute la vidéo. Le même fichier contient les deux bandes-son et la légende activable.

## Choisir MP4 ou MKV

| Format | Image et son | Sous-titres intégrés |
| --- | --- | --- |
| **MP4** | H.264 ou HEVC, avec audio AAC. Les pistes compatibles sont copiées lorsque la résolution le permet. | Texte minuté MP4 (`mov_text`). |
| **MKV** | Les codecs de la source sont conservés si possible. FFmpeg convertit les flux incompatibles. | Texte SubRip (`subrip`) à l’intérieur du MKV. |

La conversion des légendes privilégie le texte et les minutages. La mise en forme propre au site peut changer. Dans VLC, sélectionne **Audio → Piste audio** ou **Sous-titres → Piste de sous-titres**. Sur un autre lecteur, ouvre le menu des langues pendant la lecture. Les textes déjà dessinés dans l’image restent visibles indépendamment des pistes choisies.

## YouTube demande une confirmation d’âge

Le service yt-dlp utilise sa propre session sur le Mac. La connexion à ton compte dans Brave appartient au lecteur YouTube. Une vidéo peut donc jouer dans l’onglet alors que le téléchargement direct ou l’analyse de ses pistes demande de confirmer ton âge.

1. Ouvre la page individuelle de la vidéo sur YouTube. Si le site demande de confirmer ton âge, suis les étapes dans le lecteur. Démarre la lecture et attends la fin d’une éventuelle annonce.
2. Choisis la langue audio et les sous-titres **dans YouTube**. Place le lecteur à l’endroit à partir duquel tu veux enregistrer et laisse la vidéo jouer.
3. Dans **↓**, vérifie la destination et le format. Déplie **Enregistrer depuis le lecteur YouTube** et clique sur **Enregistrer la lecture**. Le panneau présente cette option lorsqu’il reconnaît le refus d’âge.
4. Laisse la vidéo jouer dans son onglet. Tu peux fermer le panneau. Le compteur en Mo indique la quantité déjà reçue. À la fin de la vidéo, le service prépare le fichier. Pour l’arrêter plus tôt, utilise **Terminer et garder**. Quitter la page termine également l’enregistrement.

Ce mode enregistre en temps réel l’image visible et le son joué dans l’onglet à partir du clic. Une pause, les commandes ou du texte affichés peuvent apparaître dans le résultat. Les sous-titres visibles sont inscrits dans l’image et le fichier contient une bande-son. Pour obtenir des pistes séparées sur une vidéo accessible au téléchargement direct, utilise **Pistes audio et sous-titres**. Un lecteur qui n’a pas autorisé la lecture ou qui signale un média protégé ne peut pas démarrer cet enregistrement.

[Comprendre les limites d’âge sur YouTube](https://support.google.com/youtube/answer/2802167?hl=fr)

## Directs et rediffusions

| Contenu | Comment l’enregistrer | Langues |
| --- | --- | --- |
| **YouTube LIVE** | Ouvre le direct puis clique sur **Enregistrer le direct**. L’enregistrement commence à son tour dans la file. **Terminer et garder** prépare le fichier. | L’analyse propose les audios séparés accessibles pendant le direct. Les légendes en flux HLS exploitable peuvent être intégrées. Si YouTube propose seulement des légendes temporaires dans le lecteur, analyse la rediffusion lorsqu’elle devient disponible. |
| **TikTok LIVE** | Lance le LIVE dans Brave et clique sur **Enregistrer l’onglet LIVE TikTok**. Garde cet onglet ouvert en lecture. Clique sur **Terminer et garder** pour finaliser. | Brave capture le son entendu et l’image visible. Choisis dans le lecteur la langue à entendre. Des légendes affichées pendant la capture feront partie de l’image. Le plein écran aide à masquer le chat et les commandes. |
| **Rediffusion publiée** | Ouvre sa page puis **Ajouter aux téléchargements**. | Les pistes sont celles de la rediffusion au moment de l’analyse. |

Sur TikTok, lorsque seule l’adresse du flux lu dans le fil est détectée, le téléchargement rapide peut enregistrer ce flux. Ouvre la page individuelle pour rechercher d’autres langues ou légendes. Garde le Mac éveillé et prévois de la place pour les fichiers temporaires et le résultat.

## File et dépannage

- Le pourcentage indique la progression du flux en cours. Il peut revenir à zéro au début de la piste suivante. La file indique ensuite l’intégration des pistes et la fin du travail.
- **Réessayer** garde la sélection des pistes de la tâche. La nouvelle tentative utilise la destination, la qualité et le format actuellement choisis. Pour changer les langues, ajoute un nouveau téléchargement depuis le panneau.
- **Annuler** interrompt une tâche. **Afficher dans le Finder** sélectionne le fichier terminé. **Effacer l’historique** retire les lignes de la liste et conserve les fichiers enregistrés.
- Si l’analyse ne propose aucune légende, vérifie les options du lecteur de la publication ou reviens après la mise à disposition de la rediffusion. L’extension n’effectue ni transcription ni traduction sur le Mac.
- Si une piste choisie expire, est vide ou est refusée, actualise l’analyse et réessaie. Le service signale l’échec avant de publier un résultat incomplet.
- Si un site modifie son lecteur, une installation Homebrew de yt-dlp peut être actualisée avec `brew update` puis `brew upgrade yt-dlp`. Le téléchargement concerne les contenus auxquels tu as accès et que tu es autorisé à enregistrer.
