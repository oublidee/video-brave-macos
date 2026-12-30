# Vidéo Brave 1.6.4 pour macOS

**Version complète du 30 décembre 2026.** Cette version corrige les médias manquants dans les catalogues X.com et YouTube et ajoute un maximum de fichiers par lot. Le ZIP contient l’extension, le service macOS, l’installateur, les sources, les tests et les guides en français.

## Choisir combien de fichiers télécharger

Dans **Tous les médias de la chaîne… → Sélection**, le maximum initial est de **100 fichiers par lot**. Saisis un entier à partir de **1**, ou coche **Sans limite**. Brave mémorise le réglage pour les trois sites et pour les discussions X.com. Quand tu décoches **Sans limite**, tu retrouves le dernier nombre saisi.

Avec un maximum de **3**, tu peux trouver **180** médias, parcourir toutes les pages et choisir trois fichiers où tu veux. **Tout sélectionner** remplit les places disponibles. Une photo d’album compte pour un fichier. Si tu abaisses le maximum après avoir coché plusieurs médias, tes choix restent visibles jusqu’à ce que tu ajustes la sélection. Le service vérifie le total avant d’ajouter le lot à la file.

## X.com

Une tuile de profil peut montrer une seule photo alors que le post en contient plusieurs. Vidéo Brave lit la publication dans un deuxième onglet temporaire, récupère les différentes pièces et les rattache à la bonne position. Les albums signalés passent en premier. Les vignettes ambiguës sont aussi examinées. La galerie peut continuer à défiler pendant la vérification des albums.

Quand le profil tarde à afficher la suite, le lecteur remonte légèrement puis redescend pour déclencher un nouveau chargement. Les lignes déjà reçues sont conservées si X.com recycle les anciennes cartes. Les médias d’un album sont distingués des photos publiées dans les réponses des visiteurs. Les cases **Réponses** et **Republications** du catalogue gardent leur rôle.

## YouTube

Le service macOS parcourt les pages de l’index public des **vidéos**, des **Shorts** et des **directs** avec yt-dlp. En parallèle, Brave lit les rubriques du compte ouvert et les photos des publications. Dans les carrousels pris en charge, il passe à l’image suivante et reconnaît les images déjà vues. Une vidéo repérée par les deux sources apparaît une seule fois. La durée est affichée séparément et un nom déjà modifié dans le catalogue est conservé.

**Pause** suspend la recherche. **Terminer la recherche** permet d’utiliser les résultats reçus. Une publication supprimée, privée ou que le site cesse d’afficher peut rester absente. Un avertissement accompagne une rubrique interrompue.

## Vérifications effectuées

- **X.com.** Sur le profil public de la NASA, la grille présentait une seule vignette pour un album de trois photos. Le lecteur a reconnu l’album et retrouvé ses trois positions sur les extraits de page relevés dans Brave. Le service a ensuite enregistré et vérifié les trois JPEG distincts dans un dossier de test temporaire.
- **YouTube.** L’index public de la rubrique Vidéos de Rudy Koeppel a fourni **420 vidéos distinctes et 420 titres** lors d’un essai interrompu volontairement après plusieurs pages. Ce chiffre correspond aux entrées effectivement lues pendant cet essai.
- **Sélection et installation.** Les tests fournis couvrent notamment les limites finies et **Sans limite**, la conservation des noms saisis, les envois en plusieurs parties, les réponses perdues, les photos, les pistes audio, les sous-titres, les directs, la pause et la reprise. Le test d’installation démarre le service dans un dossier macOS temporaire et simule les commandes de démarrage automatique.

## Installer depuis la 1.6.3

1. Termine les transferts en cours et ferme les anciens catalogues.
2. Décompresse le ZIP, ouvre **VideoBrave-1.6.4** et double-clique sur **Installer.command**. Attends **Connexion locale 1.6.4 vérifiée**.
3. Ouvre `brave://extensions` et clique sur **↻** sur la carte **Vidéo Brave**. Recharge avec **⌘ R** les onglets X.com, YouTube et TikTok déjà ouverts.
4. Vérifie **v1.6.4** en bas du menu. Sur un profil, ouvre **Tous les médias de la chaîne…** pour régler le maximum et essayer la recherche.

L’installateur reprend le dossier de destination, les préférences et la file de la 1.6.3 dans ton compte macOS. Pour une première installation, suis le guide ci-dessous.

[Installation](INSTALLATION.md) · [Mode d’emploi](UTILISATION.md) · [Préparer la publication sur GitHub](PUBLICATION.md)
