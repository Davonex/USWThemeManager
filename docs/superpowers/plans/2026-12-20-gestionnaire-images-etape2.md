# Gestionnaire d'images, étape 2 (mode gestion) : plan d'implémentation

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal :** la fenêtre « Images du thème » s'ouvre aussi depuis le menu Thème pour **gérer** les
images : utilisées ou non, doublons, manquantes (remplace « Vérifier les images… ») ; l'import
ne crée plus de doublon.

**Architecture :** un service lit les fichiers image d'un dossier (taille, dimensions,
empreinte SHA-256, en cache) ; un parser pur croise ces fichiers avec les skins du thème et les
usages de textures (`textureUsage.js`) ; une route renvoie ce rapport, modifications en attente
comprises. Côté navigateur, `imagePicker.js` gagne un mode « gestion » et affiche des badges
(utilisée / inutilisée / doublon) dans les deux modes.

**Tech Stack :** Node ≥ 22.9 (`node:crypto`, `node:fs/promises`), Express 5, Bootstrap 5,
modules ES natifs, `node:test`, Biome.

**Spec :** `docs/superpowers/specs/2026-12-20-gestionnaire-images-design.md` (étape 2).

## Global Constraints

- Lecture seule : cette étape n'écrit aucune image ni aucun skin (sauf l'import existant).
- Aucune nouvelle dépendance npm : empreinte par `node:crypto` (SHA-256), dimensions par
  `readImageInfo` (`parsers/imageFile.js`).
- Parsers purs, sans accès disque ; tout chemin venu du navigateur passe par `resolveInside`.
- CSP stricte, i18n `en` (référence) + `fr`, appels du navigateur par `public/js/api.js`.
- Réponses `{ data }` / `{ error: { code, message } }`.
- `npm run lint` et `npm test` verts. Commit à la fin seulement, sur accord de Davo.

## Décisions de ce plan (à valider par Davo)

1. **Import d'une image déjà présente** (même contenu, autre nom, dans le dossier du thème) :
   l'image existante est **réutilisée automatiquement**, sans nouvelle copie, avec un message
   « Cette image est déjà dans le thème : <nom>. Elle est utilisée telle quelle. ». La
   conception disait « proposer » : réutiliser sans question évite tout doublon et ne perd
   rien (le contenu est identique).
2. **Badges aussi en mode choix** : sous chaque vignette, « Menu principal, Score »,
   « Inutilisée » ou « Doublon de … », chargés après l'ouverture (la grille ne les attend pas).
   C'est ce qui répond à « on ne sait pas quelle image choisir ».
3. **Filtres du mode gestion** : Toutes / Inutilisées / Doublons, avec recherche par nom.
4. **Doublons** : même contenu (SHA-256) dans le dossier du thème ; une image du thème
   identique à une image de Modern est aussi marquée « Doublon de ../Modern/… ». Parmi des
   copies, celle qui est gardée comme référence est la première utilisée, sinon la première
   par ordre alphabétique.
5. **Utilisée** = un skin du thème la nomme sous une texture que le thème ou le jeu demande
   (`textureUses`). Nommée seulement par une texture que rien ne demande : « inutilisée »
   (« déclarée sans effet » en détail). Les images de Modern ne sont jamais marquées
   « inutilisée » (elles ne sont pas à nous).
6. Pas d'« Importer… » en mode gestion (il faut un élément à qui donner l'image).
   Sous-dossiers d'un thème : non parcourus (aucun thème connu n'en a).

## Review Focus

1. Casse différente entre le skin et le disque (`[BG-main]X.JPG` dans le skin,
   `[bg-main]x.jpg` sur le disque) : l'image est « utilisée », pas « inutilisée » + manquante.
2. Thème à plusieurs skins (Blue Sensation, 4 skins) : une image utilisée par un seul skin
   est utilisée ; le détail nomme le skin.
3. Modification en attente qui change une image : l'ancienne devient « inutilisée », la
   nouvelle « utilisée », sans enregistrer.
4. Thème du jeu ouvert (Modern) ou thème sans BaseTheme : pas de groupe de base, aucune
   erreur ; un fichier illisible (0 octet, faux PNG) est listé en 0 × 0, sans erreur 500.
5. Dossier de 250 images (Modern) : la seconde ouverture ne relit pas les fichiers (cache par
   chemin, taille et date de modification).

---

### Task 1 : lecture des fichiers image d'un dossier (`services/imageFiles.js`)

**Files :** Create `src/services/imageFiles.js`, `test/services/imageFiles.test.js`.

**Interfaces :**

- Produces :
  - `/** @typedef {{ name: string, size: number, width: number, height: number, hash: string }} ImageFileInfo */`
  - `createImageFiles() → { list(dir: string): Promise<ImageFileInfo[]>, hashOf(bytes: Uint8Array): string }`
  - `list` : fichiers du dossier (pas les sous-dossiers) dont le nom finit par `.png`, `.jpg`,
    `.jpeg` (casse ignorée), triés par `localeCompare(…, 'en')` ; dossier absent → `[]`.
    `hash` = SHA-256 hexadécimal du contenu ; `width`/`height` = `readImageInfo`, 0 si illisible.
    Cache par chemin absolu, invalidé si `size` ou `mtimeMs` change.

- [ ] **Step 1 : tests** (dossier `fs.mkdtemp`) :
  - `'liste les PNG et JPEG avec taille, dimensions et empreinte'` : un PNG 4×3 (octets
    construits dans le test, comme `test/parsers/imageFile.test.js`), un `.txt` ignoré, un
    sous-dossier ignoré → un seul élément, `width 4`, `height 3`, `hash` = `hashOf(octets)`,
    longueur 64.
  - `'fichier illisible : 0 × 0, sans erreur'` : `faux.png` contenant `abc` → `width 0`.
  - `'dossier absent : liste vide'`.
  - `'cache : contenu changé (taille différente) relu'` : réécrire le PNG avec 1 octet de
    plus → nouvelle empreinte.
- [ ] **Step 2 :** `node --test test/services/imageFiles.test.js` → échec (module absent).
- [ ] **Step 3 :** implémenter.
- [ ] **Step 4 :** même commande → tout passe.

### Task 2 : rapport des images (`parsers/imageUsage.js`)

**Files :** Create `src/parsers/imageUsage.js`, `test/parsers/imageUsage.test.js`.

**Interfaces :**

- Consumes : `ImageFileInfo` (Task 1), `TextureUse` et `textureUses` (`textureUsage.js`),
  `SkinFile` (`skinFile.js`).
- Produces :

  ```js
  /** @typedef {{ skin: string, texture: string, uses: TextureUse[] }} ImageUse */
  /** @typedef {{ skin: string, texture: string }} ImageDeclaration */
  /**
   * @typedef {object} ThemeImage
   * @property {string} value  Chemin comme dans un skin : « x.png » ou « ../Modern/x.png ».
   * @property {'theme' | 'base'} group
   * @property {string} folder  Dossier du thème ou du BaseTheme.
   * @property {number} size
   * @property {number} width
   * @property {number} height
   * @property {ImageUse[]} uses  Textures demandées qui nomment ce fichier.
   * @property {ImageDeclaration[]} unusedTextures  Textures qui le nomment sans être demandées.
   * @property {string | null} duplicateOf  `value` de l'image de référence au même contenu.
   */
  export function buildImageReport({ ownFolder, ownFiles, baseFolder, baseFiles, skins, uses })
  // ownFiles, baseFiles : ImageFileInfo[] ; baseFolder : '' si aucun ;
  // skins : { name: string, skin: SkinFile }[] ; uses : Map<string, TextureUse[]>
  // → ThemeImage[] : celles du thème (ordre des fichiers), puis celles de la base.
  ```
- Règles : comparaison des chemins casse ignorée, `\` lu comme `/`, `./` en tête retiré ;
  pour une texture répétée dans un skin, la première valeur compte (`textureFile`) ;
  doublons selon la décision 4 ; `duplicateOf` toujours null pour une image de la base.

- [ ] **Step 1 : tests** (objets construits dans le test, skins par `parseSkin(parseIni(…))`) :
  - `'image nommée par une texture demandée : utilisée, avec skin, texture et écrans'`.
  - `'image nommée seulement par une texture non demandée : inutilisée, déclaration gardée'`.
  - `'casse et barres obliques différentes entre skin et disque : même image'`.
  - `'deux skins : utilisée par un seul suffit'` (`uses[0].skin === 'flower'`).
  - `'doublons dans le thème : la copie utilisée sert de référence'` : `a.png` inutilisée et
    `b.png` utilisée, même `hash` → `a.duplicateOf === 'b.png'`, `b.duplicateOf === null`.
  - `'image du thème identique à une image de Modern : doublon de ../Modern/…'`.
  - `'sans BaseTheme : seulement les images du thème'`.
- [ ] **Step 2 :** `node --test test/parsers/imageUsage.test.js` → échec.
- [ ] **Step 3 :** implémenter.
- [ ] **Step 4 :** même commande → tout passe.

### Task 3 : service, route et fin de « Vérifier les images »

**Files :**

- Create `src/services/themeImages.js`, `test/services/themeImages.test.js`.
- Modify `src/services/themeLibrary.js` (`themeFolder`), `src/controllers/themesController.js`,
  `src/routes/api.js`, `src/app.js`, `public/js/api.js`, `test/controllers/themesController.test.js`.
- Delete `src/services/imageCheck.js`, `test/services/imageCheck.test.js` (ses cas passent
  dans `themeImages.test.js`).

**Interfaces :**

- Consumes : Tasks 1 et 2 ; `checkSkinImages`, `textureUses` ; `baseFolderOf` (contrôleur).
- Produces :
  - `library.themeFolder(folder: string): Promise<string | null>` : chemin absolu du dossier de
    thème de ce nom (casse ignorée), dossier de travail d'abord puis le jeu (même ordre que
    `listBackgrounds`, qui l'utilise désormais).
  - `/** @typedef {{ images: ThemeImage[], missing: { skin: string, images: ImageCheckItem[] }[] }} ImageReport */`
  - `createThemeImages({ library, imageFiles }) → { report(theme, skinEntry, { themeIni, baseIni, skin }): Promise<ImageReport> }`
    — `skin` : le skin `skinEntry` avec ses modifications en attente ; les autres skins du
    thème tels qu'enregistrés. `missing` : un bloc par skin qui a des images à signaler
    (même calcul que l'ancien `imageCheck`).
  - `POST /api/themes/:theme/skins/:skin/images { edits, skinEdits }` → `{ data: ImageReport }`
    (validation et lecture des modifications comme la route `icons`). Route
    `GET /api/themes/:theme/image-check` retirée.
  - `api.js` : `postThemeImages(theme, skin, edits, skinEdits)` et ses typedefs ;
    `getImageCheck` retiré.

- [ ] **Step 1 : tests du service** (`createThemeDirs`, fichiers ajoutés dans la copie du
      dossier de travail) : reprendre les quatre cas de `imageCheck.test.js` sur `report.missing` ;
      ajouter `'NouvelAn : image du dossier non nommée → inutilisée ; copie identique → doublon'` et
      `'modification en attente : la nouvelle image utilisée, l'ancienne inutilisée'`.
- [ ] **Step 2 : test de la route** dans `themesController.test.js` :
      `POST …/NouvelAn/skins/2026/images` → 200, `data.images` contient `[bg-main]2026.jpg` ;
      `skinEdits` invalides → 400 ; `GET …/image-check` → 404.
- [ ] **Step 3 :** `node --test test/services/themeImages.test.js test/controllers/themesController.test.js` → échec.
- [ ] **Step 4 :** implémenter, brancher dans `app.js` et `routes/api.js`, supprimer
      `imageCheck.js` et son test.
- [ ] **Step 5 :** même commande, puis `npm test` → tout passe.

### Task 4 : l'import réutilise une image identique

**Files :** Modify `src/services/themeWriter.js`, `src/app.js`, `public/js/api.js`,
`public/js/main.js`, `public/locales/en.json`, `fr.json`, `test/services/themeWriter.test.js`.

**Interfaces :**

- Consumes : `imageFiles` (Task 1), passé à `createThemeWriter({ …, imageFiles })`.
- Produces : les trois imports (`importBackground`, `importButtonImage`, `importIcon`)
  renvoient en plus `duplicateOf: string | null`. Contrôle placé dans `importImage` après le
  choix du nom (donc après le refus d'un JPEG pour un bouton) : fichier du dossier du skin au
  même contenu et à un autre nom → `{ value: <ce fichier>, reused: true, replaced: false,
  duplicateOf: <ce fichier> }`, rien n'est écrit.
- Navigateur : `duplicateOf` non nul → message `imageImport.duplicate`
  (« Cette image est déjà dans le thème : {file}. Elle est utilisée telle quelle. ») à la place
  de « importée » / « réutilisée » / « remplacée », pour les trois imports.

- [ ] **Step 1 : tests** (`themeWriter.test.js`) :
      `'import d'un fond déjà présent sous un autre nom : réutilisé, aucun fichier créé'`
      (liste du dossier inchangée, `duplicateOf === '[bg-main]2026.jpg'`) ; même chose pour
      `importButtonImage` avec un PNG ; `'même nom, même contenu : duplicateOf null'`.
- [ ] **Step 2 :** `node --test test/services/themeWriter.test.js` → échec.
- [ ] **Step 3 :** implémenter (serveur, messages, clés i18n).
- [ ] **Step 4 :** même commande, puis `npm test` → tout passe.

### Task 5 : modèle du mode gestion et des badges (navigateur, pur)

**Files :** Modify `public/js/imagePickerModel.js`, `test/public/imagePickerModel.test.js`.

**Interfaces :**

- Consumes : `ThemeImage` (typedef recopié dans `api.js`, Task 3) ; `pickerSections`.
- Produces :
  - `imageBadges(image: ThemeImage): Badge[]` avec
    `Badge = { kind: 'duplicate', of: string } | { kind: 'used', screens: string[] } | { kind: 'unused' }`
    — doublon d'abord ; puis `used` (écrans sans répétition, dans l'ordre) ou `unused`
    (jamais `unused` pour une image de la base).
  - `manageSections({ images, filter, query, themeName }): PickerSection[]` — `filter` :
    `'all' | 'unused' | 'duplicates'` ; « Doublons » montre les copies **et** leur référence ;
    rangement et recherche délégués à `pickerSections`.
  - `formatBytes(bytes: number, locale: string): string` (`Intl.NumberFormat`, unités `byte`,
    `kilobyte`, `megabyte`, une décimale au-delà de 1 Mo).

- [ ] **Step 1 : tests** : `'badges : doublon puis écrans'`, `'image de la base jamais
  inutilisée'`, `'filtre Inutilisées : seulement le thème'`, `'filtre Doublons : copies et
  référence'`, `'formatBytes : 412 ko, 1,2 Mo en français'`.
- [ ] **Step 2 :** `node --test test/public/imagePickerModel.test.js` → échec.
- [ ] **Step 3 :** implémenter.
- [ ] **Step 4 :** même commande → tout passe.

### Task 6 : mode gestion dans la fenêtre, badges, menu Thème

**Files :** Modify `public/js/imagePicker.js`, `public/js/main.js`, `public/index.html`,
`public/css/app.css`, `public/locales/en.json`, `fr.json`. Delete `public/js/imageCheck.js` et
le dialogue `#image-check-dialog` (`imageCheckText.js` reste : `describeUses`).

**Interfaces :**

- Consumes : Tasks 3 et 5.
- Produces :
  - `PickerRequest` gagne `loadReport: (() => Promise<ImageReport>) | null` ; nouveau
    `open({ mode: 'manage', themeName, imageUrl, loadReport })`.
  - Mode choix : la grille s'affiche tout de suite ; à l'arrivée du rapport (même requête
    toujours ouverte), les badges sont ajoutés sous les noms, sans redessiner la grille.
  - Mode gestion : titre « Images du thème — <thème> » ; filtres Toutes / Inutilisées /
    Doublons à la place de Cet écran / Toutes ; « Manquantes » en tête (par skin si plusieurs,
    « À corriger » puis « Sans effet », comme l'ancienne fenêtre) ; pas d'OK ni d'Importer ;
    bouton « Fermer ». Pied : nom · dimensions · poids, puis « Utilisée par : … »
    (`describeUses`, skin indiqué si le thème en a plusieurs), « Inutilisée » ou
    « Doublon de … ».
  - Menu Thème : `menu-image-check` devient `menu-theme-images`, « Images du thème… » ;
    clé `menu.themeImages` ; le rapport suit les modifications en attente (mêmes arguments
    que l'appel `getIcons`).

- [ ] **Step 1 :** implémenter ; `npm run lint`, `npm test` verts (dont `locales.test.js`).
- [ ] **Step 2 : vérification dans l'aperçu** (Champagne, Blue Sensation) : Thème → Images
      du thème… liste images inutilisées et doublons de Champagne ; filtre Inutilisées ;
      manquantes ; un fond changé sans enregistrer → l'ancien passe « Inutilisée » ; mode choix
      sur un bouton : badges affichés ; import d'une image déjà présente → message de
      réutilisation, aucun nouveau fichier. Recharger pour abandonner les essais.

### Task 7 : documentation

**Files :** Modify `PLAN.md` (§ 8 octies « Vérifier les images » → fenêtre Images du thème ;
§ 8 undecies : étape 2 ✓, texte de l'étape ; nombre de tests), `README.md`, `README-fr.md`.

- [ ] **Step 1 :** mettre à jour ; `npx biome format --write` sur les fichiers Markdown.
- [ ] **Step 2 :** `npm run lint` et `npm test` → verts.
