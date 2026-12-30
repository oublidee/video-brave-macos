# Préparer Vidéo Brave 1.6.4 pour GitHub

La distribution est prête à être déposée dans **oublidee/video-brave-macos** après validation. La version **v1.6.4** s’installe directement sur macOS.

## Fichiers à publier

| Emplacement | Contenu |
| --- | --- |
| `VideoBrave-1.6.4/` | Dossier décompressé entier, avec l’extension, le service, l’installateur, les guides et les tests. |
| `VideoBrave-macOS-1.6.4.zip` | Archive complète d’installation. Joindre aussi ce fichier à la release **v1.6.4**. |
| `VideoBrave-macOS-1.6.4.zip.sha256` | Empreinte de l’archive, à placer à côté du ZIP dans le dépôt et dans la release. |
| `README.md` à la racine du dépôt | Présenter cette version et pointer vers `./VideoBrave-macOS-1.6.4.zip?raw=true`, `./VideoBrave-1.6.4/docs/INSTALLATION.md` et `./VideoBrave-1.6.4/docs/UTILISATION.md`. |
| Notes de release | Reprendre le texte de `VideoBrave-1.6.4/docs/VERSION-1.6.4.md`. |

Garder les versions historiques dans leurs propres dossiers. Le fichier `connexion.json`, les journaux, les captures et l’historique de l’utilisateur appartiennent à son installation locale. Le script de distribution utilise une liste de fichiers sources et de guides.

## Vérifier et reconstruire

Depuis **VideoBrave-1.6.4**, préparer Python 3.9 ou ultérieur, yt-dlp, FFmpeg avec FFprobe, Node.js 20 ou ultérieur et Brave. L’installateur utilise aussi Deno. Les tests créent des fichiers temporaires. Ils simulent des publications, génèrent de courts médias de test et vérifient le vrai service dans un dossier isolé. Pour l’installation, les commandes de gestion du LaunchAgent sont simulées.

```sh
python3 -B -m unittest discover -s tests -v
node --test tests/test_playback.cjs tests/test_profile_reader.cjs tests/test_x_dom.cjs
python3 -B scripts/emballer.py
unzip -t ../VideoBrave-macOS-1.6.4.zip
```

Pour exécuter les scénarios d’interface dans un Brave déjà ouvert, lance la commande suivante et ouvre l’adresse locale affichée. Les essais couvrent un lot de 211 entrées, la limite de 100, une limite personnalisée et le mode **Sans limite**. Ils vérifient aussi un album X.com présenté par une seule vignette, une page qui arrive après deux relances, les images successives d’un carrousel YouTube et les doublons entre index et rubriques. Les essais du service vérifient notamment qu’un envoi trop grand laisse la file intacte.

```sh
VIDEOBRAVE_TEST_INTERACTIVE=1 node --test tests/test_x_dom.cjs
```

Après publication, télécharge depuis GitHub le ZIP et le fichier d’empreinte dans le même dossier. Dans ce dossier, le contrôle suivant doit afficher **OK**.

```sh
shasum -a 256 -c VideoBrave-macOS-1.6.4.zip.sha256
```

[Notes de version](VERSION-1.6.4.md) · [Installation](INSTALLATION.md) · [Mode d’emploi](UTILISATION.md)
