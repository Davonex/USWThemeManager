# USWThemeManager

_English version: [README.md](README.md)_

Prévisualisation et édition des thèmes **UltraStar Deluxe** (USDX) dans le navigateur, sans
lancer le jeu. Chaque écran est dessiné élément par élément comme le fait le jeu, en 1024×768
(l'écran virtuel 800×600 du jeu × 1,28).

Node.js + Express 5 côté serveur, Bootstrap 5 et modules ES natifs dans le navigateur (aucun
framework, aucune étape de build). Fonctionne sur ce PC uniquement.

## Fonctionnalités

- **8 écrans** : Chargement, Menu principal, Options, Choix des chansons (Roulette), Chant,
  Score, et deux fenêtres (popups) — Recherche et Quitter (« Quitter le jeu ? ») — avec une case
  pour afficher l'écran dessous.
- **Rendu fidèle** : même ordre de dessin que le jeu, images teintées (`Plain`, `Transparent`,
  `Colorized`), boutons « fondus », reflets, textes traduits depuis les `languages/*.ini` du jeu,
  et **vraies polices du jeu** (`fonts.ini`, fichiers TTF/OTF et leurs métriques).
- **Choix** : thème, skin, **teinte** (les 9 couleurs du jeu) et langue des textes du jeu.
- **Vérificateur de thème** : une image introuvable, une section héritée absente ou une couleur
  inconnue donne un **avertissement** (barre d'état) ; un thème abîmé ne fait jamais planter
  l'outil.
- **Édition**, toujours active : on clique un texte, un bouton ou une image fixe dans l'aperçu
  (ou on le choisit dans la liste **Élément**) et on le règle dans le panneau de droite, en trois
  onglets comme draw.io :
  - **Style** : image, affichage, couleurs, effet de sélection, fond de l'écran ou de la fenêtre ;
  - **Texte** : police, style, taille, couleur, alignement, afficher ou masquer le texte d'un
    bouton ;
  - **Organiser** : position, taille, taille agrandie, conserver les proportions.

  L'élément sélectionné se déplace aussi à la souris. Une modification ne touche que l'élément
  choisi : les sections qui héritaient de la valeur (`Inherits`) gardent la leur.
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
- **Aperçu zoomable** (25 à 400 %, Ctrl + molette, Ctrl + 0) et **grille magnétique** en
  coordonnées du thème (Alt pendant le glisser = sans grille).
- Interface en **anglais et français** (langue du navigateur par défaut, modifiable dans
  _Paramètres_).

Pas encore : animations et vidéos, affichages Échiquier et Liste des chansons, plusieurs
joueurs.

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

| Variable        | Description                                                                                                                               |
| --------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| `PORT`          | Port HTTP (`3001` par défaut)                                                                                                             |
| `HOST`          | Adresse locale obligatoire : `127.0.0.1` (par défaut), `localhost` ou `::1` — sinon le serveur refuse de démarrer                         |
| `USDX_DIR`      | Racine d'UltraStar Deluxe, qui contient `themes\`, `fonts\` et `languages\` (lecture seule)                                               |
| `THEMES_DIR`    | Optionnel : dossier de travail des thèmes, consulté **avant** `USDX_DIR\themes` ; seul dossier où les thèmes sont enregistrés             |
| `BACKUP_DIR`    | Sauvegardes datées faites avant chaque enregistrement (par défaut : `backups\` dans le projet)                                            |
| `FONTS_DIR`     | Optionnel : dossier des polices (`fonts.ini` + fichiers). Par défaut, comme le jeu : `%APPDATA%\ultrastardx\fonts`, puis `USDX_DIR\fonts` |
| `ALLOWED_HOSTS` | Noms d'hôte supplémentaires acceptés dans l'en-tête `Host`, séparés par des virgules                                                      |

Les chemins peuvent contenir des espaces et des parenthèses, sans guillemets, par exemple
`USDX_DIR=C:\Program Files (x86)\UltraStar Deluxe`.

Un thème présent aux deux endroits : celui de `THEMES_DIR` gagne (copie de travail). Les chemins
des skins comme `../Modern/…` sont cherchés dans `THEMES_DIR` puis dans `USDX_DIR\themes` : un
thème de travail peut donc utiliser les images d'un thème du jeu. L'import de polices n'est
possible que si `FONTS_DIR` est en dehors du dossier du jeu.

## Utilisation de l'interface

- **Menus** : _Fichier_ (Nouveau…, Ouvrir un thème…, Enregistrer, Enregistrer sous…, Relire
  les thèmes, Importer une police…), _Thème_ (couleurs de la teinte et du thème, polices du jeu,
  police de tout le thème — panneau latéral, l'aperçu suit les réglages), _Paramètres_ (langue
  de l'interface, Grille…, À propos).
- Barre fine sous les menus : **teinte** et **langue des textes du jeu** (changées sans perdre
  les modifications en attente).
- **À gauche** : les écrans, en deux onglets Écrans / Popups.
- **Au centre** : l'aperçu. Un clic sur un élément le sélectionne, un clic dans le vide de
  l'aperçu sélectionne l'**Écran**, un clic autour ou Échap vide la sélection.
- **Barre d'état** : liste Élément, écran affiché, position de la souris (coordonnées 800×600),
  nombre d'avertissements (clic pour la liste), zoom.
- Changer d'écran, de thème ou de skin avec des modifications en attente demande : Enregistrer
  / Abandonner les modifications / Annuler. Le navigateur prévient aussi à la fermeture de
  l'onglet.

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
