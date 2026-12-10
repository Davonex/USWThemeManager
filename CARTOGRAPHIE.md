# USWThemeManager — cartographie de l'application

Carte du code : quel fichier fait quoi, qui appelle qui, et où intervenir pour une
modification. Complète [PLAN.md](PLAN.md) (le « pourquoi » et les étapes) et
[CLAUDE.md](CLAUDE.md) (les règles).

État au 4 décembre 2026 : 8 écrans prévisualisés, mode édition, **162 tests**, lint vert.

---

## 1. Vue d'ensemble

```
 Navigateur (public/)                              Serveur Node (src/)
 ────────────────────                              ───────────────────
 index.html                                        server.js ── démarrage
   └ main.js  (assemblage)                         app.js    ── Express : sécurité, /api, statiques
       ├ themeSelectors.js  (thème, skin, teinte)     │
       ├ screenTabs.js      (écrans / popups)         ▼
       ├ editState.js / editPanel.js (éditeur)     routes/api.js         URL → contrôleur
       ├ viewport.js / zoom.js / grid.js (zoom, grille) ▼
       ├ previewCanvas.js                             │
       │   └ sceneRenderer.js ── texturePixels.js  controllers/themesController.js
       ├ previewInfo.js / typographyInfo.js           ▼   (valide, appelle, répond { data } / { error })
       └ api.js ═══════ fetch JSON ═══════════▶    services/
                                                     themeLibrary   ── disque : thèmes, skins, textures
           ◀════ scène JSON (primitives) ═════       languageLibrary── disque : languages/*.ini
           ◀════ images (textures/…) ═════════       gameFonts      ── disque : fonts/fonts.ini
                                                     previewService ── assemble l'aperçu
                                                     themeWriter    ── écriture (THEMES_DIR seul)
                                                      ▼
                                                   parsers/  FONCTIONS PURES (aucun accès disque)
                                                     INI, en-tête, skin, héritage, couleurs,
                                                     éléments, primitives, écrans (screens/*)
                                                   utils/safePath.js  ── resolveInside
```

Sens des dépendances : `routes → controllers → services → parsers / utils`, jamais l'inverse.
Le navigateur ne connaît rien d'USDX : il dessine des **primitives** (image, texte,
rectangle) déjà calculées en coordonnées 800×600, mises à l'échelle × 1,28.

---

## 2. Parcours d'un aperçu (de bout en bout)

1. **Choix** dans Fichier → Ouvrir un thème, la teinte ou la langue (`themeSelectors.js`),
   ou clic sur un écran (`screenTabs.js`) →
   `main.js` appelle `api.getPreview(theme, skin, color, lang)`.
   En mode édition : `api.getEditedPreview(…, edits, skinEdits)` (POST).
2. **Serveur** : `requestGuard` (Host + origine) → `themesController.preview`
   - valide `skin`, `color` (9 teintes), `lang`, `edits` (`themeEdits.isValidEdits`) ;
   - `themeLibrary.findTheme / findSkin` ; `languageLibrary.translator(lang)` ;
   - `previewService.buildPreview(...)`.
3. **`buildPreview`** (cœur du calcul) :
   1. applique les modifications non enregistrées **au texte** du fichier (`applyEdits`)
      puis le relit (`parseIni`) — ce qui est affiché = ce qui sera enregistré ;
   2. `createSectionResolver(thème, BaseTheme)` : sections + chaîne `Inherits` ;
   3. `buildColorTable` : `[Colors]` + ColorDark/Light/Lightest (teinte) + couleurs joueurs ;
   4. pour **chaque écran** de `SCREEN_SECTIONS` : fond (`readScreenBackground`) puis
      scène (`SCENE_BUILDERS[écran](context)`) ; chaque image reçoit son URL
      `/api/themes/…/textures/…` (ou est retirée avec un **avertissement**) ;
   5. renvoie palette, couleurs, `screens`, `warnings`, `version` (date du fichier).
4. **Navigateur** : `previewCanvas.drawPreview` → `sceneRenderer.drawScene` charge les
   images, les teinte (`texturePixels.processPixels`), dessine reflets et textes (police
   Noto Sans via `FontFace`) ; `previewInfo` affiche palette et avertissements,
   `typographyInfo` le résumé des polices.

---

## 3. API

Toutes les réponses : `{ data }` ou `{ error: { code, message } }` (codes traduits côté
navigateur par la clé `errors.<CODE>`).

| Méthode + route                                                      | Contrôleur (`themesController`)    | Services utilisés                                        |
| -------------------------------------------------------------------- | ---------------------------------- | -------------------------------------------------------- |
| `GET  /api/health`                                                   | `healthController.getHealth`       | —                                                        |
| `GET  /api/languages`                                                | `languages`                        | languageLibrary                                          |
| `GET  /api/themes`                                                   | `list` (relit les dossiers)        | themeLibrary                                             |
| `GET  /api/themes/:theme/preview?skin&color&lang`                    | `preview`                          | themeLibrary, languageLibrary, gameFonts, previewService |
| `POST /api/themes/:theme/preview`                                    | `preview` (+ `edits`, `skinEdits`) | idem                                                     |
| `PUT  /api/themes/:theme`                                            | `save`                             | themeWriter                                              |
| `POST /api/themes/:theme/copies`                                     | `saveAs` (« Enregistrer sous »)    | themeWriter                                              |
| `GET  /api/themes/:theme/colors`                                     | `colors` (signature de couleurs)   | themeLibrary, parsers/colorSet                           |
| `GET  /api/color-sets`                                               | `colorSetsController.list`         | colorSets                                                |
| `PUT  /api/color-sets/:name`                                         | `colorSetsController.save`         | colorSets (COLOR_SETS_DIR, BACKUP_DIR)                   |
| `DELETE /api/color-sets/:name`                                       | `colorSetsController.remove`       | colorSets                                                |
| `GET  /api/themes/:theme/skins/:skin/backgrounds?kind=screen\|popup` | `backgrounds`                      | themeLibrary.listBackgrounds                             |
| `GET  /api/themes/:theme/skins/:skin/textures/:texture[?file=]`      | `texture`                          | themeLibrary.locateTexture                               |

Statiques : `/` → `public/`, `/vendor/bootstrap` → `node_modules/bootstrap/dist` (pas de CDN).

---

## 4. Serveur — fichier par fichier

### Démarrage, configuration, sécurité

| Fichier                              | Rôle                                                                                                                                                                                          |
| ------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/server.js`                      | Lit la config, crée l'app, écoute.                                                                                                                                                            |
| `src/app.js`                         | `createApp(config, deps)` : instancie les services, middlewares, `/api`, statiques, erreurs.                                                                                                  |
| `src/config/index.js`                | **Seul lecteur de `process.env`**. PORT, HOST (local obligatoire), USDX_DIR, THEMES_DIR, BACKUP_DIR, COLOR_SETS_DIR, ALLOWED_HOSTS → `themeDirs`, `fontsDir`, `languagesDir`, `colorSetsDir`. |
| `src/middlewares/securityHeaders.js` | En-têtes dont la **CSP stricte**.                                                                                                                                                             |
| `src/middlewares/requestGuard.js`    | Host autorisé (anti DNS rebinding) ; `/api` appelée par la page seulement (anti CSRF, en-tête `x-uswtm-request`).                                                                             |
| `src/utils/safePath.js`              | `resolveInside(racine, chemin)` : refuse toute sortie du dossier autorisé.                                                                                                                    |
| `src/utils/fileWrite.js`             | `isSafeFileName` (noms de thème / jeu de couleurs), `writeAtomic`, `backupStamp` (dossiers datés de BACKUP_DIR).                                                                              |

### Contrôleurs et routes

| Fichier                                  | Rôle                                                                |
| ---------------------------------------- | ------------------------------------------------------------------- |
| `src/routes/api.js`                      | Table URL → méthode du contrôleur (aucune logique).                 |
| `src/controllers/themesController.js`    | Validation des paramètres, 404 thème / skin, appels services.       |
| `src/controllers/healthController.js`    | Version de l'application (menu « À propos »).                       |
| `src/controllers/colorSetsController.js` | Bibliothèque des jeux de couleurs : lister, enregistrer, supprimer. |

### Services (accès disque)

| Fichier                       | Rôle                                                                                                                                                                                                                         |
| ----------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `services/themeLibrary.js`    | Recherche des thèmes (`.ini` à la racine) et skins (sous-dossiers) dans THEMES_DIR puis USDX_DIR\themes ; cache ; `locateTexture` (chemins `../Modern/…` résolus dans les deux dossiers) ; `listBackgrounds` pour l'éditeur. |
| `services/languageLibrary.js` | `languages/*.ini` → liste + traducteur (complété par English).                                                                                                                                                               |
| `services/gameFonts.js`       | `fonts/fonts.ini` → noms des polices (index = valeur `Font`).                                                                                                                                                                |
| `services/previewService.js`  | `buildPreview` : assemble palette, fonds et scènes de tous les écrans, URLs des textures, avertissements.                                                                                                                    |
| `services/themeWriter.js`     | `save` / `saveAs` : THEMES_DIR uniquement, sauvegarde datée (BACKUP_DIR), écriture atomique, conflit 409, copie des skins.                                                                                                   |
| `services/colorSets.js`       | Bibliothèque des jeux de couleurs : un `<Nom>.ini` par jeu dans COLOR_SETS_DIR ; noms vérifiés, écriture atomique, copie dans BACKUP_DIR avant remplacement ou suppression.                                                  |

### Parsers (fonctions pures, logique USDX)

| Fichier                       | Équivalent USDX                | Rôle                                                                                                                     |
| ----------------------------- | ------------------------------ | ------------------------------------------------------------------------------------------------------------------------ |
| `parsers/textEncoding.js`     | —                              | Détecte UTF-8 / UTF-8 BOM / Windows-1252 ; réécrit dans le même.                                                         |
| `parsers/iniFile.js`          | `TMemIniFile`                  | INI insensible à la casse, commentaires `;` `#`, ordre conservé.                                                         |
| `parsers/pascalValues.js`     | `StrToInt`, `StrToFloat`…      | Conversions avec valeur par défaut, comme Pascal.                                                                        |
| `parsers/themeHeader.js`      | `[Theme]`                      | Name, BaseTheme, Creator, US_Version (`USD 110`), DefaultSkin.                                                           |
| `parsers/skinFile.js`         | `USkins.pas`                   | `[Skin]` + `[Textures]`, 9 teintes (`SKIN_COLOR_NAMES`).                                                                 |
| `parsers/sectionResolver.js`  | `TTheme.GetSectionList`        | Thème → BaseTheme, `Inherits` (10 niveaux), `Enabled`.                                                                   |
| `parsers/colorTable.js`       | `LoadColors`, `GetSystemColor` | Couleurs nommées, teinte, couleurs joueurs P1…P6 ; `COMPUTED_COLOR_NAMES`.                                               |
| `parsers/colorSet.js`         | `[Colors]`                     | Signature de couleurs d'un thème (ce qu'il change par rapport à sa base) ; lecture / écriture d'un fichier de jeu.       |
| `parsers/languageFile.js`     | `ULanguage.pas`                | Clés `SING_…` → textes.                                                                                                  |
| `parsers/fontsFile.js`        | `fonts.ini`                    | Liste des polices.                                                                                                       |
| `parsers/themeWarning.js`     | —                              | Format commun des avertissements `{ code, message, params }`.                                                            |
| `parsers/screenBackground.js` | `ThemeLoadBackground`          | `SCREEN_SECTIONS` (écran → préfixe) et fond `[<Écran>Background]`.                                                       |
| `parsers/menuElements.js`     | `ThemeLoadStatic/Text/Button`  | Lit Static, Text, Button en objets JS (couleurs résolues).                                                               |
| `parsers/drawList.js`         | `TStatic/TText/TButton.Draw`   | Objets → **primitives** (image, texte, rectangle), boutons fondus, reflets.                                              |
| `parsers/themeEdits.js`       | —                              | Validation des modifications ; `applyEdits` sur le **texte** (lignes, ordre, CRLF conservés ; section héritée recopiée). |

### Écrans (`src/parsers/screens/`)

| Id (`data-screen`) | Fichier            | Sections du thème             | Particularités                                                                                        |
| ------------------ | ------------------ | ----------------------------- | ----------------------------------------------------------------------------------------------------- |
| `loading`          | `loadingScreen.js` | `Loading…`                    | Barres à 50 % (`PREVIEW_PROGRESS`).                                                                   |
| `main`             | `mainScreen.js`    | `Main…`                       | 9 boutons, premier sélectionné, description du bouton.                                                |
| `options`          | `optionsScreen.js` | `Options…`                    | 12 boutons ; texte ajouté comme `AddButtonChecked`.                                                   |
| `song`             | `songScreen.js`    | `SongRoulette…`               | 5 pochettes, chanson d'exemple (`SAMPLE_SONG`), retour à la ligne.                                    |
| `search`           | `searchPopup.js`   | `SongJumpto…`                 | Fenêtre Recherche (touche J) par-dessus le choix des chansons.                                        |
| `sing`             | `singScreen.js`    | `Sing…`                       | 1 joueur, paroles (`SAMPLE_LINE`), notes, score.                                                      |
| `score`            | `scoreScreen.js`   | `Score…`                      | Fin d'animation (`SAMPLE_SCORES`, `ratingFor`).                                                       |
| `quit`             | `quitPopup.js`     | `CheckPopup…` (+ fond `Main`) | Voile, Oui / Non, « Non » sélectionné ; `backdropPrimitives` et `underlying` réutilisés par `search`. |

**Ajouter un écran** : un fichier dans `screens/`, une entrée dans `SCREEN_SECTIONS`
(`screenBackground.js`) et `SCENE_BUILDERS` (`previewService.js`), un onglet `data-screen`
dans `index.html`, ses clés dans `public/locales/*.json`, ses tests dans
`test/parsers/screens/screens.test.js`.

---

## 5. Navigateur — fichier par fichier (`public/`)

| Fichier                  | Rôle                                                                                                                          |
| ------------------------ | ----------------------------------------------------------------------------------------------------------------------------- |
| `index.html`             | Menus Fichier / Thème / Paramètres, barre teinte + langue, écrans / popups, aperçu, panneau, barre d'état, fenêtres.          |
| `css/app.css`            | Tous les styles (aucun style en ligne : CSP).                                                                                 |
| `js/main.js`             | **Assemblage** : chargement, aperçu, menus, Nouveau / Ouvrir / Enregistrer (sous), glisser + grille, barre d'état.            |
| `js/api.js`              | **Tous les `fetch`**, `ApiError`, en-tête anti-CSRF.                                                                          |
| `js/themeSelectors.js`   | Thème et skin (fenêtre Ouvrir, appliqués par « Ouvrir »), teinte (9), langue du jeu.                                          |
| `js/screenTabs.js`       | Écrans en deux groupes Écrans / Popups, un seul écran actif (clavier compris).                                                |
| `js/themePanel.js`       | Panneau du menu Thème (offcanvas sans voile) : couleurs, polices du jeu, police de tout le thème.                             |
| `js/colorPanel.js`       | Panneau Couleurs : « Partir de… » (jeu ou thème, différences), brouillon Appliquer / Annuler, enregistrer / supprimer un jeu. |
| `js/colorSets.js`        | Pur : différences par nom entre les couleurs du thème et un jeu (`colorChanges`, `toColorEdits`).                             |
| `js/zoom.js`             | Pur : paliers de zoom, Ajuster, défilement autour de la souris, souris → coordonnées du thème.                                |
| `js/viewport.js`         | Zone centrale : taille du canvas selon le zoom et la densité d'écran, Ctrl + molette, grille à la même taille.                |
| `js/grid.js`             | Grille : magnétisme (`snapDrag`, pur), lignes selon le zoom (`gridPlan`, pur), dessin sur son propre canvas.                  |
| `js/settings.js`         | Pur : réglages de la grille (`localStorage`), valeurs invalides → défauts.                                                    |
| `js/previewCanvas.js`    | Constantes 800×600 → 1024×768, fond + appel du rendu.                                                                         |
| `js/sceneRenderer.js`    | Dessin des primitives : images, reflets, textes (métriques Noto Sans, styles 0-3), zones cliquables (`HitBox`).               |
| `js/texturePixels.js`    | Pur : types `plain`, `transparent`, `colorized` (teinte remplacée, comme `ColorizeImage`).                                    |
| `js/editState.js`        | Pur : modifications en attente, conversions couleur, texte cliqué (`hitAt`), onglets par type d'élément.                      |
| `js/editPanel.js`        | Panneau d'édition : réglages de l'élément sélectionné seul, onglets Style / Texte / Organiser (blocs `data-for`).             |
| `js/tabs.js`             | Onglets ARIA génériques (clavier, onglets désactivés sautés) : écrans et panneau d'édition.                                   |
| `js/previewInfo.js`      | Palette, liste des avertissements et compteur de la barre d'état.                                                             |
| `js/typographyInfo.js`   | Résumé des polices utilisées par l'écran.                                                                                     |
| `js/appMenu.js`          | Menu Paramètres : langue de l'interface, boîte « À propos ».                                                                  |
| `js/i18n.js`             | i18n côté DOM (`t`, `data-i18n`, changement de langue).                                                                       |
| `js/i18nCore.js`         | Pur : choix de la langue, recherche de clé, interpolation.                                                                    |
| `locales/en.json`        | Textes d'interface, **référence**.                                                                                            |
| `locales/fr.json`        | Traduction française (même jeu de clés, vérifié par test).                                                                    |
| `fonts/NotoSans-*.woff2` | Police du jeu (latin), licence OFL.                                                                                           |

---

## 6. Tests (`test/`, miroir de `src/`)

| Dossier             | Contenu                                                                                                                                              |
| ------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| `test/parsers/`     | Un fichier par parser + `screens/screens.test.js` (tous les écrans).                                                                                 |
| `test/services/`    | `themeLibrary`, `previewService`, `themeWriter`, `colorSets` (dossier temporaire `mkdtemp`).                                                         |
| `test/controllers/` | API par HTTP réel : `themesController`, `themeSave`, `colorSets`.                                                                                    |
| `test/middlewares/` | En-têtes de sécurité, garde des requêtes.                                                                                                            |
| `test/public/`      | Modules purs du navigateur (i18nCore, texturePixels, editState, typographyInfo, zoom, grid, settings, colorSets) + cohérence des fichiers de langue. |
| `test/helpers/`     | Démarrage de l'app, client HTTP, dossiers de thèmes temporaires, contexte de thème.                                                                  |
| `test/fixtures/`    | Extraits : `themes/Modern` (Blue), `themes/NouvelAn` (2026), `languages/English.ini` et `French.ini`.                                                |

---

## 7. Où modifier quoi

| Je veux…                                   | Fichier(s)                                                              |
| ------------------------------------------ | ----------------------------------------------------------------------- |
| corriger la lecture d'une clé USDX         | `parsers/menuElements.js` ou `parsers/screens/<écran>.js`               |
| corriger un dessin (reflet, teinte, texte) | `parsers/drawList.js` (calcul) ou `public/js/sceneRenderer.js` (dessin) |
| corriger une couleur                       | `parsers/colorTable.js`                                                 |
| un nouvel avertissement                    | `themeWarning(code, …)` + clé `warnings.<CODE>` dans les locales        |
| une nouvelle propriété éditable            | `themeEdits.js` (règle) + `editState.TEXT_PROPERTIES` + `editPanel.js`  |
| une nouvelle route                         | `routes/api.js` → contrôleur → service, + `public/js/api.js`            |
| une nouvelle variable `.env`               | `config/index.js` uniquement (+ `.env.example`)                         |
| un texte d'interface                       | `public/locales/en.json` **et** `fr.json`                               |

---

## 8. Garde-fous à connaître

- **Écriture** : `themeWriter.js` uniquement dans THEMES_DIR (+ BACKUP_DIR) ; `colorSets.js`
  uniquement dans COLOR_SETS_DIR (+ BACKUP_DIR) ; polices : `gameFonts.js` (FONTS_DIR).
  Le jeu (USDX_DIR) n'est jamais modifié ; un thème du jeu s'édite via « Enregistrer sous ».
- **Chemins** reçus du navigateur : `resolveInside` avant tout accès disque ; `?file=` d'une
  texture validé par les mêmes règles que l'enregistrement (`isValidSkinEdits`).
- **Conflits** : `version` / `skinVersion` (date du fichier) renvoyées à l'enregistrement → 409.
- **Erreurs** : thème illisible = avertissement, jamais un plantage ; erreur imprévue =
  500 sans détail, journalisée par `app.js`.
