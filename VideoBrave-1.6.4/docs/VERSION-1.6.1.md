# Vidéo Brave 1.6.1 pour macOS

Version complète du 28 décembre 2026. Cette version corrige le message « Aucune vidéo visible » sur l’accueil X.com lorsque le fil « Pour vous » affiche déjà un lecteur. Elle comprend l’extension Brave, le service macOS, l’installateur, les guides en français, les sources et les tests.

## Ce qui provoquait le blocage

Sur l’accueil X.com examiné dans Brave, la publication porte son lien sur un conteneur identifié comme article. L’ancien détecteur cherchait ce rôle sur une balise HTML précise et tentait ensuite de retrouver le lien par l’horodatage. Il ne reconnaissait aucune des publications de cet accueil. Un deuxième problème concernait le bouton de lecture superposé à l’image. Ce bouton recevait les clics au-dessus de la vidéo et l’ancien détecteur pouvait en déduire qu’elle était cachée. Le panneau restait alors sans nom de fichier et le bouton de téléchargement restait grisé.

## Ce qui change dans le panneau

- **Première vidéo visible.** Depuis « Pour vous », le panneau repère le lecteur, ses commandes et le lien de la publication. Il affiche la vignette disponible et propose un nom modifiable. La sélection reste fixée pendant la saisie.
- **Chargement progressif.** Si le panneau s’ouvre avant la vidéo, il réessaie pendant quelques secondes. **Actualiser la détection** permet une nouvelle recherche quand X.com finit de charger plus tard. Un message distinct indique qu’un lecteur est visible et que son lien manque encore.
- **Discussion.** **Tous les médias du fil…** ouvre la discussion rattachée au lecteur sélectionné. Quand une publication partage un média lié à un autre post, le téléchargement vise le média lié et le bouton de discussion garde la publication affichée.
- **Compte X.com.** Le panneau reconnaît les commandes du compte sur l’interface actuelle. **Reprendre la publication** s’affiche après connexion lorsqu’une publication mémorisée reste à retrouver.

Le dossier mémorisé et les formats MP4 et MKV sont disponibles dans le même panneau. Le bouton principal s’appelle **Télécharger**. Le service vérifie la présence d’une piste audio dans le résultat et demande confirmation pour conserver une vidéo muette.

## Installer sur une 1.6.0 existante

1. Termine les transferts en cours puis décompresse l’archive. Dans **VideoBrave-1.6.1**, double-clique sur **Installer.command** et attends **Connexion locale 1.6.1 vérifiée**.
2. Dans **brave://extensions**, clique sur **↻** sur la carte **Vidéo Brave**. La carte et le bas du panneau doivent afficher **1.6.1**.
3. Dans l’onglet X.com, appuie sur **⌘ R**. Place une vidéo à l’écran et ouvre **↓**. Vérifie le nom, puis clique sur **Télécharger**. L’installateur réutilise les réglages et l’historique du service local.

Pour une première installation, suis le [guide d’installation](INSTALLATION.md).

## Vérifications

| Vérification | Résultat |
| --- | --- |
| Accueil X.com connecté dans Brave | Les nouveaux repères ont identifié la première vidéo visible, sa vignette, le lien du post et la session ouverte. |
| Reproduction du défaut | Sur un fil de test reproduisant cette disposition, la 1.6.0 signale une vidéo introuvable. La 1.6.1 sélectionne la bonne vidéo sous le bouton de lecture. |
| 5 scénarios d’interface dans Brave | Détection depuis l’accueil et une publication, connexion, choix d’un lot, maintien de la sélection après modification du nom, chargement tardif et actualisation manuelle. Les essais utilisent des publications fictives. |
| 33 tests Python et 8 tests JavaScript de capture | Installation isolée, réglages, file de téléchargement, MP4 et MKV avec son, confirmation des fichiers muets et gestion des enregistrements interrompus. Les essais de transfert utilisent des fichiers de synthèse. |

Les scripts et guides de cette distribution sont prêts à être déposés sur GitHub après validation sur ton Mac. Le ZIP contient les fichiers du projet. Les téléchargements, les identifiants de session et l’historique personnel sont propres à chaque installation.

[Mode d’emploi complet](UTILISATION.md) · [Vérifier et préparer la publication](PUBLICATION.md)
