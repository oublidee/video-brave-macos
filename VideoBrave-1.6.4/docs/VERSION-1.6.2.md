# Vidéo Brave 1.6.2 pour macOS

**Version complète du 29 décembre 2026.** La 1.6.2 ajoute la sélection des médias d’une chaîne YouTube, d’un profil TikTok ou d’un profil X.com, et des commandes pour piloter les transferts.

### Sélectionner une chaîne

Depuis le profil ouvert dans Brave, clique sur **↓ → Tous les médias de la chaîne… → Rechercher les médias**. Le catalogue affiche le site, le compte, le nombre de médias trouvés et la destination. Il parcourt les rubriques dans un onglet temporaire en sourdine.

- **YouTube** propose les vidéos, les Shorts, les directs, les rediffusions et les images de publications accessibles. Les diffusions programmées sont indiquées.
- **TikTok** propose les vidéos du profil et les photos d’albums, une par une. Quand un lien LIVE apparaît sur le profil, tu peux l’inclure puis démarrer l’enregistrement dans son lecteur.
- **X.com** propose les médias des publications du compte. Deux cases indépendantes permettent d’ajouter les réponses du profil et ses republications. Le bouton de discussion conserve son propre filtre pour les réponses des autres comptes.

**Tout sélectionner** s’applique à l’ensemble du catalogue. Les fichiers restent cochés lorsque tu changes de page. Tu peux modifier les noms, arrêter la recherche dès que le résultat te convient, puis envoyer la sélection en un lot. Le compteur exclut les éléments indisponibles. L’extension demande ton accord pour les vidéos X.com signalées sans son. Si plusieurs fichiers portent le même nom, elle utilise par exemple **Nom (2).mp4**.

### Piloter les transferts

- **Pause / Reprendre la file** suspend et reprend le transfert à la demande. L’état de pause est mémorisé. Pour une capture de lecture à la demande dans YouTube ou X.com, le lecteur est également suspendu.
- **Passer** place le fichier dans **À reprendre**. Clique sur **Reprendre** quand tu veux lui donner un nouveau tour. Un transfert interrompu repart du début.
- **Stopper le lot** arrête le groupe choisi et conserve les fichiers terminés. Les autres lots peuvent continuer. **Reprendre les échecs du lot** permet une nouvelle tentative sur les entrées en échec.
- Les directs en cours continuent pendant une pause de la file. **Terminer et garder** finalise la partie reçue.

### Installer la version complète

Décompresse **VideoBrave-macOS-1.6.2.zip** et lance **Installer.command**. Attends **Connexion locale 1.6.2 vérifiée**. Si tu as déjà la 1.6.1, recharge la carte **Vidéo Brave** dans `brave://extensions` puis appuie sur **⌘ R** dans les onglets YouTube, TikTok et X.com. Tes réglages et ton historique local sont repris. Pour une première installation, charge `~/Library/Application Support/VideoBrave/Extension` depuis **Charger l’extension non empaquetée**.

### Distribution et vérification

Le ZIP contient les sources de l’extension et du service local, l’installateur macOS, les guides français, les tests et le script de reconstruction. Les réglages du compte, les identifiants de connexion et l’historique personnel sont créés sur le Mac pendant l’utilisation. Les tests emploient des publications et des fichiers de synthèse.

Les scénarios de la 1.6.2 couvrent notamment une sélection sur trois pages, deux envois successifs du même lot après une réponse perdue, les filtres X.com, les photos TikTok et les diffusions YouTube. Les vérifications de la file portent sur la suspension effective d’un transfert, les fichiers passés, l’isolation des lots, les noms déjà utilisés et la conservation des captures. Les pages que les sites décident de charger pour un compte déterminent le contenu du catalogue.

Le guide de publication du ZIP indique la disposition des sources, l’archive à joindre à la release **v1.6.2** et les commandes de vérification. Il se trouve dans `docs/PUBLICATION.md` dans le dossier décompressé.
