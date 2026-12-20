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
| 7   | Mode **superposition** : une capture du vrai jeu affichée par-dessus à 50 %   | **Annulé** (utilité pas démontrée)              |

**Avancement** : étapes 0 à 6 terminées (120 tests à l’époque ; 362 tests au total avec les écrans Fête, Tournoi et Aide ; 395 avec les icônes ; 403 avec Masquer / Afficher et le bouton sélectionné ; 409 avec le dégradé hérité ; 444 avec À propos, Statistiques et Jukebox ; 448 avec le reflet des boutons ; 456 avec la fenêtre Images du thème ; 478 avec son mode gestion ; 506 avec la suppression des images inutilisées ; 539 avec Renommer et Garder celle-ci ; 556 avec les images d’autres thèmes) ; voir aussi § 8 bis à
8 decies.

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

- L'outil est **toujours en mode édition** (plus de bouton Éditer / Quitter) : **Enregistrer**
  et **Enregistrer sous…** s'activent à la première modification. Changer d'**écran**, de
  **thème** ou de **skin**, ou relire les thèmes, avec des modifications en attente : fenêtre
  « Enregistrer / Abandonner les modifications / Annuler » (Enregistrer grisé pour un thème du
  jeu : utiliser Enregistrer sous). La teinte et la langue du jeu changent sans question (les
  modifications sont gardées), et l'écran aussi quand seuls des choix du **skin** sont en
  attente (icônes, fonds, images de note : ils valent pour tous les écrans, gardés, ex. pour
  voir une icône changée sur les autres écrans). Le navigateur prévient aussi à la fermeture
  de l'onglet.
- On clique un texte de l'aperçu (ou on le choisit dans la liste « Élément ») : panneau à
  droite avec **Taille, Couleur (nom), Alignement, Police, Style**. Couleurs du thème : les
  couleurs propres (NA_…) d'abord, les autres repliées.
- L'aperçu est recalculé par le serveur avec les modifications appliquées au **texte** du
  fichier, puis relu : ce qui est affiché est exactement ce qui sera enregistré.
- Enregistrement (`src/services/themeWriter.js`) : uniquement dans THEMES_DIR ; sauvegarde
  datée dans BACKUP_DIR ; écriture atomique ; refus (409) si le fichier a changé ailleurs ;
  encodage, fins de ligne, commentaires et ordre conservés ; une section héritée du thème de
  base est recopiée dans le thème avant d'être modifiée (Modern n'est jamais touché).
- **Fond** de l'écran affiché : « Choisir… » ouvre la fenêtre « Images du thème » (§ 8 undecies)
  sur les images `[bg…]*.jpg/.png` du dossier du skin et de son BaseTheme (`../Modern/…`) ;
  les autres thèmes et la racine des thèmes ne sont plus proposés. Le choix est écrit dans
  le **skin** ([Textures], ex. `MainBG`) ; le skin ne peut pas changer tant que ce n'est pas
  enregistré. Aperçu de l'image pas encore enregistrée : `…/textures/MainBG?file=…` (même
  contrôle que l'enregistrement).
  **Importer une image…** (bouton sous la liste, thème du dossier de travail seulement) : PNG ou
  JPEG copié dans le dossier du skin sous `[bg-<écran>]<nom>.<ext>` (`POST /api/themes/:theme/
  skins/:skin/backgrounds`), puis choisi comme fond ; avertissement si pas en 4:3 ou plus petit
  que 800×600.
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
  **Note affichée** (liste sous les écrans, Score seulement) : les 8 notes du jeu, de
  « Casserole » à « Ultrastar » ; score d'exemple, barres, texte et image suivent (choix
  d'aperçu, jamais écrit ; note 5 par défaut ; paramètre `rating` de l'aperçu).
  **Image de la note** : clic sur l'image (prioritaire sur un cadre dessiné par-dessus) →
  bloc « Image de la note », onglet Style : « Choisir… » (images PNG) et « Importer une image… »
  (`[score]`) ; le choix est écrit dans `Rating_<n>` du skin pour la note affichée (même
  circuit que les fonds). Onglet Organiser : X, Y et une seule **Taille** (écrit `W` et `H` :
  le jeu dessine l'image carrée, de côté `W`, centrée dans sa zone) ; glisser la déplace.
  **Avatar** (`[ScorePlayer1Avatar]`) : sélectionnable, onglet Style : opacité seulement
  (dans le jeu, l'image est l'avatar du joueur, ou `NoAvatar_P1` du skin) ; onglet
  Organiser : position, largeur × hauteur (dessiné à cette taille), proportions, glisser.
- Couleurs des joueurs P1Dark / P1Light / P1Lightest … P6 ajoutées à la table des couleurs.
- **Score à plusieurs joueurs** : liste **Joueurs** (sous les écrans, Score seulement, comme
  « Note affichée » : choix d'aperçu, jamais écrit ; 1 par défaut ; paramètre `players` de
  l'aperçu, valeur invalide = 1). USDX propose 1, 2, 3, 4 ou 6 joueurs (`IPlayers`, UIni.pas),
  et la disposition change complètement selon ce nombre. Il y a **5 dispositions** dans le
  thème (UThemes.pas, `ThemeScoreLoad` ; UScreenScore.pas, `MapPlayersToPosition`) :

  | Joueurs | Préfixe       | Numéros des sections       |
  | ------- | ------------- | -------------------------- |
  | 1       | aucun         | `…1`                       |
  | 2       | aucun         | `…2`, `…3`                 |
  | 3       | aucun         | `…4` à `…6`                |
  | 4       | `ScoreFourP…` | `…1` à `…4`, un seul écran |
  | 6       | `ScoreSixP…`  | `…1` à `…6`, un seul écran |

  Sections concernées : `ScorePlayer<n>Static`, `…Text`, `…Avatar`, `ScoreTextName<n>`,
  `ScoreTextScore<n>`, `ScoreStaticBox…<n>`, `ScoreStaticLevel…<n>`, `ScoreStaticBackLevel<n>`
  et `ScoreStaticRatingPicture<n>` (`parsers/screens/scoreScreen.js`, `scoreLayout`). Les
  avatars suivent la même numérotation (sur un seul écran, `ArrayStartModifier` y revient) ;
  image `NoAvatar_P<joueur>`. Barres aux couleurs du **joueur** (P1 à P6), pas de sa place.
  Notes d'exemple : le joueur 1 a la note choisie, chaque joueur suivant une de moins (après
  « Casserole », on repart d'« Ultrastar »). Section absente (Modern à 6 joueurs : ni barres,
  ni cases, ni image de note) : rien n'est dessiné, comme dans le jeu. En 4 et 6 joueurs avec
  2 écrans (`Screens = 2`), le jeu utilise les dispositions 2 et 3 sur chaque écran : l'outil
  se limite à un seul écran.
- Pas encore : affichages Échiquier et Liste, égaliseur, bulle des paroles.
- **Popups ajoutés** (onglet Popups, case « Afficher l'écran dessous ») :
  - **Fenêtre d'erreur** (`ErrorPopup…`, TScreenPopupError) par-dessus le menu principal,
    message « Chansons introuvables » (ERROR_NO_SONGS), titre MSG_ERROR_TITLE imposé au
    premier texte numéroté, bouton « OK » (non traduit) sélectionné.
  - **Menu de la chanson** (`SongMenu…`, touche M) par-dessus le choix des chansons, en mode
    « Chanson » (SM_Song, le seul qui montre les 5 boutons) : titre et textes des boutons
    imposés, premier bouton sélectionné, listes de choix cachées.
  - **Pause** (`PausePopUpStatic`) : l'image fixe dessinée par-dessus l'écran de chant.
  - **Ajouter à une playlist** : le menu de la chanson en mode SM_Playlist_Add (boutons
    « Nouvelle playlist », « Playlist existante », « Annuler » et la liste des playlists
    `[SongMenuSelectSlide3]` à la place du bouton 3 ; playlist d'exemple « Favoris »). Les
    listes de choix sont lues par `readSelectSlide` et dessinées par `selectSlidePrimitives`
    (fond SBG, flèches, libellé, choix centré), comme TSelectSlide.
  - **Autres modes du menu de la chanson** (groupe « Menu de la chanson (touche M) ») :
    Principal, Medley, Playlist, Nouvelle playlist, Ouvrir une playlist, Supprimer la
    playlist, Retirer de la playlist, Fête, Jukebox. Table `SONG_MENU_MODES`
    (songMenuPopup.js) : titre, boutons visibles et leurs textes, liste des playlists,
    élément sélectionné (Interaction), dans le cas le plus courant (medley commencé, au moins
    une playlist, pas d'onglets de catégories, aucune playlist ouverte). « Actualiser les
    scores » n'est pas montré (dépend des comptes en ligne).
  - **Recherche** (touche J) : le champ de saisie est un bouton
    (`[SongJumptoButtonSearchText]`), sélectionné, avec une recherche d'exemple « Queen » (vide
    à l'ouverture dans le jeu) ; la liste du type de recherche est dessinée comme les autres
    listes de choix. Les deux sont modifiables, même sans image : zone cliquable invisible.
    Un bouton de fenêtre sans texte dans le thème reçoit du jeu un texte en 14 / 20, police 0,
    taille 30, blanc (AddButtonText) : à sa première modification, l'outil l'écrit dans le
    thème (`Texts = 1` et `[<Bouton>Text1]` avec ces valeurs). Les clés `Size`, `Font`,
    `Align` écrites directement dans la section du bouton sont ignorées par le jeu.
  - Images importées : préfixes `[popup-error]`, `[popup-songmenu]` (tous les modes du menu
    sauf « Ajouter à une playlist »), `[popup-pause]`, `[popup-playlist]`.

## 8 quater. Disposition du mode édition

- Commun à tout le thème : menu **Thème** (panneau à droite, voir § 8 quinquies) : palette de
  la teinte, couleurs du thème ([Colors]), icônes du skin (ci-dessous), polices du jeu
  (fonts.ini, numéro = valeur de « Font = »), police de tout le thème. Avertissements : barre
  d'état.
- À droite : réglages de l'**élément sélectionné, et de lui seul** (liste « Élément » de la
  barre d'état ou clic dans l'aperçu ; clic dans le vide de l'aperçu = l'**Écran** ; clic
  autour de l'aperçu ou Échap = rien, panneau vide), en trois onglets comme draw.io
  (`public/js/tabs.js`, choix des onglets dans `editState.js`) :

  | Élément    | Style                                                        | Texte                                                   | Organiser                                                    |
  | ---------- | ------------------------------------------------------------ | ------------------------------------------------------- | ------------------------------------------------------------ |
  | Écran      | image de fond ; fond de la fenêtre                           | polices de cet écran                                    | —                                                            |
  | Texte      | —                                                            | police, style, taille, couleur de la police, alignement | X, Y (relatifs au coin du bouton : lien vers ce bouton)      |
  | Bouton     | image, affichage, couleurs, effet de sélection, reflet (1)   | afficher le texte ; liens vers ses textes               | position, taille, taille agrandie, conserver les proportions |
  | Image fixe | image, affichage, couleur, reflet + écart du reflet, opacité | —                                                       | position, taille, conserver les proportions                  |

  Un onglet sans réglage est grisé ; l'onglet choisi est gardé d'une sélection à l'autre
  quand il s'applique. Pas de rotation ni de « placer au-dessus » : USDX n'a pas de clé de
  rotation et l'ordre de dessin est fixé par le code du jeu.
  (1) Reflet d'un bouton : case `Reflection`, écart quand il est sélectionné
  (`ReflectionSpacing`) et quand il ne l'est pas (`DeSelectReflectionSpacing`, par défaut
  le premier, comme ThemeLoadButton) ; une grande valeur (280 dans Modern) sort le reflet de
  l'écran, et seul le bouton sélectionné le montre. Pour ce seul bouton (`pinned-edit`).
  L'opacité (`Alpha`) ne concerne que les images fixes.

### Icônes du skin (Thème → Icônes)

- Une icône est une texture du skin partagée par plusieurs écrans : Modern déclare
  `PartyIcon` une seule fois, dans `[DefaultPartyIcon]`, dont héritent 14 sections (écrans
  Fête et Tournoi, `Song…StaticParty1`, `JukeboxPlaylistStatic3`). Changer la ligne du skin
  change l'icône partout ; choisir une image pour un seul élément (§ Boutons et images fixes)
  crée au contraire une texture propre (`PartyOptionsStatic3Img`).
- Liste (`parsers/iconTextures.js`, `POST /api/themes/:theme/skins/:skin/icons { edits,
  skinEdits }`, avec les modifications en attente) : textures dont le nom contient « icon »
  (casse ignorée), du skin puis demandées par le thème ; pour chacune, son fichier, les
  sections qui l'affichent (`textureUses`) et les sections **remplacées** (leur propre `Tex`
  dans le thème, alors que la suite de leur chaîne `Inherits`, ou la même section du
  BaseTheme, donnerait l'icône). Les icônes qu'aucun écran du thème n'affiche (ex.
  `LyricIcon_P1`, dessinées par le code du jeu) sont repliées en bas.
- Choix d'une image (« Choisir… », PNG ou JPEG, `kind=icon`) : écrit dans `[Textures]` du skin,
  comme les fonds (modifications en attente, Enregistrer / Enregistrer sous).
  **Importer une image…** (dossier de travail seulement) : PNG copié sous
  `[icon]<texture>.png` (nom du skin ajouté si le thème en a plusieurs ; `POST …/icon-images`),
  même remplacement après sauvegarde que les images d'élément.
- **Revenir à l'icône commune** : écrit `Tex = <icône>` dans chaque section remplacée (même
  image que par héritage, et elle suit de nouveau l'icône). La texture propre reste déclarée
  dans le skin (« Sans effet » dans les images manquantes de Thème → Images du thème).

### Polices du jeu (FONTS_DIR)

- Dossier des polices : `FONTS_DIR` dans `.env`, sinon `%APPDATA%\ultrastardx\fonts` s'il
  contient `fonts.ini`, sinon `USDX_DIR\fonts` (même ordre que le jeu installé).
- `fonts.ini` est lu comme le jeu : ordre des `[Font_*]` = numéro `Font`, fichiers
  Regular / Bold / Outline / BoldHighRes relatifs au dossier, épaisseur de contour.
- L'aperçu charge les vrais fichiers TTF/OTF (`GET /api/fonts/:index/:style`, FontFace) et
  utilise leurs métriques (ascendante + descendante) pour la taille.
- « Importer une police… » (menu Fichier, ou panneau Thème → Polices du jeu) : copie le TTF dans
  `<FONTS_DIR>/<Nom>/`, ajoute la section **à la fin** de `fonts.ini` (les numéros existants
  ne bougent pas), sauvegarde dans `BACKUP_DIR`. Interdit si FONTS_DIR est dans USDX_DIR.
- « Police de tout le thème » (menu Thème) : USDX n'a pas de police
  globale, chaque texte lit sa clé `Font` (0 par défaut) via `Inherits`. L'outil liste les
  sections de texte (Text/Font/Size/Style sans Tex), et écrit la nouvelle police là où elle
  est définie (section qui porte `Font`, sinon bout de la chaîne d'héritage) : le moins de
  sections possible. Choix : tous les textes, ou seulement ceux d'une police. Les sections
  venant du BaseTheme sont recopiées dans le thème. Ajouté aux modifications en attente
  (`POST /api/themes/:theme/font-change`, rien n'est écrit avant « Enregistrer »).
- Paroles pendant le chant : police réglée dans les options du jeu (`LyricsFont`,
  config.ini), pas dans le thème.

### Boutons et images fixes (groupe « Bouton » / « Image fixe », panneau droit)

- Un bouton se sélectionne en cliquant sur son image ou son dégradé (ou sur son texte : les
  deux groupes s'affichent). Réglages : image, affichage (`Type`), couleurs `Color` / `DColor`,
  position `X`, `Y`, taille `W`×`H`, taille agrandie `SelectW`×`SelectH`, effet de sélection
  (`Fade`), texte affiché.
- Images fixes (sections Static lues par l'aperçu, ex. bandeaux de la barre du bas) : mêmes
  réglages sauf ceux propres aux boutons. Pas les images que l'aperçu recolore ou remplace
  (avatar du chant, fond du score de chant, copie remplie des barres de chargement). L'image
  de la note et l'avatar de l'écran Score ont leurs propres réglages (voir § 8 ter, Score).
- **Flèches du clavier** (focus hors des champs, ex. après un clic dans l'aperçu) : déplacent
  l'élément sélectionné de 1, Maj + flèche d'un pas de la grille ; X et Y écrits 0,4 s après la
  dernière touche (écrits tout de suite avant un changement de sélection ou Ctrl+S).
- Déplacement à la souris : glisser l'élément déjà sélectionné (bouton, image fixe ou texte) ;
  X et Y sont écrits au relâchement (boutons et images : même règle « ce seul élément » ;
  textes : comme les champs X / Y, relatifs au bouton pour un texte de bouton).
- Image : texture propre au bouton `<Section>Img` dans le thème (`Tex`) et son fichier dans
  `[Textures]` du skin (« Choisir… » : images PNG du dossier du skin ou de son BaseTheme).
  **Importer une image…** (sous le champ, thème du dossier de travail seulement) : PNG
  uniquement (transparence), copié dans le dossier du skin sous `[<écran>]<nom>.png`, un
  préfixe par écran et par popup comme dans USDX (`[main]`, `[options]`, `[popup-question]`,
  `[popup-search]`…) (`POST /api/themes/:theme/skins/:skin/button-images`), puis choisi pour
  cet élément ; même fenêtre que l'import d'un fond. **Nom proposé** : la texture de
  l'élément sans le préfixe de l'écran (`OptionsButtonGameImg` → `[options]ButtonGameImg.png`,
  `SongJumptoStatic1Img` → `[popup-search]Static1Img.png`, `Rating_5` → `[score]Rating_5.png`),
  modifiable ; thème à plusieurs skins (ils partagent son dossier) : nom du skin ajouté
  (`[options]ButtonGameImg-flower.png`), sinon l'import pour un skin remplacerait l'image d'un
  autre. Fichier de même nom : contenu identique → réutilisé (fonds compris) ; contenu
  différent → **remplacé** après une copie dans `BACKUP_DIR/<date>/<dossier du skin>/`
  (immédiat, avant « Enregistrer » : « Abandonner » ne ramène pas l'ancienne image). Fonds :
  nom tiré du fichier choisi, nom déjà pris refusé.
- Ces réglages ne concernent que le bouton choisi : les sections qui héritaient de la clé
  (`Inherits`) reçoivent leur valeur actuelle (`POST /api/themes/:theme/pinned-edit`,
  parsers/pinnedEdits.js ; valeurs par défaut du jeu si la clé n'était définie nulle part).
- **Groupes de boutons du menu principal** (`[MainButtonCollection<n>]`, ex. « Outils » de
  Modern, qui regroupe Statistiques, Éditeur et Options par `Parent = 1`) :
  - **Bouton sélectionné** (liste sous les écrans, menu principal seulement ; choix d'aperçu,
    jamais écrit ; paramètre `button` de l'aperçu, rang du bouton) : Chanter, Fête, Jukebox…
    dans l'ordre de l'écran, ceux d'un groupe réunis sous son nom ; le bouton choisi est
    sélectionné avec sa description, et un bouton d'un groupe ouvre ce groupe, comme quand on
    y navigue au clavier. Bouton caché (`Visible = 0`, hors groupe) : grisé « (caché) ».
    `mainButtons` / `selectedButton` (mainScreen.js). Le paramètre `group` (groupe ouvert,
    premier bouton `FirstChild`) reste accepté par le serveur.
  - Onglet Organiser d'un bouton : **Groupe** (Aucun / Outils…) écrit `Parent` pour ce seul
    bouton (`pinned-edit` : Éditeur et Options, qui héritent de Statistiques, gardent le leur).
    Rattaché à un groupe, le bouton n'est visible que groupe ouvert : l'aperçu le montre
    sélectionné, son groupe ouvert.
    L'action d'un bouton ne dépend pas de son groupe mais de son rang dans l'écran.
  - Groupe sélectionné : la case **Visible** (bloc « Affichage ») et la touche Suppr écrivent
    `X = -1000` (le jeu ignore `Visible` pour un groupe : UMenu.AddButtonCollection ne le
    recopie pas ; `groupVisibleX`, editState.js) ; recochée : X du thème enregistré, sinon de
    son BaseTheme. Plus de case « Masquer ce groupe » à part. Un groupe n'est pas un arrêt de la navigation au
    clavier : sans bouton, il n'est plus jamais sélectionné.
  - Avertissements : groupe visible sans bouton ; `Parent` vers un groupe qui n'existe pas.
- **Effet de sélection désactivé, dégradé hérité** (`Fade = 0` alors que la chaîne `Inherits`
  donne un `FadeTex`, ex. un groupe qui hérite de MainButtonSolo) : UMenu.AddButton charge
  l'image du dégradé, TButton.Draw la dessine toujours, mais seule la partie « bouton fondu » la
  place. Le jeu la dessine donc en (0, 0), à la taille du fichier, en blanc (colorisée de
  `Color` pour le type Colorized) : avec `[helper]buttonFade.png` de Modern, un carré gris
  150×150 en haut à gauche. L'aperçu fait de même (`strayFadePrimitive`, drawList.js ; image
  `nativeSize`) et un avertissement l'explique (`STRAY_FADE_TEXTURE`) : recocher l'effet de
  sélection. Un `FadeTex =` vide ne suffit pas (la valeur de la section parente passe).
  - Le bouton sélectionné à l'ouverture reste Chanter (`Interaction := 0` dans
    TScreenMain.Create) : aucune clé de thème ne le change.
- **Masquer / Afficher** (onglet Organiser, bloc « Affichage », case **Visible** ; touche
  **Suppr** = masquer) : rien n'est jamais supprimé, la section reste dans le thème.
  - Bouton : `Visible = 0` pour ce seul bouton (`pinned-edit` : ceux qui en héritent gardent
    `Visible = 1`). Un bouton d'un groupe ne se masque pas (le jeu montre tous les boutons du
    groupe ouvert) : case grisée.
  - Image fixe ou texte numéroté (`…Static<n>`, `…Text<n>`) : `Enabled = 0` (non hérité ; la
    numérotation continue après une section désactivée). Pas les textes d'un bouton (réglage
    « Afficher le texte » ci-dessous), ni les sections lues une par une par le code de
    l'écran (le jeu y ignore `Enabled`).
  - Aperçu (`parsers/hiddenElements.js`) : chaque écran est construit une seconde fois sans
    rien masquer (`revealingResolver`, `revealHidden`) ; les éléments qui n'apparaissent que
    là sont ajoutés à la scène, marqués `hidden`. Liste Élément : « (masqué) ». Case
    **Montrer les éléments masqués** (barre d'état, seulement si l'écran en a ; cochée en
    choisissant un élément masqué dans la liste) : dessinés estompés, en pointillés,
    cliquables.
  - Un bouton ne change pas d'écran : son action dépend du code de l'écran et de son rang.
- Texte masqué (« Afficher le texte », `buttonTextEdits` dans editState.js) : `Text =` vide
  dans `[<Bouton>Text1]`. Mais le jeu prend la **première valeur non vide** de la chaîne
  `Inherits` (TTheme.ReadString) : si un `Text =` vide laissait passer le texte d'une section
  parente (ex. `[MainButtonEditorText1]` hérite de `[MainButtonStatsText1]`, « Statistiques »),
  l'outil coupe aussi l'héritage de la section du texte (`Inherits =` vide). Jamais
  `Enabled = 0` ni `Texts = 0` : un bouton sans aucun texte reçoit celui du jeu dans les écrans
  Options (AddButtonChecked), Statistiques, fenêtres… (AddButtonText), alors qu'un texte vide
  n'affiche rien. Réafficher : `Enabled = 1` (section désactivée par une ancienne version), la
  valeur de `Text` et le `Inherits` du thème enregistré ou de son BaseTheme.

## 8 quinquies. Disposition de l'interface « à la draw.io » (190 tests)

Conception : `docs/superpowers/specs/2026-12-10-interface-drawio-design.md`.

- **Menus** : Fichier (Nouveau… = copie complète d'un thème ; Ouvrir un thème… ; Enregistrer
  Ctrl+S ; Enregistrer sous… ; Relire les thèmes ; Importer une police…), Thème (Couleurs,
  Polices du jeu, Police de tout le thème : panneau offcanvas à droite **sans voile**,
  l'aperçu suit les réglages), Paramètres (langue de l'interface, Grille…, À propos).
- Barre fine sous les menus : teinte et langue des textes du jeu.
- **Gauche** : les écrans seulement, en deux onglets Écrans / Popups (case « Afficher
  l'écran dessous » sous les popups).
- **Centre** : aperçu zoomable (`zoom.js`, `viewport.js`) : 100 % = 1024×768, paliers 25 à
  400 %, Ajuster au démarrage, Ctrl + molette (point sous la souris fixe), Ctrl + 0. Le canvas
  est redessiné à sa taille réelle (net en zoom avant).
- **Grille** (`grid.js`, `settings.js`) : en coordonnées du thème, pas 10 par défaut (2 à
  100), ligne renforcée toutes les 5 cases, magnétique par défaut au glisser (Alt = sans),
  réglages mémorisés dans le navigateur. Dessinée sur un canvas à part.
- **Barre d'état** : liste « Élément », écran affiché, position de la souris (800×600),
  nombre d'avertissements (liste en fenêtre), zoom.

## 8 sexies. Jeux de couleurs (215 tests)

Conception : `docs/superpowers/specs/2026-12-10-jeux-de-couleurs-design.md`.

- **Signature de couleurs** d'un thème = ce qu'il change par rapport à son thème de base
  (noms absents de la base + valeurs différentes) ; sans base : toutes ses couleurs.
  Rappel USDX : la section `[Colors]` d'un thème est utilisée **seule** (sinon celle de la
  base), d'où la copie complète des couleurs de Modern dans un thème dérivé.
- **Bibliothèque** : un fichier `<Nom>.ini` (`[Colors]`, format USDX) par jeu dans
  `COLOR_SETS_DIR` (défaut : `color-sets/` de l'outil, ignoré par git) ; copie dans
  BACKUP_DIR avant de remplacer ou supprimer.
- **Panneau Couleurs** : palette de la teinte seulement si le thème l'utilise ; couleurs du
  thème une seule fois (signature d'abord, autres repliées) ; « Partir de… » un jeu ou un
  autre thème → différences **par nom** (modifiées, nouvelles), « Reprendre ces couleurs » ;
  « Enregistrer comme jeu… », « Supprimer ».
- **Brouillon** : les couleurs changées dans le panneau se valident (Appliquer → modifications
  en attente, écrites par Enregistrer) ou s'annulent ; fermer le panneau, changer de thème ou
  enregistrer avec un brouillon non appliqué pose d'abord la question.

## 8 septies. Écrans et popups d'USDX configurables par thème

Relevé dans `UThemes.pas` (classe TTheme, `ThemeLoadBasic` et suivants) et `src/screens/`
d'USDX. Préfixe = début des noms de sections du thème (`[<préfixe>Background]`,
`[<préfixe>Static1]`, `[<préfixe>Text1]`, `[<préfixe>Button1]`…). « ✓ » : dans l'outil.

### Écrans principaux

| Écran                            | Préfixe des sections                         | Code USDX              | Outil |
| -------------------------------- | -------------------------------------------- | ---------------------- | ----- |
| Chargement                       | `Loading`                                    | UScreenLoading         | ✓     |
| Menu principal                   | `Main`                                       | UScreenMain            | ✓     |
| Noms des joueurs                 | `Name`                                       | UScreenName            | ✓     |
| Choix des chansons : Roulette    | `SongRoulette`                               | UScreenSong            | ✓     |
| Choix des chansons : Échiquier   | `SongChessboard`                             | UScreenSong            | —     |
| Choix des chansons : Liste       | `SongList`                                   | UScreenSong            | —     |
| Chant (1 joueur)                 | `Sing`, `SingP1…`, `SingLyrics`              | UScreenSingView        | ✓     |
| Chant en duo / à plusieurs       | `SingDuetP…`, `SingP…` (1)                   | UScreenSingView        | —     |
| Score                            | `Score`                                      | UScreenScore           | ✓     |
| Meilleurs scores (Top 5)         | `HighScores`                                 | UScreenHighScores      | —     |
| Options (grille principale)      | `Options`                                    | UScreenOptions         | ✓     |
| Sous-écrans d'options (2)        | `OptionsSub…`                                | UScreenOptions*        | —     |
| Statistiques (accueil / détail)  | `StatMain`, `StatDetail`                     | UScreenStat*           | ✓     |
| À propos                         | `AboutMain`                                  | UScreenAbout           | ✓     |
| Jukebox : lecture, liste ouverte | `Jukebox…`                                   | UScreenJukebox         | ✓     |
| Jukebox : menu, options          | `JukeboxSongMenu…`, `JukeboxOption…`         | UScreenJukebox*        | —     |
| Jukebox : choix de la playlist   | `JukeboxPlaylist`                            | UScreenJukeboxPlaylist | ✓     |
| Éditeur (3)                      | `Edit`, `EditConvert`, `EditOpen`, `EditSub` | UScreenEdit*           | —     |

(1) Avec `SingLyricsDuetP1/P2` pour les paroles. (2) Jeu, Graphismes, Son, Paroles, Thèmes,
Micros, Avancé, Entrées, Réseau, Webcam, Jukebox : lignes générées par le code, sections
`OptionsSub`, `OptionsSubArea`, `OptionsSubScrollBar`, `OptionsNetworkLegend`. (3) Accueil,
conversion, ouverture, édition.

### Mode Fête et Tournoi

| Écran              | Préfixe des sections | Code USDX               | Outil |
| ------------------ | -------------------- | ----------------------- | ----- |
| Options de la fête | `PartyOptions`       | UScreenPartyOptions     | ✓     |
| Joueurs / équipes  | `PartyPlayer`        | UScreenPartyPlayer      | ✓     |
| Manches            | `PartyRounds`        | UScreenPartyRounds      | ✓     |
| Nouvelle manche    | `PartyNewRound`      | UScreenPartyNewRound    | —     |
| Score de la manche | `PartyScore`         | UScreenPartyScore       | —     |
| Vainqueur          | `PartyWin`           | UScreenPartyWin         | —     |
| Tournoi (4)        | `PartyTournament…`   | UScreenPartyTournament* | ✓     |

(4) Joueurs, options, manches, vainqueur : `PartyTournamentPlayer`, `…Options`, `…Rounds`,
`…Win`.

### Popups

| Popup                                | Préfixe des sections | Code USDX                    | Outil |
| ------------------------------------ | -------------------- | ---------------------------- | ----- |
| Question (Oui / Non, ex. quitter)    | `CheckPopup`         | UScreenPopup (Check)         | ✓     |
| Erreur, et Information (5)           | `ErrorPopup`         | UScreenPopup (Error, Info)   | ✓     |
| Recherche (touche J)                 | `SongJumpto`         | UScreenSongJumpto            | ✓     |
| Menu de la chanson, touche M (6)     | `SongMenu`           | UScreenSongMenu              | ✓     |
| Pause pendant le chant               | `PausePopUpStatic`   | UScreenSingView              | ✓     |
| Aide (F1, volumes)                   | `HelpPopup`          | UScreenPopup (Help)          | ✓     |
| Nouvel utilisateur (scores en ligne) | `InsertUserPopup`    | UScreenPopup (InsertUser)    | —     |
| Envoi du score en ligne              | `SendScorePopup`     | UScreenPopup (SendScore)     | —     |
| Téléchargement des scores            | `ScoreDownloadPopup` | UScreenPopup (ScoreDownload) | —     |

(5) La fenêtre Information utilise les mêmes sections, avec le titre MSG_INFO_TITLE.
(6) Modes : tous dans l'outil (principal, Chanson, Medley, Playlist, Ajouter à une playlist,
Nouvelle playlist, Ouvrir / supprimer une playlist, Retirer de la playlist, Fête, Jukebox),
sauf Actualiser les scores et Joker (mode Fête, noms des équipes).

### Autres réglages du thème (hors écrans)

- `[Theme]` : nom, `BaseTheme`, `US_Version`, skin par défaut (outil : lu).
- `[Colors]` : couleurs nommées ; teintes ColorDark / Light / Lightest calculées par le jeu
  (outil : panneau Couleurs, jeux de couleurs).
- Skins (`<Thème>/<Skin>.ini`) : `[Skin]` et `[Textures]` (images de tous les écrans), teinte
  par défaut (outil : fonds et images de bouton).
- `Default…` : sections communes dont héritent les autres (`DefaultFade`, `DefaultParty`,
  `DefaultLegend`…), via `Inherits`.
- Barres de paroles : `SingLyrics…`, `SingLyricsDuetP1/P2`, `JukeboxLyric…` (position, taille).
- Égaliseur et messages d'information des écrans de chansons
  (`Song…Equalizer`, `Song…InfoMessage`).
- Couleurs des joueurs P1 à P6 (calculées par le jeu, outil : ✓).
- Hors thème : polices (`fonts/fonts.ini`, outil : ✓), police des paroles et réglages du jeu
  (`config.ini`), textes (`languages/*.ini`, outil : lus).

## 8 octies. Tester dans le jeu, taille du texte (278 tests)

- **Fichier → Tester dans le jeu…** (`POST /api/themes/:theme/game-copy { replace }`,
  `services/gameDeploy.js`) : copie la version **enregistrée** d'un thème du dossier de
  travail dans le dossier des thèmes lu par USDX installé : `GAME_THEMES_DIR`, sinon
  `%APPDATA%\ultrastardx\themes` (le jeu y cherche avant son propre dossier,
  UPlatformWindows.GetModifiableAssetPaths ; même nom : celui d'APPDATA gagne). Jamais dans
  USDX_DIR ni dans ou autour de THEMES_DIR (erreur au démarrage si GAME_THEMES_DIR l'impose).
  - Modifications en attente : Enregistrer / Abandonner / Annuler d'abord.
  - Thème déjà présent : refus 409, puis fenêtre « Remplacer ? » ; l'ancien `.ini` et les
    dossiers des skins sont sauvegardés dans `BACKUP_DIR/<date>/jeu/`, puis chaque dossier
    est remplacé en entier (copie complète à côté, puis échange).
  - Images `../Modern/…` des skins absentes à côté du thème copié : ajoutées au même endroit
    relatif (USDX les cherche par rapport au dossier du skin) ; introuvables ou hors du
    dossier des thèmes : listées dans le compte rendu, chacune avec sa gravité (voir
    « Images manquantes » ci-dessous).
  - Le jeu lit la liste des thèmes au démarrage : le relancer.
- **Paramètres → Taille du texte** : Petite (10 px, d'origine), Moyenne, Grande, Très grande ;
  change `--ui-scale` (toute l'interface est en rem), mémorisée dans le navigateur.
- **Listes de choix modifiables** (ex. liste des playlists) : clic sur la zone des choix ;
  panneau « Bouton » sur ses clés `TexSBG`, `TypeSBG`, `SBGColor`, `SBGDColor`, `SBGW`
  (`themeKey` dans `editState.js`), X / Y / H de la liste.
  Onglet Texte : taille des textes (`TextSize`) et couleur du choix affiché (`STColor`). Pas
  de police : TSelectSlide écrit toujours en police 0, style normal (`SetFontFamily(0)`).
- **Images manquantes** (en tête de Thème → Images du thème…, § 8 undecies ;
  `services/themeImages.js`, `parsers/textureUsage.js`) : pour chaque skin, les images
  manquantes avec leur gravité, modifications en attente comprises (avant : « Vérifier les
  images… », sur la version enregistrée).
  - **À corriger** : utilisée par une section du thème ou de son BaseTheme (clés `Tex`,
    `TexSBG`, `FadeTex`, `DTex`, `…Texture`, en suivant `Inherits` ; une section `Default…`
    ne compte qu'à travers celles qui en héritent) ou chargée par le code du jeu (`Cursor`,
    notes du chant, `Rating_0…7`, `ScoreLevel_*`, `SongCover`, `NoAvatar_P1…6`,
    `ProgressBar`, `Picker`… relevé dans UGraphic.pas et les écrans). Écran déduit du
    préfixe le plus long de la section (tableau du § 8 septies) ; aussi pour les écrans que
    l'outil ne dessine pas. Une texture demandée mais absente du skin est aussi à corriger.
  - **Sans effet** : déclarée dans le skin, mais rien ne la demande (ex. restes d'un ancien
    skin).
  - Noms de texture comparés en respectant la casse, comme `TSkin.GetTextureFileName`.
  - Exception : `[EditSubBackgroundImage]` (son `Tex = prevbackground` est remplacé par le
    fond de la chanson dans UScreenEditSub) ne compte pas comme un usage.

## 8 nonies. Noms des joueurs, mode Fête, Tournoi, Aide

Conception : `docs/superpowers/specs/2026-12-14-ecrans-fete-aide-design.md`.

- **Noms des joueurs** (`parsers/screens/nameScreen.js`, UScreenName) : liste **Joueurs**
  (comme Score) ; emplacements du nombre choisi, noms « Player<n> », joueur 1 courant, liste
  du nombre sélectionnée, couleur et niveau par défaut. Ordre de dessin propre à cet écran :
  boutons, listes, images, textes. Avatars : image « sans avatar » du skin (`NoAvatar_P<n>`)
  teintée de la couleur du joueur, aussi aux 5 places du carrousel (non modifiable).
  Couleurs des joueurs et équipes du jeu : `GAME_PLAYER_COLORS` (colorTable.js).
- **Onglet Fête** (3ᵉ groupe d'écrans, `parsers/screens/partyScreens.js`) :
  - **Options de la fête** : Mode « Classique » (sélectionné), Niveau « Facile » (le jeu le
    remet toujours), Playlist « Toutes les chansons », Playlist 2 « --- ».
  - **Joueurs / équipes** : 2 équipes d'un joueur (« Team1 », « Player1 », « Team2 »,
    « Player5 »), listes du nombre de joueurs ; boutons et listes de chaque équipe aux
    couleurs d'équipe du jeu (TeamColorButton : claire si sélectionné, foncée sinon).
  - **Manches** : 7 manches (« Manche <n> », PARTY_SELECTMODE), chacune sur « Mode hasard »
    (premier mode de la liste ; les autres viennent des plugins du jeu).
  - Images importées : fonds `[bg-party]`, éléments `[party]`.
- **Tournoi** (même onglet, intertitre « Tournoi », `parsers/screens/tournamentScreens.js`) ;
  noms par défaut traduits « Joueur <n> » (OPTION_VALUE_PLAYER) :
  - **Joueurs** : 2 joueurs (liste sélectionnée). **Options** : pour 2 joueurs, seule la
    liste de la finale (« 1 »).
  - **Manches** : exemple à **8 joueurs** (l'ouverture n'en a que 2) : boutons 1, 4, 5, 8
    de chaque bloc, tableau du jeu (DrawGrid : traits blancs à 40 %, traits du duel en
    cours aux couleurs des joueurs), duel Joueur 1 (sélectionné, bleu) contre Joueur 2
    (rouge), marqueurs « P1 » / « P2 » (`[PartyTournamentRoundsNextPlayers]`, non
    modifiables ici).
  - **Vainqueur** : Joueur 1 bat Joueur 2, 1 à 0 ; fonds aux couleurs des joueurs (bleu,
    jaune).
  - Images importées : fonds `[bg-tournament]`, éléments `[tournament]`.
- **Aide (F1)** (onglet Popups, `parsers/helpFile.js`, `parsers/screens/helpPopup.js`,
  `public/js/helpLayout.js`) : par-dessus le menu principal, l'aide du menu principal
  (`[ID_001]` du fichier de langue du jeu, sinon de `English.ini`, comme THelp ; seuls les
  numéros jusqu'à `[config] NumIDs` comptent ; clés en double gardées), titre
  « <MSG_HELP_TITLE traduit>: <titre> ». Tableau mis en page comme TScreenPopupHelp :
  cadre 25 / 120 / 770 / 575, fond gris à 80 %, retours à la ligne mesurés, touches
  `[Alt]+[Enter]` (`[Keymap]`), début de l'aide seulement et barre de défilement.
  - Le jeu ne dessine rien des sections `HelpPopupBackground`, `HelpPopupStatic…`,
    `HelpPopupButton1` : seules les 4 barres de volume (`HelpPopupSelectVolAudio`,
    `…Vocals`, `…Sfx`, `…Preview`) viennent du thème : position, taille, libellé (`Text`,
    `TextSize`, `TColor` / `TDColor`) ; fond, remplissage et contour sont des couleurs fixes
    du jeu (DrawVolumeBarFill). Valeurs d'exemple 100, 100, 100, 30 ; Audio sélectionnée ;
    largeur 0 = barre cachée. Images importées : `[popup-help]`.

## 8 decies. À propos, Statistiques, Jukebox (444 tests)

Conception : `docs/superpowers/specs/2026-12-19-ecrans-apropos-stats-jukebox-design.md`.

- **Textes sur plusieurs lignes** : comme TText, un texte est coupé sur le `\n` écrit en toutes
  lettres (fichiers de langue), chaque morceau sans espaces autour ; pas de ligne : 0,93 × taille
  en gras, 0,85 × sinon. Liste Élément : sauts montrés « / ». Formats Delphi (`%0:s`, `%1:.2d`)
  remplis par `utils/delphiFormat.js`.
- **À propos** (`aboutScreen.js`) : présentation ABOUT_OVERVIEW, Crédits sélectionné, Retour.
  Images importées : fonds `[bg-about]`, éléments `[about]`.
- **Statistiques** (`statScreens.js`, sous-groupe de l'onglet Écrans) :
  - **Accueil** : présentation remplie d'exemples (chansons, joueurs, meilleurs), 4 boutons de
    liste + Retour, le premier sélectionné ; bouton sans texte : description du jeu.
  - **Détail** : liste **Type** (Meilleurs scores, chanteurs, chansons, groupes ; choix
    d'aperçu, paramètre `stat`, valeur invalide = 0), lignes `StatDetailTextList<n>` remplies
    par STAT_FORMAT_<type>, page « 1 sur … », Page suivante sélectionnée.
  - Avertissement `EMPTY_STAT_LIST` : écran Détail présent sans aucune ligne de liste.
  - Images importées : fonds `[bg-stat]`, éléments `[stat]`.
- **Jukebox** (4ᵉ onglet, `jukeboxScreens.js`) :
  - **Choix de la playlist** : « Toutes les chansons » sélectionnée (flèches imposées par le
    code), seconde liste « --- ».
  - **Lecture, liste ouverte** : pas de TMenu.Draw ; ordre de DrawPlaylist (fond du temps,
    barre d'avancement à 40 % couleur de `JukeboxSongMenuTimeProgress`, fond de liste,
    pochette `SongCover` à 70 %, boutons, 10 lignes). Les lignes sont **une seule section**
    (`JukeboxSongDescription`) décalée de H : l'éditeur garde le Y du thème, seuls les textes de
    la 1ʳᵉ sont modifiables. Chansons d'exemple triées par artiste ; 1ʳᵉ ligne sélectionnée.
    Textes de bouton sur une ligne (AddButtonText ne reçoit pas W). Barres des paroles fixées
    par le code (40/490 et 40/540, 720×52). Fond toujours noir : le jeu ne lit pas
    `[JukeboxBackground]` (pas de ThemeLoadBasic pour Jukebox ; fond ou vidéo de la chanson),
    donc aucun choix de fond pour cet écran. Barre d'avancement dessinée après la liste.
  - Pochette et zone de la barre d'avancement : type **zone** (onglet Organiser seul).
  - Pas montrés : menu de la chanson, options, bloc « chanson en cours » (liste fermée).
  - Images importées : fonds `[bg-jukebox]`, éléments `[jukebox]`.

## 8 undecies. Gestionnaire d'images (étapes 1 à 5 faites)

Conception : `docs/superpowers/specs/2026-12-20-gestionnaire-images-design.md`.

Une seule fenêtre « Images du thème », en vignettes, à deux modes : **choix** (ouverte depuis
un champ image : clic sur une vignette, puis OK, l'image est affectée, en attente comme
aujourd'hui) et **gestion** (menu Thème). Groupes « Ce thème » puis « Modern (thème de base) »,
replié, en lecture seule ; les autres thèmes ne sont pas proposés (thème autonome). Actions sur
le disque : dossier de travail seulement, sans modification en attente, sauvegarde dans
`BACKUP_DIR`, refus si un autre thème utilise le fichier.

Étape 1 (`public/js/imagePicker.js`, rangement dans `imagePickerModel.js`) : chaque champ image
montre la vignette et le nom du fichier, avec « Choisir… ». La fenêtre s'ouvre sur les images
de l'écran affiché (préfixe `[bg-load]`, `[main]`, `[score]`…), sinon sur toutes ; recherche
par nom ; image actuelle présélectionnée et toujours visible (dans le groupe de son dossier,
« Autres thèmes (à éviter) » si elle vient d'ailleurs). Clic puis OK, ou double-clic.
« Importer… » ferme la fenêtre et ouvre l'import habituel (fond de l'écran, bouton, note) ;
pas d'import pour le fond de fenêtre, ni pour les icônes (bouton du panneau, nom imposé).

Étape 2 (`services/imageFiles.js` : taille, dimensions, SHA-256 en cache ;
`parsers/imageUsage.js` ; `services/themeImages.js` ; `POST /api/themes/:theme/skins/:skin/
images { edits, skinEdits }`) : **Thème → Images du thème…** ouvre la fenêtre en mode gestion
(remplace « Vérifier les images… ») : images manquantes en tête, puis toutes les images avec
leurs badges, filtres Toutes / Inutilisées / Doublons ; clic = nom, dimensions, poids et
« Utilisée par : <écrans et sections> » (skin nommé si le thème en a plusieurs). Badges aussi
en mode choix, sous chaque vignette, dès que le rapport arrive.

- **Utilisée** : un skin du thème la nomme sous une texture que le thème ou le jeu demande ;
  nommée seulement par une texture que rien ne demande : « inutilisée » (« nommée par … mais
  rien ne l'affiche »). Les images de Modern ne sont jamais « inutilisées ». Modifications en
  attente comprises (un fond changé passe tout de suite « Inutilisée »).
- **Doublons** : même contenu (SHA-256) dans le dossier du thème ; référence = la première
  copie utilisée, sinon la première par ordre alphabétique ; une image du thème identique à
  une image de Modern est « Copie de ../Modern/… ».
- **Import** : un **fond** identique à une image du dossier est réutilisé, sans nouvelle copie
  (message). Une image de bouton ou une icône garde sa copie propre (l'import la remplace sur
  place, elle ne doit pas changer un autre élément) ; l'image identique est signalée.

Étape 3 (`services/imageActions.js`, `removeTextureFiles` dans `parsers/themeEdits.js` ;
`POST /api/themes/:theme/images/delete { files }`) : en mode gestion, **Supprimer** (l'image
sélectionnée) et, filtre Inutilisées, **Supprimer les inutilisées (N)** (celles affichées),
avec une confirmation dans le pied de la fenêtre.

- Thème du dossier de travail seulement, sans modification en attente (boutons grisés avec
  l'explication) ; la suppression porte sur la version enregistrée.
- Tout est vérifié avant la première écriture : image du dossier du thème (jamais Modern),
  inutilisée par tous les skins (409 `IMAGE_IN_USE`), nommée par aucun autre thème
  (`../Champagne/…`, 409 `IMAGE_USED_BY_OTHER_THEME` avec leurs noms), skins inchangés sur le
  disque (409). Une seule image refusée : rien n'est supprimé.
- Chaque image et chaque skin réécrit est copié dans `BACKUP_DIR/<date>/<dossier du thème>/` ;
  les lignes `[Textures]` qui nommaient l'image (que rien ne demande) sont retirées de tous
  les skins, le reste du fichier est gardé tel quel.
- Textures chargées par le code du jeu (`CODE_TEXTURES`) vérifiées le 2026-12-20 contre le
  dépôt USDX : exactement les 44 noms de `GetTextureFileName`. Une image nommée seulement par
  une autre texture (ex. `LyricIcon_P1` de Deluxe) n'est jamais chargée.

Étape 4 (`retargetTextureFiles` dans `parsers/themeEdits.js`, `renameImage` et `keepImage`
dans `services/imageActions.js` ; `POST /api/themes/:theme/images/rename { file, name }` et
`…/images/keep { file, deleteCopies }`) : mêmes conditions et mêmes contrôles que Supprimer
(thèmes relus, skins du dossier de travail, sauvegarde, thèmes relus aussi après un échec).

- **Renommer…** : préfixe proposé et modifiable, extension gardée, nom libre (casse ignorée ;
  un changement de casse seule est refusé). Image utilisée permise : toutes les lignes
  `[Textures]` des skins du thème qui la nomment (nom nu ou `../<dossier>/…`) suivent. Refus
  si un autre thème la nomme. Si l'ancien fichier ne peut être retiré, les skins nomment
  quand même un fichier qui existe.
- **Garder celle-ci** (image d'un groupe de doublons du thème) : les lignes des autres copies
  pointent vers l'image gardée ; les copies sont supprimées (bouton principal) ou gardées,
  inutilisées. Une copie nommée par un autre thème reste sur le disque (la conception
  prévoyait un refus : les autres copies sont quand même nettoyées).

Étape 5 (`borrowedImages` dans `parsers/imageUsage.js`, liste `borrowed` du rapport ;
`copyIntoTheme` dans `services/imageActions.js` ; `POST /api/themes/:theme/images/copy-in
{ values }`) :

- **Images d'autres thèmes** (en tête du mode gestion, après les manquantes) : lignes
  `[Textures]` des skins du thème qui prennent une image dans un autre thème que le sien et que
  son BaseTheme (`../Deluxe/…`, `..\Deluxe\…`), même si rien ne l'affiche ; fichier cherché
  comme le jeu (dossier de travail, puis thèmes du jeu). `../../…` ne compte pas.
- **Copier dans ce thème** (par image, ou « Tout copier ») : copie sous le même nom (même
  contenu déjà là : réutilisé ; contenu différent : `<nom>-<thème d'origine>`, refus si pris
  aussi), puis lignes réécrites vers la copie (valeur entière). Le thème d'origine n'est que lu.
- **Garder l'image de Modern** : « Garder celle-ci » sur une image du groupe Modern qui a des
  copies dans le thème ; les lignes pointent vers `../Modern/…`, copies supprimées ou gardées.

| #   | Étape                                                                                                                           | Résultat vérifiable                                |
| --- | ------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------- |
| 1   | ✓ Fenêtre en vignettes, mode choix, pour les 5 champs image (fond, fenêtre, bouton / image fixe, note, icônes) ; import intégré | fond choisi par clic + OK                          |
| 2   | ✓ Mode gestion : utilisées / inutilisées, manquantes (remplace « Vérifier les images »), doublons ; l'import signale un doublon | images inutilisées et doublons de Champagne listés |
| 3   | ✓ Supprimer une image inutilisée (lignes `[Textures]` orphelines retirées)                                                      | fichier dans `BACKUP_DIR`, aucun avertissement     |
| 4   | ✓ Renommer (skins mis à jour) ; « garder celle-ci » pour les doublons                                                           | l'écran garde son image après renommage            |
| 5   | ✓ Images prises dans un autre thème que Modern : signalées, « copier dans ce thème »                                            | plus aucun `../<autre thème>/` dans le skin        |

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
