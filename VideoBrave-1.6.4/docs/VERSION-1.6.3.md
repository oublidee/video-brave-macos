# Vidéo Brave 1.6.3 pour macOS

**Version complète du 29 décembre 2026.** Cette version corrige la recherche des médias d’un profil X.com et les noms proposés dans le catalogue YouTube.

## Profil X.com affichant zéro média

Les photos peuvent apparaître dans une grille de liens sans publication autour d’elles. Les vidéos et les diffusions peuvent avoir chacune leur propre vue. La 1.6.2 cherchait principalement dans le fil des publications.

La 1.6.3 lit d’abord les éléments accessibles sur le profil ouvert, puis parcourt les rubriques **Photos**, **Vidéos**, **Diffusions** et **Publications**. Un premier passage dans chacune permet de choisir des médias de plusieurs types sans attendre la fin d’une longue galerie. Les cases **Réponses** et **Republications** ajoutent les rubriques correspondantes. Le lot conserve la position de chaque photo d’une même publication. Une miniature de vidéo et le badge de direct de l’avatar sont exclus du catalogue des publications.

Quand le site tarde à répondre, **Afficher l’onglet de lecture** permet de voir la page. Le catalogue distingue une rubrique explicitement vide, une demande de connexion et une recherche incomplète. Les résultats déjà trouvés restent utilisables.

## Titres de vidéos YouTube

Dans la 1.6.2, le lien d’une vignette pouvait fournir sa durée ou le libellé **Tout lire** comme nom de fichier. Quand la chaîne n’a pas de rubrique Directs, YouTube peut afficher son accueil à l’adresse de cette rubrique.

La 1.6.3 associe le titre à l’identifiant de la vidéo et affiche la durée à côté du type de média. L’accueil d’une chaîne est écarté de la liste des rediffusions. Un titre réellement numérique, par exemple **1984**, est conservé. Si la carte n’a pas encore de titre, l’extension demande à YouTube le titre public de la vidéo. Si celui-ci reste indisponible, **Titre à vérifier** signale un nom provisoire modifiable. Dès que tu renommes une ligne, ton choix est conservé pour le téléchargement.

## Installer et essayer

1. Termine les transferts en cours puis décompresse le ZIP. Dans le dossier **VideoBrave-1.6.3**, lance **Installer.command** et attends **Connexion locale 1.6.3 vérifiée**.
2. Si Vidéo Brave est déjà installé, recharge sa carte dans `brave://extensions`. Pour une première installation, active le mode développeur et charge `~/Library/Application Support/VideoBrave/Extension`. La carte doit afficher **1.6.3**.
3. Ferme les anciens catalogues, recharge les pages des sites avec **⌘ R**, puis rouvre **↓ → Tous les médias de la chaîne…** depuis une chaîne ou un profil.
4. Sur X.com, lance **Rechercher les médias**. Dès que tu as les fichiers souhaités, tu peux terminer la recherche, cocher une sélection et la télécharger. Sur YouTube, vérifie le titre et sa durée, puis essaie de renommer une ligne.

L’installation reprend les réglages et l’historique de la 1.6.2 sur le Mac. La distribution comprend l’extension, le service, l’installateur, le code source, les guides français et les tests. Les dépendances externes sont vérifiées par l’installateur.

## Vérifications

Dans Brave, des cartes publiques du profil NASA et de la chaîne de Rudy Koeppel ont été relevées. Le lecteur de la 1.6.3 a été exécuté sur ces extraits de page. Il a retrouvé **6 photos, 3 vidéos et 2 rediffusions** pour X.com. Sur YouTube, **6 titres sur 6** correspondent aux titres affichés et possèdent une durée distincte. L’accueil renvoyé pour la rubrique des directs a été écarté.

Les tests fournis utilisent des exemples de synthèse pour vérifier notamment les filtres, les noms personnalisés, la pagination, les fichiers muets, les lots, la pause et la reprise. Les essais de transfert et de conversion emploient des fichiers temporaires. Le nombre de médias accessibles dans un catalogue dépend du profil et des pages que le site charge dans Brave.

[Installation](INSTALLATION.md) · [Mode d’emploi complet](UTILISATION.md) · [Préparer la publication sur GitHub](PUBLICATION.md)
