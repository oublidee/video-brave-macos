# Vidéo Brave 1.5.1 pour macOS

Version complète du 23 décembre 2026. Le correctif concerne les vidéos YouTube qui demandent de confirmer l’âge du spectateur. Le téléchargement direct et l’analyse des langues s’exécutent sur le Mac, dans une session distincte du compte connecté dans Brave.

## Enregistrer la lecture autorisée dans Brave

Lance la vidéo sur YouTube et effectue la confirmation si le lecteur la demande. Une fois la lecture en cours, ouvre **↓ → Enregistrer depuis le lecteur YouTube → Enregistrer la lecture**. Choisis la langue et les légendes dans le lecteur. Le fichier MP4 ou MKV contient ce que tu as vu et entendu à partir du clic. Le mode enregistre en temps réel. Il s’arrête à la fin de la lecture, lorsque tu quittes la page ou sur **Terminer et garder**. Le sélecteur de pistes séparées reste disponible pour les téléchargements directs.

## Changements

- Le service distingue une confirmation d’âge d’un refus réseau ou d’une vidéo privée. Le panneau propose l’option de lecture quand l’analyse ou le téléchargement rencontre cette erreur. Les anciens messages d’âge reconnaissables dans l’historique sont reformulés.
- Seul un clic lance l’enregistrement. L’extension vérifie que l’onglet actif correspond à la vidéo choisie et qu’une image est en lecture. La session Google reste gérée par Brave.
- Le mode utilise les autorisations de capture d’onglet déjà présentes en 1.5. La destination, le format, la qualité, les tâches et la sélection de pistes enregistrés dans la version précédente sont repris.
- Un seul onglet peut être enregistré à la fois. Les modes YouTube et TikTok partagent les commandes **Terminer et garder** et **Annuler**.

## Vérifications

Le message d’âge a été reproduit avec un extracteur de test sur les chemins du téléchargement, de l’analyse et du direct. Le vrai service macOS a reçu des fragments audio et vidéo de synthèse par son interface locale et produit un MP4 et un MKV relus avec FFprobe. Les tests JavaScript exercent les scripts de l’enregistreur avec les API de Brave simulées, y compris le lecteur bloqué, le changement de vidéo, la fin de lecture et les Shorts en boucle. Ces essais utilisent un environnement isolé et un média de test.

[Première installation et mise à niveau](INSTALLATION.md) · [Mode d’emploi complet](UTILISATION.md)
