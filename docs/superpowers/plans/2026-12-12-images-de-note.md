# Images de note de l'écran Score — plan d'implémentation

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** choisir la note affichée dans l'aperçu Score et changer l'image de chaque note
(`Rating_0` à `Rating_7` du skin) en cliquant l'image.

**Architecture:** le serveur reçoit `rating` (0 à 7) avec l'aperçu, construit l'écran Score
avec un score d'exemple de ce niveau et rend l'image de la note sélectionnable (élément de
type `rating`). Le navigateur ajoute une liste « Note » sous les écrans et un bloc « Image de
la note » dans le panneau ; le choix passe par `session.setBackground('Rating_<n>', fichier)`,
le circuit des fonds (modification du skin).

**Tech Stack:** Node ≥ 22.9, Express 5, modules ES natifs, Bootstrap 5.3, `node:test`, Biome.

**Spec:** `docs/superpowers/specs/2026-12-12-images-de-note-design.md`

## Global Constraints

- Branche `feat/images-de-note`, créée à partir de `feat/popups-erreur-pause-menu` **une fois
  le travail en cours de Davo validé** (ne jamais mélanger ses fichiers non validés).
- Code et commentaires en français ; aucun texte d'interface en dur : clés dans
  `public/locales/en.json` et `fr.json`.
- CSP stricte : ni script ni style en ligne dans le HTML.
- Lecture seule sur `USDX_DIR` et `THEMES_DIR` (tests : fixtures ou `fs.mkdtemp`).
- Pas de nouvelle dépendance npm.
- Tâche terminée seulement si `npm run lint` et `npm test` passent.
- Commits Conventional Commits en français, terminés par
  `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`. Jamais de `git push` sans accord.

## Review Focus

1. Modifications en attente puis changement de note : rien ne demande d'enregistrer, les
   modifications restent (la note n'est pas un changement d'écran).
2. Image choisie pour la note 5, puis passage à la note 3 : le panneau montre le fichier de
   `Rating_3` ; le choix de `Rating_5` reste en attente et revient si on remet la note 5.
3. Glisser l'image de la note dans l'aperçu : ne doit rien écrire (pas de X / Y).
4. Thème du jeu (non modifiable) : « Importer » grisé, choix dans la liste possible
   (modification en attente, Enregistrer sous).
5. `rating` absent, `"abc"`, `-1`, `8`, `2.5` dans la requête : note 5, jamais d'erreur.

---

### Task 1: Écran Score selon la note choisie, image sélectionnable

**Files:**

- Modify: `src/parsers/screens/scoreScreen.js`
- Modify: `src/parsers/drawList.js` (type `EditableImage.kind`)
- Modify: `src/parsers/menuElements.js` (typedef `ThemeContext` : `rating?: number`)
- Test: `test/parsers/screens/screens.test.js` (bloc `describe('écran de score')`)

**Interfaces:**

- Produces:
  - `export const DEFAULT_RATING = 5`
  - `export const RATING_LEVELS` : tableau figé de 8 `[max: number, textId: string]` (les
    paliers actuels de `ratingFor`, qui l'utilise).
  - `export function ratingIndex(value: unknown): number` — entier 0 à 7 (nombre ou chaîne
    de chiffres), sinon `DEFAULT_RATING`.
  - `export function sampleScores(rating: number): { notes: number, line: number, golden: number }`
  - `buildScoreScene(context)` lit `context.rating` (via `ratingIndex`).
  - Primitive de l'image de la note : `editable: { kind: 'rating', section:
    'ScoreStaticRatingPicture1', texture: 'Rating_<n>', … }` (autres champs : valeurs neutres
    comme une image fixe, `texts: []`, `optionText: null`).
  - `EditableImage.kind` : `'button' | 'static' | 'selectSlide' | 'rating'`.

- [ ] **Step 1: Tests (rouges)** dans `describe('écran de score')`. Contexte : celui de
      `createThemeContext()` dont le `resolver` vient d'un INI en ligne contenant
      `[ScoreStaticRatingPicture1]` (`X = 100`, `Y = 200`, `W = 120`, `H = 120`) — la fixture
      Modern n'a pas cette section.

```js
it('un score d’exemple par note, dans les paliers du jeu', () => {
  for (let rating = 0; rating < 8; rating += 1) {
    const { notes, line, golden } = sampleScores(rating);
    assert.equal(ratingFor(notes + line + golden).index, rating);
  }
  assert.deepEqual(sampleScores(5), { notes: 6230, line: 1580, golden: 650 });
});
it('note demandée : entier de 0 à 7, sinon 5', () => {
  assert.deepEqual([0, 7, '3'].map(ratingIndex), [0, 7, 3]);
  assert.deepEqual([undefined, 'abc', -1, 8, 2.5, null].map(ratingIndex), [5, 5, 5, 5, 5, 5]);
});
it('image et texte de la note choisie ; image sélectionnable (type rating)', () => {
  const scene = buildScoreScene({ ...context, rating: 2 });
  const picture = scene.find((p) => p.kind === 'image' && p.texture === 'Rating_2');
  assert.ok(picture?.kind === 'image');
  assert.deepEqual(
    [picture.editable?.kind, picture.editable?.section, picture.editable?.texture],
    ['rating', 'ScoreStaticRatingPicture1', 'Rating_2'],
  );
  assert.ok(!scene.some((p) => p.kind === 'image' && p.texture === 'Rating_5'));
});
it('sans note demandée : note 5 (aperçu inchangé)', () => {
  assert.ok(buildScoreScene(context).some((p) => p.kind === 'image' && p.texture === 'Rating_5'));
});
```

- [ ] **Step 2: Lancer** `node --test test/parsers/screens/screens.test.js` — attendu : les
      nouveaux tests échouent (exports absents).
- [ ] **Step 3: Implémenter.** Totaux d'exemple : `[1500, 3500, 4500, 5500, 7000, 8460, 8800,
  9600]` ; répartition proportionnelle à 6230 / 1580 / 650 (phrases et notes en or arrondies
      à 10, notes = reste) ; le niveau 5 donne exactement les valeurs actuelles. `barPrimitives`
      et les textes de score prennent ces scores au lieu de `SAMPLE_SCORES` (garder l'export
      `SAMPLE_SCORES` = `sampleScores(5)` s'il est importé ailleurs).
- [ ] **Step 4: Lancer** `npm test` — attendu : tout passe.
- [ ] **Step 5: Commit** `feat: écran Score selon la note choisie, image de la note sélectionnable`.

### Task 2: Note dans l'aperçu (serveur et API)

**Files:**

- Modify: `src/services/previewService.js`
- Modify: `src/controllers/themesController.js` (aperçu GET et POST)
- Modify: `public/js/api.js` (`getPreview`, `getEditedPreview`, typedef `ThemePreview`)
- Test: `test/services/previewService.test.js`, test du contrôleur de l'aperçu existant

**Interfaces:**

- Consumes: `ratingIndex`, `RATING_LEVELS` (Task 1).
- Produces:
  - `buildPreview(library, theme, savedSkin, colorIndex, translate, edits = {}, skinEdits = {},
    options = {})` avec `options.rating?: number`, transmis dans le contexte des écrans.
  - `ThemePreview.scoreRatings: string[]` — les 8 libellés traduits (`translate(textId)`).
  - Requête : `rating` dans la query (GET) ou le corps (POST), passé par `ratingIndex`.
  - `getPreview(theme, skin, color, lang, rating)` et
    `getEditedPreview(theme, skin, color, lang, edits, skinEdits, rating)` ; `rating`
    envoyé seulement s'il est défini.

- [ ] **Step 1: Tests (rouges).** Service : `buildPreview(…, {}, {}, { rating: 1 })` → une
      image de `screens.score.elements` a `texture === 'Rating_1'` ; `scoreRatings` a 8 entrées,
      la première `'SING_SCORE_TONE_DEAF'` (traduction identité du test). Contrôleur :
      `GET …/preview?…&rating=abc` répond 200 et l'écran Score montre `Rating_5`.
- [ ] **Step 2: Lancer** les deux fichiers de test — attendu : échec.
- [ ] **Step 3: Implémenter.**
- [ ] **Step 4: Lancer** `npm test` — attendu : tout passe.
- [ ] **Step 5: Commit** `feat: note choisie transmise à l'aperçu`.

### Task 3: Liste « Note » et bloc « Image de la note » (navigateur)

**Files:**

- Modify: `public/js/editState.js` (`ImageKind`, `SelectionKind`, `TABS_BY_KIND.rating =
  ['style']`)
- Modify: `public/js/editPanel.js`, `public/js/main.js`, `public/index.html`,
  `public/css/app.css` (si besoin), `public/locales/en.json`, `fr.json`
- Test: `test/public/editState.test.js`

**Interfaces:**

- Consumes: `getPreview` / `getEditedPreview` avec `rating`, `preview.scoreRatings`,
  primitive `editable.kind === 'rating'` (Tasks 1–2).
- Produces (HTML) : `#score-rating-field` > `#score-rating` (select) sous les onglets
  d'écrans, à côté de `#show-under-field` ; bloc `<details data-for="rating">` avec
  `#edit-rating-texture`, `#edit-rating` (select), `#edit-rating-import`,
  `#edit-rating-import-note`.

- [ ] **Step 1: Test (rouge)** dans `editState.test.js` :
      `assert.deepEqual(availableTabs('rating'), ['style'])` et
      `assert.equal(chooseTab('arrange', 'rating'), 'style')`.
- [ ] **Step 2: Lancer** `node --test test/public/editState.test.js` — attendu : échec.
- [ ] **Step 3: Implémenter.**
  - `main.js` : variable `scoreRating = DEFAULT_RATING` (5, valeur en dur côté navigateur
    avec un commentaire renvoyant à `scoreScreen.js`), gardée au changement de thème ;
    envoyée à chaque appel d'aperçu ; changer la note relance l'aperçu sans
    `confirmLeave`. `#score-rating-field` visible seulement quand `activeScreen() ===
    'score'` ; options remplies avec `preview.scoreRatings` (valeur = index).
  - `editPanel.js` : `#edit-rating` rempli par `fillImageSelect(el.rating, el.ratingTexture,
    { texture, file }, backgrounds.button)` et ajouté à la boucle `[el.background, el.dialog]`
    (le choix appelle donc `onBackgroundChange('Rating_<n>', fichier)`) ; `position()`
    renvoie `null` pour un élément `rating` (pas de déplacement).
  - `main.js` : `#edit-rating-import` ouvre `openImageImport(section)` comme le bouton
    d'import des images ; `setButtonImage(section, 'rating', file)` appelle seulement
    `session.setBackground(texture de l'élément, file)` (pas de `addPinnedEdit`) ; grisé si
    le thème n'est pas modifiable (même règle que `updateButtonImageImport`).
  - Locales : libellé de la liste « Note », titre du bloc « Image de la note », phrase
    d'aide « Image affichée pour la note « {note} » (skin : {texture}) ».
- [ ] **Step 4: Lancer** `npm test` et `npm run lint` — attendu : tout passe.
- [ ] **Step 5: Vérifier dans le navigateur** (serveur d'aperçu, thème du dossier de
      travail, **sans enregistrer**) : liste visible sur Score seulement ; note 2 → texte, barres
      et image changent ; clic sur l'image → bloc « Image de la note », onglet Style seul ; choix
      d'une image → aperçu mis à jour, Enregistrer actif ; note 3 puis 5 → le choix de la note 5
      revient ; glisser l'image ne change rien ; Abandonner à la fin. Points 1 à 4 du Review
      Focus contrôlés ici.
- [ ] **Step 6: Commit** `feat: liste Note et image de chaque note dans le panneau`.

### Task 5 (ajout) : position et taille de l'image de la note

**Files:** `src/parsers/screens/scoreScreen.js`, `public/js/editState.js`,
`public/js/editPanel.js`, `public/js/main.js` (rien à changer si le circuit existant
suffit), `public/index.html`, locales, tests `screens.test.js` et `editState.test.js`.

- [ ] **Step 1: Tests (rouges).** Zone `X = 100, Y = 200, W = 120, H = 80` : l'éditable
      `rating` vaut `x 100, y 200, w 120, h 80` (valeurs du thème) et l'image dessinée
      `y = 180, w = h = 120`. `availableTabs('rating')` → `['style', 'arrange']`.
- [ ] **Step 2:** éditable avec les valeurs du thème ; `TABS_BY_KIND.rating` ;
      `position()` rend la position de l'image ; bloc « Taille / Position » visible pour
      `rating` sans le champ H ni « Conserver les proportions » ; la taille écrit `W` et `H`.
- [ ] **Step 3:** `npm test`, `npm run lint`, vérification au navigateur sans enregistrer.
- [ ] **Step 4: Commit** `feat: position et taille de l'image de la note`.

### Task 4: Documentation

**Files:** `PLAN.md` (§ 8 bis ou 8 ter : écran Score), `CARTOGRAPHIE.md`.

- [ ] **Step 1:** décrire la liste « Note », le bloc « Image de la note » (clés
      `Rating_0`…`Rating_7` du skin, import `[score]`) et le nombre de tests ; retirer « image de
      la note » des images non modifiables (§ 8 quater).
- [ ] **Step 2:** `npm run lint` et `npm test` — attendu : tout passe.
- [ ] **Step 3: Commit** `docs: images de note de l'écran Score`.
