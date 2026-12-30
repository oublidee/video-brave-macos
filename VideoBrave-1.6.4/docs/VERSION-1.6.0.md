# Vidéo Brave 1.6.0 pour macOS

Version complète du 27 décembre 2026 à essayer avant publication. Le ZIP contient l’extension, l’installateur, le service macOS, les guides en français, les sources et les tests. Il peut servir à une première installation ou à une mise à niveau de la 1.5.1.

## Ce qui change

| Fonction | Utilisation |
| --- | --- |
| Première vidéo visible sur X.com | Ouvrir le panneau à la position voulue. Vérifier la vignette et le compte, modifier le nom proposé, puis cliquer sur **Télécharger**. |
| Son | Les transferts vidéo sont contrôlés après conversion. Une vidéo muette peut être conservée après confirmation. Le lecteur en sourdine et la capture entièrement silencieuse ont chacun leur message. |
| Discussion X.com | **Tous les médias du fil…** affiche les photos, vidéos et GIF animés détectés, avec une sélection et un nom par fichier. Les réponses des autres comptes sont incluses par défaut. |
| Destination et doublons | Utiliser le dossier mémorisé ou choisir un autre volume. Un sous-dossier facultatif regroupe un lot. Un nom déjà pris reçoit un suffixe à partir de **(2)**. |
| Compte X.com | La connexion se fait sur le site officiel dans l’onglet actuel. **Reprendre la publication** permet d’y revenir. La capture du lecteur est disponible si le transfert direct échoue. |
| Direct X.com | Enregistrer dans l’onglet actuel, jusqu’à la fin, pendant une durée choisie ou jusqu’à une heure locale. **Terminer et garder** termine plus tôt. |
| Coupure | Le service conserve les fragments reçus, tente de préparer un fichier lisible et affiche sa durée. Les entrées en échec d’un lot peuvent être relancées ensemble. |
| Panneau partagé | Le nom est modifiable avant l’ajout. Le bouton principal s’appelle **Télécharger** et **v1.6.0** figure en bas du panneau. YouTube et TikTok gardent leurs modes vidéo, direct, lecture et pistes. |

## Installation depuis la 1.5.1

1. Termine les enregistrements et télécharge la distribution complète.
2. Décompresse l’archive. Ouvre **VideoBrave-1.6.0 → Installer.command** et attends **Connexion locale 1.6.0 vérifiée**.
3. Dans **brave://extensions**, clique sur **↻** sur la carte **Vidéo Brave**. Confirme les permissions affichées si Brave le demande.
4. Recharge les pages X.com et TikTok avec **⌘ R**, puis rouvre le panneau. Le dossier, la file et l’historique existants proviennent des données locales de ton installation.

## Vérifications réalisées

- **33 tests Python** couvrent notamment l’installation dans un dossier isolé, la reprise des préférences, la file, les photos, la préservation des pistes, les doublons, les fichiers muets et les médias MP4/MKV. FFmpeg crée les médias d’essai, puis FFprobe vérifie les fichiers obtenus.
- **8 tests JavaScript** exercent les scripts de capture de l’extension avec des interfaces Brave simulées. Ils couvrent les gardes du lecteur, les fins de lecture, la transmission de l’arrêt programmé et les fragments reçus avant l’arrêt.
- **2 scénarios dans Brave** exercent le panneau et le parcours d’une discussion X.com de synthèse avec la même interface que celle de l’extension. Ils vérifient la sélection du premier lecteur, l’ordre des pièces jointes, le filtre des réponses, la confirmation du son, le nom modifié et le retour prévu après connexion.
- **Un essai en ligne** a identifié la deuxième vidéo d’une publication X.com publique via yt-dlp, en mode métadonnées. Les essais de transfert et de récupération utilisent des médias de synthèse. Une coupure a été simulée sur un véritable fichier WebM tronqué, puis le service a produit un fichier vidéo avec audio.

## Points à essayer avec ton compte

Pour valider la version dans tes conditions d’utilisation, essaie une publication accessible après connexion et un direct X.com réellement en cours. Ces deux parcours dépendent du lecteur et des contenus que X.com présente au compte connecté. Le nombre de médias affiché correspond à la partie de la discussion que X.com a chargée. **Chercher la suite du fil** poursuit le parcours.

Le téléchargement direct récupère le fichier proposé par X.com. Le mode **Enregistrer la lecture X.com** enregistre en temps réel l’image visible et le son de l’onglet. Les images et les secondes manquantes pendant une coupure ne peuvent pas être reconstituées. Le numéro de version et l’état de chaque tâche permettent d’identifier précisément un essai à signaler.

L’archive de distribution est assemblée à partir des sources du projet. Les téléchargements, les données de connexion, les journaux et l’historique personnel restent sur le Mac.

