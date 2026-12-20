# Gestionnaire d'images, étape 3 : supprimer les images inutilisées — plan d'implémentation

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** dans la fenêtre « Images du thème » (mode gestion), supprimer une image inutilisée,
ou toutes les inutilisées d'un coup, avec copie dans `BACKUP_DIR` et retrait des lignes
`[Textures]` qui la nommaient.

**Architecture:** un parser pur retire les lignes `[Textures]` qui nomment un fichier ; un
nouveau service `imageActions.js` vérifie tout (image inutilisée, aucun autre thème ne s'en
sert, skins inchangés sur le disque), sauvegarde, réécrit les skins puis supprime les images ;
une route `POST …/images/delete` ; la fenêtre gagne « Supprimer » et « Supprimer les
inutilisées (N) » avec une confirmation dans son pied (pas de seconde fenêtre).

**Tech Stack:** Node ≥ 22.9, Express 5, `node:test`, Bootstrap 5, modules ES sans build.

**Spec:** `docs/superpowers/specs/2026-12-20-gestionnaire-images-design.md` (étape 3, « Règles
des actions qui écrivent sur le disque »).

## Global Constraints

- Lecture seule dans `USDX_DIR` ; écritures seulement dans le dossier de travail
  (`THEMES_DIR`), chaque fichier modifié ou supprimé d'abord copié dans `BACKUP_DIR/<date>/…`.
- **Pas de test ni de vérification qui écrive dans le vrai `THEMES_DIR`** (CLAUDE.md, règle 1) :
  tests sur `fs.mkdtemp`, vérification dans le navigateur sur une copie (tâche 5).
- Tout nom de fichier reçu du navigateur : `isValidImageFile`, sans `/`, puis `resolveInside`.
- Supprimer : **seulement une image inutilisée** ; refus si un autre thème s'en sert
  (`../<dossier>/<fichier>`), avec la liste des thèmes ; refus si un skin a changé sur le disque.
- Sans modification en attente (sinon boutons grisés avec l'explication).
- CSP stricte, i18n `en` + `fr`, parsers purs testés, `npm run lint` et `npm test` verts.

## Décisions de ce plan (à valider par Davo)

1. **Liste des textures chargées par le jeu : vérifiée, inchangée.** Les 44 noms que le code
   d'USDX demande au skin (`GetTextureFileName('…')`, dépôt USDX du 2026-12-20) sont exactement
   ceux de `CODE_TEXTURES`. Les clés de texture lues par `UThemes.pas` (`Tex`, `DTex`, `TexSBG`,
   `FadeTex`, `First/Second/ThirdTexture`) sont toutes reconnues. `LyricIcon_P1` n'est demandée
   par rien : c'est un reste du thème Deluxe. Seul le commentaire de la liste est mis à jour.
2. **Suppression dans le mode gestion seulement** (pas depuis un champ image : on y a presque
   toujours des modifications en attente).
3. **Une image, ou toutes les inutilisées d'un coup** : bouton « Supprimer » pour l'image
   sélectionnée, et « Supprimer les inutilisées (N) » quand le filtre Inutilisées est actif.
   Tout est vérifié avant la première écriture : une seule image refusée, rien n'est supprimé.
4. **Confirmation dans le pied de la fenêtre** (« Supprimer 3 images ? Une copie est gardée
   dans le dossier de sauvegarde. [Supprimer] [Annuler] »), pas de seconde fenêtre (deux
   fenêtres Bootstrap à la fois se gênent).
5. **Modifications en attente** : boutons grisés, avec « Enregistrez ou abandonnez d'abord vos
   modifications ». Le rapport doit porter sur la version enregistrée, celle qu'on modifie.

## Review Focus

1. Image nommée par une ligne `[Textures]` d'un **autre skin** du thème que rien ne demande :
   la ligne est retirée de ce skin aussi, le skin affiché n'est pas le seul réécrit.
2. Image dont le nom diffère en **casse** de la ligne du skin (`[BG-main]X.JPG` / disque
   `[bg-main]x.jpg`) : la ligne est bien retirée.
3. Image utilisée par **un autre thème** du dossier de travail (`../Champagne/[main]a.png`,
   ou `..\Champagne\…`) : refus 409, liste des thèmes, rien de touché.
4. **Skin modifié ailleurs** depuis la lecture des thèmes : refus 409, aucun fichier supprimé.
5. Lot de 3 images dont **une est utilisée** : refus, les deux autres restent sur le disque.

---

### Task 1: retirer les lignes `[Textures]` qui nomment un fichier (parser pur)

**Files:**

- Modify: `src/parsers/imageUsage.js` (exporter `pathKey`)
- Modify: `src/parsers/themeEdits.js`
- Modify: `src/parsers/textureUsage.js` (commentaire de `CODE_TEXTURES` seulement)
- Test: `test/parsers/themeEdits.test.js`

**Interfaces:**

- Produces: `export function pathKey(value: string): string` (imageUsage.js, inchangée, exportée).
- Produces: `export function removeTextureFiles(text: string, files: ReadonlySet<string>):
  { text: string, removed: string[] }` (themeEdits.js) — `files` : clés `pathKey` ; retire de
  **toutes** les sections `[Textures]` (nom comparé sans casse) chaque ligne dont la valeur a
  sa `pathKey` dans `files` ; `removed` = noms de texture retirés, dans l'ordre du fichier.
  Fins de ligne, commentaires, encodage et autres sections intacts ; texte inchangé si rien.

- [ ] **Step 1: tests** (`describe('removeTextureFiles')`) :
  - `'retire la ligne et garde le reste'` : `"[Skin]\r\nName = S\r\n[Textures]\r\n; fonds\r\nMainBG = [bg-main]a.jpg\r\nOldBG = old.png\r\n"`, `new Set(['old.png'])` → texte sans `OldBG`, `\r\n` gardés, `removed` = `['OldBG']`.
  - `'casse et barres obliques'` : ligne `Old = .\\[BG-main]X.JPG`, clé `'[bg-main]x.jpg'` → retirée.
  - `'plusieurs lignes, plusieurs blocs [Textures]'` : deux lignes du même fichier dans deux blocs → deux retirées.
  - `'rien à retirer : texte identique'` : `strictEqual` sur le texte.
  - `'ne touche pas aux autres sections'` : `[Skin] Old = old.png` gardée.
- [ ] **Step 2:** `node --test test/parsers/themeEdits.test.js` → Expected: FAIL (`removeTextureFiles` absente).
- [ ] **Step 3:** implémenter (réutiliser `findBlocks` / `isEntryLine` du fichier) ; exporter `pathKey` ;
      commentaire de `CODE_TEXTURES` : « vérifié le 2026-12-20 : les 44 noms littéraux de
      `GetTextureFileName` du dépôt USDX ».
- [ ] **Step 4:** même commande → Expected: PASS ; `npm run lint` propre.

### Task 2: service `imageActions.deleteImages`

**Files:**

- Create: `src/services/imageActions.js`
- Modify: `src/services/themeWriter.js` (`ThemeWriteError` : 4ᵉ paramètre `params = {}`)
- Test: `test/services/imageActions.test.js`

**Interfaces:**

- Consumes: `removeTextureFiles`, `pathKey` (tâche 1) ; `themeImages.report` ;
  `library` (`list`, `load`, `findTheme`) ; `backupStamp`, `writeAtomic`, `resolveInside`,
  `isValidImageFile`, `decodeText` / `encodeText`.
- Produces: `createImageActions({ library, themeImages, backupDir, now? }) → { deleteImages(theme:
  ThemeEntry, files: string[]): Promise<{ deleted: string[], removedTextures: { skin: string,
  texture: string }[] }> }`.
- Produces: `new ThemeWriteError(code, status, message, params?)` ; `params:
  Record<string, string | number>` (défaut `{}`).

Ordre (tout est vérifié avant la première écriture) :

1. `theme.isWritable` sinon 403 `THEME_READ_ONLY` ; thème sans skin : 404 `IMAGE_NOT_FOUND`.
2. `files` : tableau de 1 à 500 chaînes, chacune `isValidImageFile`, sans `/` ni `\`, et
   `resolveInside(dossier du skin, nom)` non nul — sinon 400 `INVALID_FILE_NAME`.
3. Rapport sur la **version enregistrée** : `themeImages.report(theme, theme.skins[0], {
   themeIni: theme.ini, baseIni, skin: theme.skins[0].skin, baseFolder })` (baseIni et
   baseFolder comme dans le contrôleur). Chaque fichier doit être une image du groupe `theme`
   (comparaison `pathKey`) sinon 404 `IMAGE_NOT_FOUND` (`params.file`), et sans usage sinon 409
   `IMAGE_IN_USE` (`params.file`).
4. Autres thèmes (`library.list()` sauf celui-ci) : un skin dont une valeur de `[Textures]` a
   pour `pathKey` `../<dossier>/<fichier>` → 409 `IMAGE_USED_BY_OTHER_THEME`,
   `params.themes` = noms triés joints par « , ».
5. Skins à réécrire (ceux où `removeTextureFiles` retire quelque chose) : `stat().mtimeMs`
   égal à `entry.mtimeMs` sinon 409 `THEME_CHANGED_ON_DISK` ; nouveau contenu encodé comme lu.
6. Écritures : copie de chaque image et de chaque skin réécrit dans
   `BACKUP_DIR/<date>/<dossier du thème>/` ; skins écrits (`writeAtomic`) ; images supprimées
   (`rm`) ; `library.load()`.

- [ ] **Step 1: tests** (copie temporaire des fixtures comme `themeWriter.test.js`, `now` fixe) :
  - `'supprime une image inutilisée, copie gardée, ligne du skin retirée'` : fichier absent,
    présent dans `BACKUP_DIR/<date>/<dossier>/`, ligne `[Textures]` retirée du skin (et copie
    du skin dans la sauvegarde), résultat `{ deleted, removedTextures }`.
  - `'ligne d'un autre skin du thème retirée aussi'` (Review Focus 1).
  - `'casse différente entre skin et disque'` (Review Focus 2).
  - `'image utilisée : 409 IMAGE_IN_USE, rien touché'`.
  - `'utilisée par un autre thème : 409 avec la liste'` (`..\\Dossier\\x.png` dans l'autre skin) (Review Focus 3).
  - `'skin changé sur le disque : 409, image toujours là'` (`utimes` sur le skin) (Review Focus 4).
  - `'lot avec une image utilisée : rien supprimé'` (Review Focus 5).
  - `'thème du jeu : 403'` ; `'../Modern/x.png ou nom invalide : 400'` ; `'image absente : 404'`.
- [ ] **Step 2:** `node --test test/services/imageActions.test.js` → Expected: FAIL (module absent).
- [ ] **Step 3:** implémenter selon l'ordre ci-dessus.
- [ ] **Step 4:** même commande → Expected: PASS ; `npm test` → tout passe.

### Task 3: route, contrôleur, API du navigateur

**Files:**

- Modify: `src/controllers/themesController.js`, `src/routes/api.js`, `src/app.js`
- Modify: `public/js/api.js`, `public/locales/en.json`, `public/locales/fr.json`
- Test: `test/controllers/themesController.test.js`

**Interfaces:**

- Produces: `POST /api/themes/:theme/images/delete { files: string[] }` → `{ data: { deleted,
  removedTextures } }` ; erreurs `{ error: { code, message, params } }` (`sendError` et
  `runWrite` transmettent `params`).
- Produces (navigateur): `deleteThemeImages(theme: string, files: string[]):
  Promise<{ data: { deleted: string[], removedTextures: { skin: string, texture: string }[] } }>`.
- Produces: clés `errors.IMAGE_IN_USE`, `errors.IMAGE_USED_BY_OTHER_THEME` (« {themes} »),
  `errors.IMAGE_NOT_FOUND` (en/fr).

- [ ] **Step 1: tests** : `'POST images/delete : 200, fichier supprimé'` (sur une copie
      temporaire, comme les tests d'enregistrement) ; `'corps invalide (files absent, pas un
  tableau) : 400'` ; `'thème inconnu : 404'` ; `'erreur avec params : params renvoyés'` (409
      `IMAGE_USED_BY_OTHER_THEME`).
- [ ] **Step 2:** `node --test test/controllers/themesController.test.js` → Expected: FAIL (404 sur la route).
- [ ] **Step 3:** implémenter ; `createImageActions` construit dans `app.js` (même `themeImages`).
- [ ] **Step 4:** même commande → Expected: PASS ; `npm test` → tout passe (dont locales.test.js).

### Task 4: fenêtre — « Supprimer », « Supprimer les inutilisées (N) », confirmation

**Files:**

- Modify: `public/js/imagePicker.js`, `public/js/imagePickerModel.js`, `public/js/main.js`
- Modify: `public/index.html`, `public/css/app.css`, `public/locales/en.json`, `public/locales/fr.json`
- Test: `test/public/imagePickerModel.test.js`

**Interfaces:**

- Produces: `export function deletableFiles({ images, selected, filter }): string[]`
  (imagePickerModel.js) — images du groupe `theme` sans usage : `[selected]` si l'image
  sélectionnée en est une ; pour le bouton « toutes » (`selected = null`, `filter = 'unused'`),
  toutes celles du filtre, dans l'ordre affiché ; sinon `[]`.
- Produces: `ManageRequest` gagne `deleteState: 'ok' | 'readOnly' | 'unsaved'` et
  `onDelete: (files: string[]) => Promise<void>` (rejette en cas d'erreur, message affiché par
  la fenêtre dans `#image-picker-details`).

- [ ] **Step 1: tests** `deletableFiles` : image utilisée → `[]` ; image inutilisée
      sélectionnée → `[valeur]` ; image du groupe `base` → `[]` ; « toutes » avec filtre Inutilisées → les
      N valeurs ; filtre Toutes et `selected = null` → `[]`.
- [ ] **Step 2:** `node --test test/public/imagePickerModel.test.js` → Expected: FAIL.
- [ ] **Step 3:** implémenter :
  - pied de la fenêtre (mode gestion seulement) : `#image-picker-delete` (« Supprimer »),
    `#image-picker-delete-all` (« Supprimer les inutilisées ({n}) », filtre Inutilisées) ;
    grisés si `deleteState !== 'ok'`, `title` = `imagePicker.deleteReadOnly` ou
    `imagePicker.deleteUnsaved` ;
  - clic : bande de confirmation `#image-picker-confirm` (« Supprimer {n} image(s) ? Une copie
    est gardée dans le dossier de sauvegarde. », [Supprimer] [Annuler]) ; Supprimer →
    `await onDelete(files)`, puis rapport redemandé (`fetchReport`), sélection vidée, filtre gardé ;
  - main.js : `deleteState` = `readOnly` si `!preview.isWritable`, `unsaved` si
    `session.isDirty()`, sinon `ok` ; `onDelete` = `deleteThemeImages`, message d'état
    « {n} image(s) supprimée(s) ; copie dans le dossier de sauvegarde », puis
    `loadPreview(selectors.current())` (nouvelles versions des skins pour Enregistrer).
- [ ] **Step 4:** même commande → Expected: PASS ; `npm run lint` et `npm test` verts.

### Task 5: documentation et vérification dans le navigateur (sur une copie)

**Files:**

- Modify: `PLAN.md` (§ 8 undecies : étape 3 ✓ et son texte ; nombre de tests), `README.md`, `README-fr.md`
- Modify (non versionné): `.claude/launch.json` (configuration `uswtm-sandbox`)

- [ ] **Step 1:** documentation ; `npx biome format --write PLAN.md README.md README-fr.md`.
- [ ] **Step 2:** bac à sable dans le dossier temporaire : copie de `Champagne.ini` et
      `Champagne/` (lecture seule du dossier de travail), fichier d'environnement avec `PORT=3002`,
      `THEMES_DIR` et `BACKUP_DIR` vers ce bac à sable ; configuration `uswtm-sandbox` :
      `node --env-file-if-exists=.env --env-file=<bac à sable>/sandbox.env src/server.js` (le second
      fichier l'emporte).
- [ ] **Step 3:** vérifier sur le port 3002 : Images du thème → Inutilisées → supprimer une
      image (fichier dans la sauvegarde du bac à sable, ligne retirée, aucun avertissement),
      puis « Supprimer les inutilisées » ; boutons grisés avec une modification en attente.
      Arrêter le serveur, remettre la vue.
- [ ] **Step 4:** `npm run lint` et `npm test` → Expected: tout passe.
