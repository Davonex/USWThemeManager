# USWThemeManager — plan de développement

Outil web local pour **prévisualiser un thème UltraStar Deluxe (USDX)** sous forme d'image
fixe, sans lancer le jeu. Même socle technique et mêmes normes que UltraStarWebManager.

## 1. Objectif de la version 1

- Afficher **3 écrans** dans 3 onglets : **Chargement**, **Menu principal**, **Options**.
- Rendu en **1024×768**. USDX dessine sur un écran virtuel de **800×600** (`RenderW/RenderH`
  dans `UGraphic.pas`) : même format 4:3, donc un simple facteur d'échelle **× 1,28**.
- Choix dans l'interface : **thème**, **skin**, **teinte** (les 9 teintes du jeu), **langue
  du jeu** (fichiers `languages/*.ini` d'USDX).
- **Lecture seule** : l'outil ne modifie jamais un fichier de thème (l'édition viendra plus tard).

Hors périmètre v1 : animations, vidéos de fond, autres écrans, édition des fichiers.

## 2. Socle technique (identique à UltraStarWebManager)

- Node ≥ 22.9, ESM, `// @ts-check` + JSDoc, Express 5, Bootstrap 5, Biome, `node:test`.
- Pas de build, pas de framework frontend, CSP stricte, i18n `en` (référence) + `fr`.
- Reprendre le `CLAUDE.md`, `.claude/coding-standards.md`, `biome.json`, `.editorconfig`
  d'UltraStarWebManager, en retirant ce qui concerne les chansons et les playlists.
- Pas d'authentification en v1 : le serveur refuse de démarrer si `HOST` n'est pas une adresse
  locale (à revoir s'il doit être ouvert au réseau).

## 3. Fichier `.env`

```ini
PORT=3001
HOST=127.0.0.1

# Racine USDX qui contient themes\, fonts\ et languages\ :
#   - jeu installé : C:\Program Files (x86)\UltraStar Deluxe
#   - dev USDX     : <clone git>\game
USDX_DIR=C:\Program Files (x86)\UltraStar Deluxe

# Dossier de travail des thèmes, prioritaire sur USDX_DIR\themes (optionnel).
# Vide = USDX_DIR\themes.
THEMES_DIR=C:\Users\Didie\Ultrastar\themes
```

**Recherche des thèmes** : d'abord `THEMES_DIR`, puis `USDX_DIR\themes`. Ça permet de
prévisualiser `NouvelAn` (dossier de travail) alors que son `BaseTheme = Modern` et ses
images `../Modern/…` se trouvent dans le jeu.
Un thème présent aux deux endroits : celui de `THEMES_DIR` gagne (comme une copie de travail).
Les chemins `../Modern/` des skins sont résolus **dans les deux dossiers**, dans cet ordre.

## 4. Architecture

```
src/server.js                  démarrage
src/app.js                     construction Express
src/config/index.js            lecture/validation du .env (seul accès à process.env)
src/routes/api.js
src/controllers/               themesController, previewController, assetsController
src/services/
  themeLibrary.js              recherche des thèmes et skins sur disque, cache
  assetService.js              envoi sécurisé des images et polices
src/parsers/                   FONCTIONS PURES, testées
  iniFile.js                   lecture INI façon Delphi TMemIniFile (clés insensibles à la casse,
                               commentaires ; et #, sections dans l'ordre)
  themeHeader.js               [Theme] : Name, BaseTheme, US_Version (doit valoir USD 110), DefaultSkin
  skinFile.js                  [Skin] + [Textures]
  sectionResolver.js           section + chaîne Inherits, thème puis BaseTheme (copie de
                               TTheme.GetSectionList, MAX_INHERITANCE)
  colorTable.js                [Colors] du thème ou du BaseTheme + ColorDark/Light/Lightest
                               (9 teintes de GetSystemColor, racine carrée par composante)
  languageFile.js              languages/*.ini → clés SING_… vers textes
  fontsFile.js                 fonts/fonts.ini → fichiers de police
  elements.js                  lecture d'un Static / Text / Button / SelectSlide en objet JS
  screens/loading.js           écran → « scène » (liste d'éléments à dessiner)
  screens/main.js
  screens/options.js
public/
  index.html                   onglets Bootstrap + barre de sélection
  js/api.js                    tous les fetch
  js/sceneRenderer.js          dessin d'une scène sur un <canvas> 1024×768
  js/textureTint.js            coloration des images (Colorized / Transparent)
  js/main.js                   assemblage
  locales/en.json, fr.json
test/                          miroir de src/ ; test/fixtures/ = extraits de thèmes
```

**Principe clé** : le serveur transforme un écran en **scène JSON** (éléments déjà résolus :
position, taille, profondeur Z, image, couleur RVB, texte traduit, reflet). Le navigateur ne
fait que dessiner. Toute la logique USDX est dans des parsers purs, donc testable.

## 5. API

| Route                                                  | Rôle                                                                                         |
| ------------------------------------------------------ | -------------------------------------------------------------------------------------------- |
| `GET /api/themes`                                      | Thèmes trouvés (nom, BaseTheme, dossier d'origine, skins, valide ou non)                     |
| `GET /api/languages`                                   | Langues du jeu disponibles                                                                   |
| `GET /api/themes/:theme/preview?skin=&color=`          | Palette et fonds des écrans (fait) ; scène complète par écran ensuite (`&screen=&lang=`)     |
| `GET /api/themes/:theme/skins/:skin/textures/:texture` | Image d'un skin (chemin vérifié dans les dossiers autorisés)                                 |
| `POST /api/themes/:theme/preview`                      | Aperçu avec les modifications non enregistrées de l'éditeur (`{ skin, color, lang, edits }`) |
| `PUT /api/themes/:theme`                               | Enregistrer (`{ edits, version }`) — dossier de travail uniquement                           |
| `POST /api/themes/:theme/copies`                       | Enregistrer sous : nouveau thème complet (`{ name, edits }`)                                 |

Réponses au format `{ data }` / `{ error: { code, message } }`, comme UltraStarWebManager.
Les avertissements (image introuvable, section héritée absente, couleur inconnue…) sont
renvoyés avec la scène et affichés sous l'aperçu : c'est aussi un **vérificateur de thème**.

## 6. Rendu (navigateur, Canvas 2D)

Choix du `<canvas>` plutôt que des `div` : coloration des images, reflets et dégradés plus
simples à reproduire, et **export PNG** gratuit (`canvas.toBlob`).

À reproduire, dans cet ordre de priorité :

1. Tri par **Z**, puis ordre de déclaration.
2. **Types d'image** : `Plain`, `Transparent`, `Colorized` (image × couleur, via canvas hors
   écran et `globalCompositeOperation`).
3. **Couleurs** : `Color` (sélectionné) / `DColor` (non sélectionné) des boutons ; le premier
   bouton est sélectionné, comme au lancement de l'écran.
4. **Textes** : police, `Size`, `Align` (0 gauche, 1 centre, 2 droite), couleur, texte traduit.
5. **Reflets** (`Reflection`, `ReflectionSpacing`, `DeSelectReflectionSpacing`).
6. **Boutons « Fade »** du menu principal (`Fade`, `SelectH`, `FadeTex`) : approximation.

Polices chargées avec l'API `FontFace` à partir de `fonts.ini`.

## 7. Les trois écrans

| Onglet         | Sections du thème                                                | Partie calculée par le code du jeu                                    |
| -------------- | ---------------------------------------------------------------- | --------------------------------------------------------------------- |
| Chargement     | `[Loading…]` (fond, 2 barres, 2 textes)                          | aucune                                                                |
| Menu principal | `[Main…]` (fond, icônes, textes, 9 boutons `MainButton*`)        | texte de description du bouton sélectionné                            |
| Options        | `[Options…]` (fond, textes, 12 boutons : 11 catégories + Retour) | textes ajoutés aux boutons (`UScreenOptions.pas`, `AddButtonChecked`) |

Fichiers source USDX de référence : `UThemes.pas`, `USkins.pas`, `UScreenLoading.pas`,
`UScreenMain.pas`, `UScreenOptions.pas`, et `UMenu*.pas` pour le dessin des éléments.

## 8. Étapes

| #   | Étape                                                                         | Résultat vérifiable                             |
| --- | ----------------------------------------------------------------------------- | ----------------------------------------------- |
| 0   | Squelette (copie du socle UltraStarWebManager, `/api/health`)                 | `npm run dev`, lint et tests verts              |
| 1   | `iniFile`, `themeHeader`, `skinFile`, `sectionResolver`, `colorTable` + tests | Modern et NouvelAn résolus correctement en test |
| 2   | `themeLibrary` + `GET /api/themes`, `/api/textures`                           | liste des thèmes et images servies              |
| 3   | Page avec onglets, sélecteurs, canvas 1024×768                                | interface vide fonctionnelle                    |
| 4   | Écran **Chargement**                                                          | comparaison avec une capture du jeu             |
| 5   | Écran **Menu principal**                                                      | idem                                            |
| 6   | Écran **Options**                                                             | idem                                            |
| 7   | Mode **superposition** : une capture du vrai jeu affichée par-dessus à 50 %   | mesure de l'écart, réglages                     |

**Avancement** : étapes 0 à 6 terminées (120 tests).

- Interface « régie » : menu flottant (À propos, langue), sélecteurs sur une ligne (thème,
  skin, couleur, textes du jeu), onglets verticaux, aperçu le plus grand possible.
- **Chargement**, **Menu principal** et **Options** dessinés élément par élément comme dans USDX :
  images teintées (`texturePixels.js`), boutons « fondus », reflets, textes traduits depuis
  `languages/*.ini`, police Noto Sans du jeu. Vérifié contre une capture du vrai jeu
  (NouvelAn-Champagne).
- **Options** : grille principale (12 boutons, « Jeu » sélectionné) ; un bouton sans texte dans
  le thème reçoit sa description, comme le fait le jeu (`AddButtonChecked`).
- **Quitter** (4ᵉ onglet, ajouté à la demande) : popup « Quitter le jeu ? » (`[CheckPopup…]`) par-dessus le
  menu principal, voile sombre, « Oui » / « Non » imposés par le jeu, « Non » sélectionné.
- Palette : couleurs propres au thème (ajoutées à celles du BaseTheme, ex. `NA_Principal`) ;
  sélecteur « Couleur » désactivé quand aucun élément dessiné n'utilise ColorDark / Light / Lightest.

Choix de reproduction (code d'USDX) : ordre de dessin de `TMenu.DrawFG` (groupes, statiques,
textes, boutons ; le Z n'est pas utilisé, le test de profondeur est désactivé) ; bouton
sélectionné à la fin de son animation ; barres de chargement montrées à 50 % ; taille de
texte = ascendante + descendante de la police ; version du jeu non affichée (`US_VERSION`).

## 8 bis. Mode édition (fait, 158 tests)

- Bouton **Éditer** dans la barre ; en mode édition : **Enregistrer** et **Enregistrer sous…**
  s'activent à la première modification, **Quitter** sort sans enregistrer (confirmation s'il
  y a des modifications ; le navigateur prévient aussi à la fermeture de l'onglet).
- On clique un texte de l'aperçu (ou on le choisit dans la liste « Élément ») : panneau à
  droite avec **Taille, Couleur (nom), Alignement, Police, Style**. Couleurs du thème : les
  couleurs propres (NA_…) d'abord, les autres repliées.
- L'aperçu est recalculé par le serveur avec les modifications appliquées au **texte** du
  fichier, puis relu : ce qui est affiché est exactement ce qui sera enregistré.
- Enregistrement (`src/services/themeWriter.js`) : uniquement dans THEMES_DIR ; sauvegarde
  datée dans BACKUP_DIR ; écriture atomique ; refus (409) si le fichier a changé ailleurs ;
  encodage, fins de ligne, commentaires et ordre conservés ; une section héritée du thème de
  base est recopiée dans le thème avant d'être modifiée (Modern n'est jamais touché).
- **Fond** de l'écran affiché : liste des images `[bg…]*.jpg/.png` du dossier du skin, des
  autres dossiers de thèmes (`../Modern/…`) et de la racine (`../…`). Le choix est écrit dans
  le **skin** ([Textures], ex. `MainBG`) ; le skin ne peut pas changer tant que ce n'est pas
  enregistré. Aperçu de l'image pas encore enregistrée : `…/textures/MainBG?file=…` (même
  contrôle que l'enregistrement).
- **Quitter** : case « Afficher le menu principal dessous » (décochée : la fenêtre seule) ; le
  menu dessous n'est jamais modifiable depuis cet écran. **Fond de la fenêtre** : texture du
  skin utilisée par [CheckPopupStatic1] (`interface_dialog_background`), images `[popup…]`,
  `[bg…]` ou `[interface]dialog_background…` ; vaut pour toutes les fenêtres de question.
- Enregistrer sous : `<nom>.ini` + dossier `<nom>/` avec les skins rattachés (`Theme=<nom>`) ;
  images copiées si le thème d'origine est dans le dossier de travail, sinon chemins
  `../<dossier d'origine>/…` (rien n'est écrit dans le jeu).

## 8 ter. Écrans ajoutés : choix des chansons, chant, score (161 tests)

- **Choix des chansons** : affichage Roulette (réglage par défaut du jeu, sections
  `SongRoulette…`), 5 pochettes (texture `SongCover`), chanson d'exemple avec icônes vidéo et
  medley. Les textes à largeur fixe (W / H) passent à la ligne comme dans le jeu.
- **Chant** : un joueur (bleu), difficulté moyenne ; barre de progression, paroles (chanté /
  à chanter / ligne suivante), portée, notes en trois morceaux teintées, score et barre de note.
  Fond : celui du thème (dans le jeu, l'image ou la vidéo de la chanson).
- **Score** : un joueur, fin de l'animation ; barres empilées, image de la note, cases et textes.
- Couleurs des joueurs P1Dark / P1Light / P1Lightest … P6 ajoutées à la table des couleurs.
- Pas encore : affichages Échiquier et Liste, plusieurs joueurs, égaliseur, bulle des paroles.

## 8 quater. Disposition du mode édition

- À gauche (commun à tout le thème) : palette de la teinte, couleurs du thème ([Colors]),
  polices du jeu (fonts.ini, numéro = valeur de « Font = »), avertissements.
- À droite (écran affiché), en groupes repliables comme le panneau Propriétés de
  LibreOffice : Fond, Élément, Caractère (police, style, taille, couleur), Position (X, Y,
  alignement ; relatifs au coin du bouton pour un texte de bouton), Polices de cet écran.

### Polices du jeu (FONTS_DIR)

- Dossier des polices : `FONTS_DIR` dans `.env`, sinon `%APPDATA%\ultrastardx\fonts` s'il
  contient `fonts.ini`, sinon `USDX_DIR\fonts` (même ordre que le jeu installé).
- `fonts.ini` est lu comme le jeu : ordre des `[Font_*]` = numéro `Font`, fichiers
  Regular / Bold / Outline / BoldHighRes relatifs au dossier, épaisseur de contour.
- L'aperçu charge les vrais fichiers TTF/OTF (`GET /api/fonts/:index/:style`, FontFace) et
  utilise leurs métriques (ascendante + descendante) pour la taille.
- Bouton « Importer une police… » (mode édition, panneau gauche) : copie le TTF dans
  `<FONTS_DIR>/<Nom>/`, ajoute la section **à la fin** de `fonts.ini` (les numéros existants
  ne bougent pas), sauvegarde dans `BACKUP_DIR`. Interdit si FONTS_DIR est dans USDX_DIR.

## 9. Limites connues

- Rendu des polices proche mais pas identique (moteur FreeType du jeu vs navigateur).
- Éléments dessinés uniquement par le code (curseur, animations, vidéo) : ignorés.
- La version d'USDX n'est pas connue de l'outil : `US_VERSION` affiche « UltraStar Deluxe -
  www.usdx.eu » sans numéro.
- Le sous-écran « Paramètres des thèmes » (`OptionsSub*`, lignes générées par le code) n'est
  pas dans la v1 : candidat pour la v2.

## 10. Décisions

1. Onglet **Options** : la **grille principale** des options (sections `[Options…]`).
2. Port **3001**, pour lancer USWThemeManager et UltraStarWebManager en même temps.
3. Code commun avec UltraStarWebManager : **copie**. Ce sont deux projets séparés.
