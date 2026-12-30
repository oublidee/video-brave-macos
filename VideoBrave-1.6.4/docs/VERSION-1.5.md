# Vidéo Brave 1.5.0 — notes de version

**Distribution complète pour macOS, 22 décembre 2026.** L’archive réunit l’extension Brave, ses icônes, le service du compte macOS, l’installateur, les guides en français, les tests et le script d’emballage. L’installation peut se faire directement sur un nouveau Mac.

## Ce qui change

- **Audio multilingue.** Le panneau analyse la publication, regroupe les différentes qualités d’une même piste et permet de garder plusieurs langues. Tu peux choisir l’audio à lire en premier. Les indications de version originale, d’audiodescription et de commentaire sont reprises lorsqu’elles sont fournies par le site.
- **Sous-titres activables.** Tu peux intégrer plusieurs légendes de la publication ou automatiques, y compris deux variantes d’une même langue. La recherche et le filtre d’origine aident à choisir parmi les traductions. Le sous-titre préféré est marqué dans le fichier. Le lecteur garde la main sur l’affichage.
- **MP4 et MKV.** Les sous-titres deviennent des pistes de texte minuté MP4 ou SubRip dans un MKV. Le MP4 utilise H.264 ou HEVC et l’AAC. Les pistes compatibles sont copiées lorsque la résolution le permet. Une vidéo plus haute que le plafond de qualité peut être réduite lors de l’assemblage.
- **File de téléchargement.** Chaque tâche conserve ses propres langues, y compris lors d’une nouvelle tentative. Si la vidéo active change après la sélection ou si une piste disparaît, l’extension le signale. L’actualisation du catalogue conserve les choix encore disponibles.
- **Contrôle final.** Pour une sélection personnalisée, FFprobe vérifie le conteneur, l’image, le nombre de pistes, leurs langues, leurs noms, la piste audio et le sous-titre par défaut ainsi que le codec du texte avant de rendre le fichier disponible dans le Finder.
- **Directs.** Pour YouTube, les langues et les éventuelles légendes HLS dépendent des flux disponibles pendant le direct. Pour TikTok LIVE, Brave enregistre l’image et le son de l’onglet. Un texte déjà visible à l’écran fait partie de l’image.

## Vérifications effectuées

| Essai | Résultat observé |
| --- | --- |
| YouTube, Short public | MKV final relu avec FFprobe. Une vidéo AV1, deux pistes Opus étiquetées français et anglais et une piste de sous-titres anglais SubRip. |
| TikTok, publication publique de 21 secondes | MP4 final relu avec FFprobe. Une vidéo H.264, un son AAC et une piste de sous-titres anglais au format texte MP4. |
| MP4 et MKV sur médias de synthèse | Deux signaux audio distincts et deux textes minutés ont été réextraits du fichier final. Fréquences, langues, contenu, minutages et indicateurs par défaut contrôlés. |
| Panneau de l’extension | Parcours HTML et JavaScript automatisé dans un DOM simulé, relié au véritable service local. Détection de la vidéo, filtres, pagination, choix par défaut, actualisation, ajout à la file et changement de vidéo vérifiés. |
| Installation et directs | Première installation et reprise testées dans un dossier isolé, avec le vrai service et un substitut à launchd. Direct à deux audios, légende HLS et réception de fragments de capture d’onglet testés sur des flux d’essai. |

La suite livrée comporte 16 tests automatisés. Les essais de directs ont utilisé des flux contrôlés. Lors des essais YouTube, une traduction automatique annoncée a été refusée temporairement par le site (HTTP 429). Une piste accessible a permis de terminer le téléchargement multilingue. Un refus est signalé pour la légende concernée.

## Installer depuis la 1.4

Termine les enregistrements, décompresse le ZIP et lance **Installer.command**. Après **Connexion locale 1.5 vérifiée**, clique sur **↻** sur la carte de l’extension dans `brave://extensions` et recharge les onglets TikTok ouverts. La destination, les réglages et l’historique de la 1.4 sont repris.

Les instructions de première installation se trouvent dans **LISEZ-MOI.md**. Le dossier **docs** contient aussi les guides d’installation, d’utilisation et de publication.
