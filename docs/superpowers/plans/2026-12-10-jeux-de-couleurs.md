# Jeux de couleurs — plan d'implémentation

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal :** panneau Thème → Couleurs avec affichage unique, bibliothèque de jeux de couleurs
(fichiers `.ini`), reprise d'un jeu ou d'un autre thème par nom avec aperçu des
différences, brouillon Appliquer / Annuler.

**Architecture :** côté serveur, un parser pur (signature de couleurs d'un thème, lecture /
écriture d'un fichier de jeu), un service disque `colorSets` (dossier `COLOR_SETS_DIR`), un
contrôleur et 4 routes. Côté navigateur, un module pur (différences, comparaison) et un
module `colorPanel.js` qui gère la source, les différences, la bibliothèque et le brouillon ;
les couleurs passent toujours par la session d'édition existante (`{ Colors: { Nom: "R V B" } }`).

**Tech Stack :** Node ≥ 22.9, Express 5, ES modules natifs + JSDoc `// @ts-check`,
Bootstrap 5.3 (offcanvas, modals), `node:test`, Biome.

**Spec :** `docs/superpowers/specs/2026-12-10-jeux-de-couleurs-design.md`

## Global Constraints

- Réponses, commentaires et messages de commit en français ; Conventional Commits ; ligne
  `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- Aucun texte d'interface en dur : clés dans `public/locales/en.json` (référence) et `fr.json`.
- CSP stricte : pas de script ni de style en ligne, pas d'attribut `style=` / `onclick=`.
- Aucune nouvelle dépendance npm ; pas de framework ni de build.
- Jamais d'écriture dans `USDX_DIR` ni `THEMES_DIR` pendant le développement et les tests :
  dossiers temporaires (`mkdtemp`) seulement. Ne pas lire `.env`.
- Tout nom reçu du navigateur est vérifié (`resolveInside`) avant un accès disque.
- Fichier de jeu illisible ou ligne invalide : avertissement, jamais d'erreur serveur.
- Une tâche est terminée quand `npm run lint` et `npm test` passent.
- Branche `feat/jeux-de-couleurs` ; ne jamais `git push` sans accord.

## Review Focus

1. Casse des noms : un jeu contenant `white` appliqué à un thème qui a `White` → une seule
   couleur `White` modifiée (pas de doublon dans `[Colors]`), la casse du thème est gardée.
2. Brouillon non appliqué + fermeture du panneau (✕, Échap, autre entrée du menu Thème),
   Ouvrir / Nouveau / Relire / Ctrl+S : la question « Appliquer / Annuler » vient une seule
   fois, jamais deux fenêtres empilées ; Annuler remet aussi les couleurs déjà en attente
   **avant** l'ouverture du panneau, et ne touche pas aux autres modifications.
3. Fichier de jeu modifié à la main : BOM, fins de ligne CRLF, nom accentué, `ColorDark`,
   valeur `300 0 0`, section absente → avertissements, le reste du jeu est lu.
4. Noms de jeu hostiles : `../x`, `a/b`, `CON`, espace final, 200 caractères → 400, rien
   n'est écrit hors de `COLOR_SETS_DIR`.
5. Thème sans section `[Colors]` (il utilise celle de sa base) ou sans BaseTheme : signature
   vide / complète ; appliquer un jeu à un thème sans `[Colors]` donne un `[Colors]` complet
   (base recopiée puis modifiée, comportement existant de `applyEdits`).

---

### Task 1 : signature de couleurs et format des fichiers de jeu (parser pur)

**Files :**

- Create : `src/parsers/colorSet.js`
- Modify : `src/parsers/colorTable.js` (export `COMPUTED_COLOR_NAMES`),
  `src/parsers/themeEdits.js` (export `COLOR_NAME_PATTERN` = l'actuel `NAME_PATTERN`),
  `src/services/previewService.js` (`themeColors` = signature ; `ownColors` supprimée)
- Test : `test/parsers/colorSet.test.js`, `test/services/previewService.test.js`

**Interfaces :**

- Produces :
  - `COMPUTED_COLOR_NAMES: readonly string[]` : ColorDark, ColorLight, ColorLightest,
    P1Dark … P6Lightest (dans `colorTable.js`, à partir des noms déjà calculés).
  - `/** @typedef {Record<string, [number, number, number]>} ColorSet */`
  - `colorSignature(themeIni: IniFile, baseIni: IniFile | null): { colors: ColorSet, warnings: ThemeWarning[] }`
  - `parseColorSet(text: string): { colors: ColorSet, warnings: ThemeWarning[] }`
  - `formatColorSet(colors: ColorSet): string` (`[Colors]` puis `Nom = R V B`, `\r\n`,
    noms dans l'ordre reçu)
  - `isColorName(name: string): boolean` (motif `COLOR_NAME_PATTERN` et pas calculé,
    insensible à la casse)

- [ ] **Step 1 : tests qui échouent** (`test/parsers/colorSet.test.js`)

```js
it('signature : noms absents de la base + noms de la base dont la valeur change', () => {
  const base = parseIni('[Colors]\nWhite = 255 255 255\nGold = 255 223 31\n');
  const theme = parseIni(
    '[Colors]\nwhite = 250 250 250\nGold = 255 223 31\nNA_Principal = 212 175 55\n',
  );
  assert.deepEqual(colorSignature(theme, base).colors, {
    white: [250, 250, 250],
    NA_Principal: [212, 175, 55],
  });
});
it('signature sans thème de base : toutes les couleurs ; sans [Colors] : aucune', () => {
  const modern = parseIni('[Colors]\nWhite = 255 255 255\n');
  assert.deepEqual(colorSignature(modern, null).colors, { White: [255, 255, 255] });
  assert.deepEqual(colorSignature(parseIni('[Theme]\nName = X\n'), modern).colors, {});
});
it('couleurs calculées, noms accentués et valeurs invalides : ignorés avec avertissement', () => {
  const { colors, warnings } = parseColorSet(
    '﻿[Colors]\r\nColorLight = 1 2 3\r\nCassée = 1 2 3\r\nRouge = 300 0 0\r\nOr = 255 215 0\r\n',
  );
  assert.deepEqual(colors, { Or: [255, 215, 0] });
  assert.equal(warnings.length, 3);
});
it('fichier sans [Colors] : jeu vide et avertissement', () => {
  assert.equal(parseColorSet('Or = 1 2 3').warnings.length, 1);
});
it('formatColorSet puis parseColorSet : mêmes couleurs', () => {
  const colors = { NA_Fonce: [15, 25, 60], White: [255, 255, 255] };
  assert.equal(
    formatColorSet(colors),
    '[Colors]\r\nNA_Fonce = 15 25 60\r\nWhite = 255 255 255\r\n',
  );
  assert.deepEqual(parseColorSet(formatColorSet(colors)).colors, colors);
});
```

Dans `test/services/previewService.test.js` : pour la fixture NouvelAn, `themeColors`
contient `NA_Principal` et `White` seulement si sa valeur diffère de celle de Modern (lire
les deux fixtures pour fixer l'attendu exact) ; pour Modern, `themeColors` contient toutes
ses couleurs valides.

- [ ] **Step 2 :** `node --test test/parsers/colorSet.test.js` → échec « does not provide an export ».
- [ ] **Step 3 : implémenter** `colorSet.js` (réutiliser `parseIni`, `sectionEntries`,
      `themeWarning` ; codes d'avertissement `INVALID_COLOR` existant et `INVALID_COLOR_NAME`,
      `MISSING_COLORS_SECTION` nouveaux, avec leurs textes dans les locales si les codes
      d'avertissement y sont traduits — vérifier `warnings.*`). Comparaison avec la base par
      nom insensible à la casse et valeur `[r, g, b]`. Brancher `themeColors` de
      `previewService.js` sur `colorSignature(themeIni, base?.ini ?? null).colors`, appliqué
      au fichier du thème **avec les modifications** (comme aujourd'hui).
- [ ] **Step 4 :** `npm test` → tout passe ; `npm run lint` propre.
- [ ] **Step 5 : commit** `feat: signature de couleurs d'un thème et format des jeux de couleurs`

### Task 2 : bibliothèque sur disque (service, config)

**Files :**

- Create : `src/utils/fileWrite.js` (déplacer `writeAtomic` et l'horodatage de
  `themeWriter.js`, qui les importe), `src/services/colorSets.js`
- Modify : `src/config/index.js` (`colorSetsDir`), `.gitignore` (`color-sets/`),
  `.env.example` (`COLOR_SETS_DIR=` avec commentaire), `src/services/themeWriter.js`
- Test : `test/services/colorSets.test.js`, `test/config/*` si la config y est testée

**Interfaces :**

- Consumes : `parseColorSet`, `formatColorSet`, `isColorName` (Task 1).
- Produces :
  - `config.colorSetsDir: string` = `path.resolve(PROJECT_ROOT, env.COLOR_SETS_DIR?.trim() || 'color-sets')`
  - `writeAtomic(file: string, bytes: Uint8Array): Promise<void>`, `backupStamp(date: Date): string`
  - `isSafeFileName(name: string): boolean` (motif et noms réservés de `themeWriter.js`,
    déplacés dans `src/utils/fileWrite.js` et réutilisés par `themeWriter.saveAs`)
  - `class ColorSetError extends Error { code: string; status: number }`
  - `createColorSets({ dir, backupDir, now? }) → { list(): Promise<{ sets: { name: string, colors: ColorSet }[], warnings: ThemeWarning[] }>, save(name: string, colors: ColorSet): Promise<void>, remove(name: string): Promise<void> }`
    - `list` : fichiers `*.ini` du dossier triés par nom (dossier absent → liste vide) ;
      avertissements préfixés du nom du jeu (`{ colorSet: name }` dans le détail).
    - `save` : nom refusé → `ColorSetError('INVALID_NAME', 400)` ; couleurs vides ou nom de
      couleur invalide → `('INVALID_COLORS', 400)` ; crée le dossier ; si le fichier existe,
      copie dans `backupDir/<horodatage>/color-sets/` ; écriture atomique UTF-8.
    - `remove` : absent → `('COLOR_SET_NOT_FOUND', 404)` ; copie de sauvegarde puis suppression.

- [ ] **Step 1 : tests qui échouent** (dossiers `mkdtemp`) : liste vide sans dossier ;
      `save` puis `list` relit les couleurs ; remplacer et supprimer laissent une copie dans
      `backupDir` ; `save('../x')`, `save('CON')`, `save('a ')`, `save('x'.repeat(200))` →
      `INVALID_NAME` et aucun fichier hors du dossier ; `remove('absent')` → 404 ; un fichier
      `.ini` invalide posé à la main → avertissement, les autres jeux sont listés ; les tests
      existants de `themeWriter` passent toujours.
- [ ] **Step 2 :** `node --test test/services/colorSets.test.js` → échec.
- [ ] **Step 3 : implémenter** (chemins par `resolveInside(dir, name + '.ini')`).
- [ ] **Step 4 :** `npm test`, `npm run lint` → verts.
- [ ] **Step 5 : commit** `feat: bibliothèque de jeux de couleurs sur disque`

### Task 3 : API et client

**Files :**

- Create : `src/controllers/colorSetsController.js`
- Modify : `src/routes/api.js`, `src/app.js` (créer `colorSets`, `deps.colorSets` pour les
  tests), `src/controllers/themesController.js` (action `colors`), `public/js/api.js`
- Test : `test/controllers/colorSets.test.js` (HTTP réel, `startApp` avec
  `COLOR_SETS_DIR`, `BACKUP_DIR` en `mkdtemp`, thèmes de `test/fixtures`)

**Interfaces :**

- Consumes : `createColorSets` (Task 2), `colorSignature` (Task 1).
- Produces (réponses `{ data }` / `{ error: { code, message } }`) :
  - `GET /api/themes/:theme/colors` → `{ colors: ColorSet, warnings }` ; thème inconnu → 404
    (même code que les autres routes de thème).
  - `GET /api/color-sets` → `{ sets, warnings }`
  - `PUT /api/color-sets/:name` corps `{ colors: ColorSet }` (au plus 500 couleurs,
    composantes entières 0-255) → `{ name }` ; erreurs `ColorSetError` → leur statut.
  - `DELETE /api/color-sets/:name` → `{ name }`.
  - `public/js/api.js` : `getThemeColors(theme)`, `getColorSets()`,
    `saveColorSet(name, colors)`, `deleteColorSet(name)` (mêmes conventions que
    `saveThemeAs` : en-tête anti-CSRF, `encodeURIComponent`).

- [ ] **Step 1 : tests qui échouent** : couleurs de NouvelAn (signature) et de Modern ;
      thème inconnu → 404 ; PUT puis GET ; PUT avec `colors` non objet, composante 256,
      `ColorDark` → 400 ; PUT nom `..%2Fx` → 400 ; DELETE puis GET → absent ; DELETE absent → 404.
- [ ] **Step 2 :** `node --test test/controllers/colorSets.test.js` → échec (404 route).
- [ ] **Step 3 : implémenter.**
- [ ] **Step 4 :** `npm test`, `npm run lint` → verts.
- [ ] **Step 5 : commit** `feat: API des jeux de couleurs`

### Task 4 : différences et brouillon (navigateur, pur)

**Files :**

- Create : `public/js/colorSets.js`
- Modify : `public/js/editState.js` (session : `section`, `replaceSection`)
- Test : `test/public/colorSets.test.js`, `test/public/editState.test.js`

**Interfaces :**

- Produces :
  - `colorChanges(current: ColorSet, source: ColorSet): { name: string, from: [number, number, number] | null, to: [number, number, number] }[]`
    — par nom insensible à la casse ; `name` garde la casse du thème quand la couleur
    existe ; couleurs identiques exclues ; ordre : modifiées dans l'ordre du thème, puis
    nouvelles dans l'ordre du jeu.
  - `toColorEdits(changes) : Record<string, string>` (`{ White: '250 250 250' }`).
  - Session : `section(name: string): Record<string, string> | null` (copie, casse
    ignorée) et `replaceSection(name: string, keys: Record<string, string> | null): void`
    (`null` ou objet vide : section retirée des modifications).

- [ ] **Step 1 : tests qui échouent**

```js
it('par nom, casse du thème gardée, identiques exclues, nouvelles à la fin', () => {
  const current = { White: [255, 255, 255], Gold: [255, 223, 31] };
  const source = { white: [250, 250, 250], Gold: [255, 223, 31], NA_Bleu: [0, 0, 200] };
  assert.deepEqual(colorChanges(current, source), [
    { name: 'White', from: [255, 255, 255], to: [250, 250, 250] },
    { name: 'NA_Bleu', from: null, to: [0, 0, 200] },
  ]);
});
it('session : replaceSection remet une section telle qu’au départ', () => {
  const session = createEditSession();
  session.set('Colors', 'White', '1 2 3');
  const before = session.section('colors');
  session.set('Colors', 'Gold', '4 5 6');
  session.replaceSection('Colors', before);
  assert.deepEqual(session.edits(), { Colors: { White: '1 2 3' } });
  session.replaceSection('Colors', null);
  assert.equal(session.isDirty(), false);
});
```

- [ ] **Step 2 :** `node --test test/public/colorSets.test.js test/public/editState.test.js` → échec.
- [ ] **Step 3 : implémenter.**
- [ ] **Step 4 :** `npm test`, `npm run lint` → verts.
- [ ] **Step 5 : commit** `feat: différences de couleurs et sections de la session`

### Task 5 : panneau Couleurs — affichage, source, brouillon

**Files :**

- Create : `public/js/colorPanel.js`
- Modify : `public/index.html` (bloc `data-theme-panel="colors"`, fenêtre
  `#color-draft-dialog`), `public/css/app.css`, `public/js/main.js`, `public/js/themePanel.js`
  (événement avant fermeture / changement de bloc), `public/locales/en.json`, `fr.json`

**Interfaces :**

- Consumes : `colorChanges`, `toColorEdits`, session `section` / `replaceSection`
  (Task 4) ; `getThemeColors`, `getColorSets` (Task 3).
- Produces :
  - `createColorPanel({ elements, session, api, onColorsChange: () => void, askDraft: () => Promise<'apply' | 'cancel'> })`
    → `{ begin(): void, update(preview): void, hasDraft(): boolean, settle(): Promise<void>, refreshSources(themeName: string): Promise<void>, translate(): void }`
    - `begin` à l'ouverture du bloc Couleurs : instantané `session.section('Colors')`.
    - `hasDraft` : section Colors actuelle ≠ instantané.
    - `settle` : sans brouillon, ne fait rien ; sinon `askDraft()` puis applique
      (instantané = actuel) ou annule (`replaceSection` + `onColorsChange`).
  - `themePanel` : option `beforeLeave: () => Promise<boolean>` appelée avant de fermer le
    panneau ou de changer de bloc (le `hide.bs.offcanvas` est empêché, la question posée,
    puis le panneau se ferme).

Comportement (spec § 5) :

- `#palette` : palette de la teinte seulement si `preview.usesSkinColor`, titre « Teinte du
  skin » ; `#theme-colors` supprimé ; `main.js` ne passe plus `themeColors` à `renderPalette`.
- `#color-source` (`<select>` à `optgroup` Bibliothèque / Thèmes, thème ouvert exclu,
  première option « Choisir… ») ; au choix : `#color-changes` liste les différences
  (pastille avant → après, « nouvelle »), `#color-no-change` « Aucune différence »,
  `#color-take` « Reprendre ces couleurs » → `session.set('Colors', …)` pour chaque
  différence puis `onColorsChange()`. Les couleurs actuelles = `preview.editableColors` (section
  `[Colors]` utilisée, modifications comprises).
- `#color-apply` / `#color-cancel` en bas du bloc, actifs seulement avec un brouillon.
- `main.js` : `await colorPanel.settle()` au début de `confirmLeave` / avant Ouvrir,
  Nouveau, Relire et `save()` ; Échap pressé pendant que le panneau Thème est ouvert le
  ferme (avec la question du brouillon) sans désélectionner l'élément : sans cela, Échap
  ferait les deux à la fois (c'était un mineur reporté de la PR #1).
- `#color-draft-dialog` : modal à deux boutons Appliquer / Annuler, sans ✕, avec
  `data-bs-backdrop="static"` et `data-bs-keyboard="false"` : la question reçoit toujours
  une des deux réponses.

- [ ] **Step 1 :** pas de test unitaire (DOM) : la logique testable est en Task 4.
      Vérification dans le navigateur (`localhost`, serveur de dev) : NouvelAn affiche ses
      couleurs une seule fois ; source « Modern » → différences listées ; Reprendre →
      aperçu change, Appliquer actif ; ✕ → question ; Annuler → couleurs d'avant, y compris une
      couleur modifiée avant l'ouverture ; Ouvrir un thème avec brouillon → question une seule
      fois puis fenêtre des modifications non enregistrées ; aucune erreur console. Ne rien
      enregistrer dans THEMES_DIR.
- [ ] **Step 2 :** `npm test`, `npm run lint` → verts (cohérence des clés en/fr testée).
- [ ] **Step 3 : commit** `feat: panneau Couleurs avec source, différences et Appliquer / Annuler`

### Task 6 : bibliothèque dans le panneau (enregistrer, remplacer, supprimer)

**Files :**

- Modify : `public/index.html` (`#color-set-dialog`, `#color-delete-dialog`),
  `public/js/colorPanel.js`, `public/css/app.css`, locales
- Test : vérification navigateur avec `COLOR_SETS_DIR` pointant vers un dossier temporaire
  si le serveur de dev est relancé, sinon le dossier par défaut `color-sets/` (ignoré par git)

**Interfaces :**

- Consumes : `saveColorSet`, `deleteColorSet`, `getColorSets` (Task 3), `preview.themeColors`
  (signature calculée avec le brouillon, Task 1).

Comportement :

- `#color-set-save` « Enregistrer comme jeu… » → `#color-set-dialog` (nom ; si un jeu porte
  déjà ce nom : texte « Un jeu porte déjà ce nom : il sera remplacé. » et bouton
  « Remplacer ») ; enregistre `preview.themeColors` ; signature vide → bouton désactivé avec
  explication ; erreur serveur affichée sous le champ (même style que `showNameError`).
- `#color-set-delete` actif quand la source choisie est un jeu de la bibliothèque →
  `#color-delete-dialog` Supprimer / Annuler.
- Après enregistrement ou suppression : `refreshSources()`, message bref dans la barre
  (`flashStatus`). Ces actions n'ouvrent jamais une fenêtre par-dessus une autre (le
  brouillon n'est pas concerné : elles ne modifient pas le thème).

- [ ] **Step 1 :** vérification navigateur : enregistrer « Essai », il apparaît dans la
      liste ; réenregistrer → « Remplacer » ; supprimer ; nom `CON` → erreur sous le champ.
      Nettoyer le dossier de jeux de test ensuite.
- [ ] **Step 2 :** `npm test`, `npm run lint` → verts.
- [ ] **Step 3 : commit** `feat: enregistrer et supprimer des jeux de couleurs`

### Task 7 : documentation

**Files :** `PLAN.md` (section « 8 sexies. Jeux de couleurs » : bibliothèque, signature,
par nom, brouillon ; nombre de tests), `CARTOGRAPHIE.md` (`colorSet.js`, `colorSets.js`
service et navigateur, `colorPanel.js`, `colorSetsController.js`, `fileWrite.js`, routes,
tests), `.env.example` déjà fait en Task 2.

- [ ] **Step 1 :** mettre à jour, `npm run lint` (Biome formate le Markdown), `npm test`.
- [ ] **Step 2 : commit** `docs: jeux de couleurs`
