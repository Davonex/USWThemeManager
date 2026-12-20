# USWThemeManager

_English version: [README.md](README.md)_

Prévisualisation et édition des thèmes **UltraStar Deluxe** (USDX) dans le navigateur, sans
lancer le jeu. Chaque écran est dessiné élément par élément comme le fait le jeu, en 1024×768
(l'écran virtuel 800×600 du jeu × 1,28).

Node.js + Express 5 côté serveur, Bootstrap 5 et modules ES natifs dans le navigateur (aucun
framework, aucune étape de build). Fonctionne sur ce PC uniquement.

![L'éditeur : écrans à gauche, aperçu au centre, réglages du texte sélectionné à droite](img/interface.png)

_L'écran Chargement d'un thème, son texte « Chargement… » sélectionné._

## Fonctionnalités

- **Écrans**, en quatre onglets à gauche :
  - _Écrans_ : Chargement, Menu principal, Noms des joueurs, Options, À propos, Statistiques
    (accueil et détail, avec le type de liste affiché), Choix des chansons (Roulette), Chant,
    Score ;
  - _Popups_ : Recherche (J), question Quitter, Erreur, Pause, Aide (F1) et le **menu de la
    chanson** (M) dans tous ses modes (principal, chanson, medley, playlists, fête, jukebox,
    ajouter à une playlist…), avec une case pour afficher l'écran dessous ;
  - _Fête_ : Options de la fête, Joueurs / équipes, Manches, et les écrans du Tournoi (joueurs,
    options, manches, vainqueur) ;
  - _Jukebox_ : choix de la playlist, et lecture avec la liste des chansons ouverte.
- **Choix d'aperçu** (jamais écrits) : note et nombre de joueurs (1, 2, 3, 4 ou 6) de l'écran
  Score, nombre de joueurs de l'écran Noms des joueurs, bouton sélectionné du menu principal
  (un bouton d'un groupe ouvre ce groupe), type de liste de l'écran Statistiques (meilleurs
  scores, chanteurs, chansons, groupes).
- **Rendu fidèle** : même ordre de dessin que le jeu, images teintées (`Plain`, `Transparent`,
  `Colorized`), boutons « fondus », reflets, listes de choix, textes traduits depuis les
  `languages/*.ini` du jeu (sur plusieurs lignes quand ils contiennent `\n`, comme dans le jeu),
  et **vraies polices du jeu** (`fonts.ini`, fichiers TTF/OTF et leurs
  métriques).
- **Choix** : thème, skin, **teinte** (les 9 couleurs du jeu) et langue des textes du jeu.
- **Vérificateur de thème** : une image introuvable, une section héritée absente ou une couleur
  inconnue donne un **avertissement** (barre d'état) ; un thème abîmé ne fait jamais planter
  l'outil.
- **Images du thème…** (menu Thème) : toutes les images du thème et de son thème de base en
  vignettes, avec l'endroit où elles servent, les images **inutilisées** et les **doublons**
  (même contenu sous un autre nom), et les images manquantes skin par skin (_à corriger_ :
  utilisée par un écran ; _sans effet_ : rien ne l'utilise). Importer un fond déjà présent dans
  le thème le réutilise au lieu d'en faire une copie. **Supprimer** retire une image inutilisée
  (ou toutes d'un coup) d'un thème du dossier de travail : une copie part d'abord dans le
  dossier de sauvegarde, et les lignes du skin qui la nommaient sont retirées. **Renommer…**
  change le nom d'une image et met à jour les skins qui l'utilisent ; **Garder celle-ci** fait
  pointer les copies d'un doublon vers l'image choisie, puis les supprime (aussi depuis le
  groupe Modern : les skins utilisent alors `../Modern/…`). Les images prises dans un autre
  thème que Modern sont listées, avec **Copier dans ce thème**.
- **Édition**, toujours active : on clique un texte, un bouton, une image fixe ou une liste de
  choix dans l'aperçu (ou on le choisit dans la liste **Élément**) et on le règle dans le
  panneau de droite, en trois onglets comme draw.io :
  - **Style** : image, affichage, couleurs, effet de sélection, reflet (pour un bouton : écart
    sélectionné et non sélectionné), opacité, fond de l'écran ou de la fenêtre. **Choisir…**
    ouvre la fenêtre **Images du thème** : vignettes des images du thème et de son thème de
    base (celles de l'écran affiché d'abord), clic sur une image puis OK ;
  - **Texte** : police, style, taille, couleur, alignement, afficher ou masquer le texte d'un
    bouton ;
  - **Organiser** : visible ou masqué, position, taille, taille agrandie, conserver les
    proportions, groupe de boutons (menu principal).

  <img src="img/onglet-style.png" alt="Onglet Style d'un bouton : image, affichage, couleurs, effet de sélection" width="300"> <img src="img/onglet-organiser.png" alt="Onglet Organiser d'un bouton : case Visible, position et taille" width="480">

  L'élément sélectionné se déplace à la souris ou avec les flèches du clavier (Maj = un pas de
  la grille). Une modification ne touche que l'élément choisi : les sections qui héritaient de
  la valeur (`Inherits`) gardent la leur.
- **Importer une image** (PNG ou JPEG pour les fonds, PNG pour les éléments) dans le dossier du
  skin, nommée d'après l'écran et l'élément (`[options]ButtonGameImg.png`) ; une image de même
  nom est remplacée après une sauvegarde.
- **Icônes** (_Thème → Icônes_) : les icônes partagées du skin (ex. `PartyIcon`, affichée sur 14
  écrans de Modern). Un seul choix dans le skin change l'icône sur tous les écrans ; les
  éléments qui ont leur propre image sont signalés, avec **Revenir à l'icône commune**.
- **Couleurs** (_Thème → Couleurs_) : couleurs du thème et palette de la teinte, bibliothèque
  de **jeux de couleurs**, « Partir de… » un autre jeu ou thème (différences par nom), brouillon
  à appliquer ou annuler.
- **Ce qui est affiché est ce qui sera enregistré** : le serveur applique les modifications au
  texte du fichier de thème et le relit pour dessiner l'aperçu.
- **Enregistrer** (Ctrl+S) et **Enregistrer sous…** — uniquement dans le dossier de travail
  (`THEMES_DIR`) : sauvegarde datée, écriture atomique, refus si le fichier a changé ailleurs ;
  encodage, fins de ligne, commentaires et ordre conservés. Une section héritée du thème de base
  est recopiée dans le thème avant d'être modifiée : les thèmes du jeu (ex. Modern) ne sont
  jamais touchés.
- **Nouveau…** : copie complète d'un thème avec ses skins. **Importer une police…** dans le
  dossier des polices du jeu. **Police de tout le thème** : change la police de tous les textes
  (ou de ceux d'une police) dans le moins de sections possible.
- **Tester dans le jeu…** : copie le thème enregistré dans le dossier des thèmes lu par le jeu
  installé (`%APPDATA%\ultrastardx\themes` par défaut), avec les images `../Modern/…` dont il a
  besoin ; une copie déjà présente est sauvegardée avant d'être remplacée.
- **Aperçu zoomable** (25 à 400 %, Ctrl + molette, Ctrl + 0) et **grille magnétique** en
  coordonnées du thème (Alt pendant le glisser = sans grille).
- Interface en **anglais et français** (langue du navigateur par défaut, modifiable dans
  _Paramètres_), avec quatre **tailles de texte**.

Pas encore : animations et vidéos, affichages Échiquier et Liste des chansons, duos et
plusieurs chanteurs sur l'écran Chant, le menu des chansons et les options du jukebox, et les
autres écrans du jeu (meilleurs scores, éditeur, sous-écrans d'options).

## Prérequis

- Windows avec **Node.js 22.9 ou plus récent**
- **UltraStar Deluxe** (jeu installé, ou dossier `game` d'un clone git d'USDX) : ses dossiers
  `themes`, `fonts` et `languages` sont lus, jamais modifiés

## Démarrage rapide

```powershell
npm install
copy .env.example .env      # puis renseigner USDX_DIR et THEMES_DIR
npm run dev                 # redémarre automatiquement à chaque modification
```

Ouvrir <http://127.0.0.1:3001> (port 3001, pour tourner à côté d'UltraStarWebManager).

## Configuration (`.env`)

| Variable          | Description                                                                                                                               |
| ----------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| `PORT`            | Port HTTP (`3001` par défaut)                                                                                                             |
| `HOST`            | Adresse locale obligatoire : `127.0.0.1` (par défaut), `localhost` ou `::1` — sinon le serveur refuse de démarrer                         |
| `USDX_DIR`        | Racine d'UltraStar Deluxe, qui contient `themes\`, `fonts\` et `languages\` (lecture seule)                                               |
| `THEMES_DIR`      | Optionnel : dossier de travail des thèmes, consulté **avant** `USDX_DIR\themes` ; seul dossier où les thèmes sont enregistrés             |
| `BACKUP_DIR`      | Sauvegardes datées faites avant chaque enregistrement (par défaut : `backups\` dans le projet)                                            |
| `FONTS_DIR`       | Optionnel : dossier des polices (`fonts.ini` + fichiers). Par défaut, comme le jeu : `%APPDATA%\ultrastardx\fonts`, puis `USDX_DIR\fonts` |
| `COLOR_SETS_DIR`  | Optionnel : bibliothèque des jeux de couleurs (un fichier `.ini` par jeu). Par défaut : `color-sets\` dans le projet                      |
| `GAME_THEMES_DIR` | Optionnel : dossier des thèmes lu par le jeu installé, pour _Tester dans le jeu_. Par défaut : `%APPDATA%\ultrastardx\themes`             |
| `ALLOWED_HOSTS`   | Noms d'hôte supplémentaires acceptés dans l'en-tête `Host`, séparés par des virgules                                                      |

Les chemins peuvent contenir des espaces et des parenthèses, sans guillemets, par exemple
`USDX_DIR=C:\Program Files (x86)\UltraStar Deluxe`.

Un thème présent aux deux endroits : celui de `THEMES_DIR` gagne (copie de travail). Les chemins
des skins comme `../Modern/…` sont cherchés dans `THEMES_DIR` puis dans `USDX_DIR\themes` : un
thème de travail peut donc utiliser les images d'un thème du jeu. L'import de polices n'est
possible que si `FONTS_DIR` est en dehors du dossier du jeu.

## Utilisation de l'interface

- **Menus** : _Fichier_ (Nouveau…, Ouvrir un thème…, Enregistrer, Enregistrer sous…, Tester
  dans le jeu…, Relire les thèmes, Importer une police…), _Thème_ (Couleurs, Icônes, Polices du
  jeu, Police de tout le thème — panneau latéral, l'aperçu suit les réglages ; Images du
  thème…), _Paramètres_ (langue de l'interface, Taille du texte, Grille…, À propos).

  ![Menu Thème : Couleurs, Icônes, Polices du jeu, Police de tout le thème, Images du thème](img/menu-theme.png)

- Barre fine sous les menus : **teinte** et **langue des textes du jeu** (changées sans perdre
  les modifications en attente).
- **À gauche** : les écrans, en quatre onglets Écrans / Popups / Fête / Jukebox, et les choix
  d'aperçu de l'écran affiché (note, joueurs, bouton sélectionné du menu principal, liste des
  statistiques).
- **Au centre** : l'aperçu. Un clic sur un élément le sélectionne, un clic dans le vide de
  l'aperçu sélectionne l'**Écran**, un clic autour ou Échap vide la sélection.
- **Barre d'état** : liste Élément, _Montrer les éléments masqués_, écran affiché, position de
  la souris (coordonnées 800×600), nombre d'avertissements (clic pour la liste), zoom.
- **Masquer / afficher** un élément : case _Visible_ de l'onglet Organiser, ou touche Suppr.
  Rien n'est supprimé : `Visible = 0` pour un bouton, `Enabled = 0` pour une image ou un texte ;
  recocher _Visible_ le réaffiche.
- Changer de thème ou de skin avec des modifications en attente demande : Enregistrer /
  Abandonner les modifications / Annuler ; changer d'écran ne le demande que si le fichier du
  thème lui-même a des modifications en attente (les choix du skin, comme les icônes et les
  fonds, sont gardés). Le navigateur prévient aussi à la fermeture de l'onglet.

## Développement

| Commande           | Rôle                                  |
| ------------------ | ------------------------------------- |
| `npm run dev`      | Serveur avec rechargement automatique |
| `npm start`        | Serveur                               |
| `npm test`         | Tests (`node:test`)                   |
| `npm run lint`     | Biome : lint + format (vérification)  |
| `npm run lint:fix` | Biome : corrections automatiques      |

Documentation : [PLAN.md](PLAN.md) (plan et avancement), [CARTOGRAPHIE.md](CARTOGRAPHIE.md)
(carte du code), [Guide-themes-USDX.md](Guide-themes-USDX.md) (fonctionnement des thèmes USDX),
[CLAUDE.md](CLAUDE.md) (règles).

Le serveur transforme un écran en **scène JSON** (positions, tailles, images, couleurs RVB,
textes traduits déjà résolus) ; le navigateur ne fait que la dessiner dans un `<canvas>`. Toute
la logique USDX est dans des fonctions pures et testées (`src/parsers/`). Référence : le code
source d'USDX (<https://github.com/UltraStar-Deluxe/USDX>).

## Limites connues

- Rendu des polices proche de celui du jeu mais pas identique (FreeType dans le jeu, le
  navigateur ici).
- Les éléments dessinés uniquement par le code du jeu (curseur, animations, vidéo) ne sont pas
  affichés.
- La version du jeu n'est pas connue de l'outil : `US_VERSION` affiche « UltraStar Deluxe -
  www.usdx.eu » sans numéro.

## Licence

MIT. Les polices Noto Sans fournies sont sous licence SIL Open Font License
([public/fonts/LICENSE_OFL.txt](public/fonts/LICENSE_OFL.txt)).
