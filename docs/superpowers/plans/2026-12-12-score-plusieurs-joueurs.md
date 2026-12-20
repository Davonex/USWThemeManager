# Écran Score à plusieurs joueurs — plan de réalisation

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** une liste « Joueurs » (1, 2, 3, 4, 6) sur l'écran Score, qui montre la disposition
du thème pour ce nombre de joueurs.

**Architecture:** la table des dispositions (préfixe + places) et la construction de chaque
joueur vivent dans le parser pur `src/parsers/screens/scoreScreen.js`. Le nombre de joueurs
voyage comme `rating` : paramètre `players` de l'aperçu → contrôleur → `buildPreview` →
contexte du thème. Le navigateur ne fait que choisir et transmettre.

**Tech Stack:** Node ≥ 22.9, Express 5, `node:test`, modules ES natifs, Bootstrap 5.

**Spec:** `docs/superpowers/specs/2026-12-12-score-plusieurs-joueurs-design.md`

## Global Constraints

- `// @ts-check` + JSDoc ; commentaires et noms de tests en français.
- Parsers purs (aucun accès disque) ; sens routes → controllers → services → parsers.
- Aucun texte d'interface en dur : clés dans `public/locales/en.json` et `fr.json` (« tu »).
- CSP stricte : pas de style ni script en ligne ; appels réseau seulement via `public/js/api.js`.
- Choix d'aperçu, **jamais écrit** dans le thème.
- Nombres de joueurs : `1, 2, 3, 4, 6` ; défaut et valeur invalide : `1`.
- Noms d'exemple : `Joueur 1` … `Joueur 6` (non traduits, comme `Joueur 1` aujourd'hui).
- Une tâche n'est finie que si `npm run lint` et `npm test` passent.
- Commits Conventional Commits en français, terminés par
  `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`. Jamais de `git push`.
- `PLAN.md` contient des modifications non enregistrées qui ne sont pas de nous : ne
  l'ajouter qu'à la tâche 3, avec ces modifications (l'utilisateur est prévenu).

## Review Focus

1. `players` invalide (`5`, `0`, `''`, `'abc'`, tableau) : disposition à 1 joueur, jamais
   d'erreur 400 → test contrôleur (tâche 2).
2. Sections absentes pour une disposition (Modern à 6 joueurs : ni barres, ni cases, ni image
   de note) : rien dessiné, pas d'exception → test parser (tâche 1).
3. Note choisie basse : les notes des joueurs repartent de 7 (1 → 1, 0, 7) → test parser
   (tâche 1).
4. Aperçu modifié (POST) : `players` aussi pris en compte avec des modifications en
   attente → test contrôleur POST (tâche 2).
5. Élément du joueur 2 sélectionné puis retour à 1 joueur : la sélection disparaît sans
   erreur dans la console → vérification navigateur (tâche 3).

---

### Task 1: dispositions et joueurs dans le parser Score

**Files:**

- Modify: `src/parsers/screens/scoreScreen.js`
- Modify: `src/parsers/menuElements.js` (JSDoc `ThemeContext` : `@property {unknown} [players]`)
- Test: `test/parsers/screens/screens.test.js` (bloc `describe('écran de score')`)

**Interfaces:**

- Produces (exports de `scoreScreen.js`) :
  - `PLAYER_COUNTS: readonly number[]` = `[1, 2, 3, 4, 6]` (gelé)
  - `playerCount(value: unknown): number` — nombre ou chaîne de chiffres présent dans
    `PLAYER_COUNTS`, sinon `1`.
  - `scoreLayout(players: number): { prefix: string, places: number[] }`
  - `playerRatings(rating: number, players: number): number[]` — `(rating - k + 8) % 8`
    pour k = 0 … players − 1.
  - `buildScoreScene(context)` lit `context.players` (via `playerCount`) en plus de
    `context.rating`.

- [ ] **Step 1: tests qui échouent** (ajoutés au bloc « écran de score », avec un petit
      helper `contextWith(iniText)` = `createThemeContext()` + `createSectionResolver(parseIni(iniText), null)`)

```js
it('nombre de joueurs demandé : 1, 2, 3, 4 ou 6, sinon 1', async () => {
  const { playerCount } = await import('../../../src/parsers/screens/scoreScreen.js');
  assert.deepEqual([1, 2, 3, 4, 6, '4'].map(playerCount), [1, 2, 3, 4, 6, 4]);
  assert.deepEqual(
    [5, 0, 7, 'abc', '', undefined, null, 2.5, '12', [2]].map(playerCount),
    [1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
  );
});

it('dispositions du jeu : préfixe et numéros des sections', async () => {
  const { scoreLayout } = await import('../../../src/parsers/screens/scoreScreen.js');
  assert.deepEqual(scoreLayout(1), { prefix: '', places: [1] });
  assert.deepEqual(scoreLayout(2), { prefix: '', places: [2, 3] });
  assert.deepEqual(scoreLayout(3), { prefix: '', places: [4, 5, 6] });
  assert.deepEqual(scoreLayout(4), { prefix: 'FourP', places: [1, 2, 3, 4] });
  assert.deepEqual(scoreLayout(6), { prefix: 'SixP', places: [1, 2, 3, 4, 5, 6] });
});

it('une note par joueur : la note choisie, puis une de moins (après 0 : 7)', async () => {
  const { playerRatings } = await import('../../../src/parsers/screens/scoreScreen.js');
  assert.deepEqual(playerRatings(5, 6), [5, 4, 3, 2, 1, 0]);
  assert.deepEqual(playerRatings(1, 3), [1, 0, 7]);
  assert.deepEqual(playerRatings(2, 1), [2]);
});

it('2 joueurs : sections 2 et 3, notes, avatars et noms de chaque joueur', async () => {
  // ini : ScoreStaticRatingPicture1/2/3, ScorePlayer2Avatar, ScorePlayer3Avatar (X Y W H),
  // ScoreTextName2/3 (X, Y, Size = 20)
  const scene = buildScoreScene({ ...(await contextWith(ini)), players: 2, rating: 5 });
  // images de note : Rating_5 puis Rating_4, sections …Picture2 et …Picture3 (pas …1)
  // avatars : NoAvatar_P1 (ScorePlayer2Avatar), NoAvatar_P2 (ScorePlayer3Avatar)
  // textes : 'Joueur 1', 'Joueur 2'
});

it('4 joueurs : sections ScoreFourP…, celles sans préfixe ignorées', async () => {
  // ini : ScoreStaticRatingPicture1 et ScoreFourPStaticRatingPicture1..4
  // sections éditables des images de note, dans l'ordre :
  // ['ScoreFourPStaticRatingPicture1', …2, …3, …4] ; textures Rating_5, 4, 3, 2
});

it('barres teintées à la couleur du joueur, pas de sa place', async () => {
  // ini : ScoreStaticBackLevel2/3 (X Y W H) ; players: 2
  // images 'ScoreLevel_Dark' : couleurs = [P1Dark, P2Dark] de context.colors (r, g, b)
});

it('6 joueurs sans sections propres (comme Modern) : rien de dessiné, pas d’erreur', async () => {
  const scene = buildScoreScene({ ...(await contextWith('')), players: 6 });
  assert.ok(!scene.some((p) => p.kind === 'image' && p.texture.startsWith('Rating_')));
  assert.ok(!scene.some((p) => p.kind === 'image' && p.texture.startsWith('ScoreLevel_')));
});
```

Les tests existants du bloc (joueur 1, `Rating_5` par défaut, avatar `ScorePlayer1Avatar`)
doivent continuer à passer sans changement.

- [ ] **Step 2: les lancer, ils échouent**

Run: `node --test test/parsers/screens/screens.test.js`
Expected: FAIL (`playerCount is not a function`…).

- [ ] **Step 3: implémenter dans `scoreScreen.js`**

Généraliser le code actuel du joueur 1 à une place `n` et un joueur `k` (1-based) :
noms de section `Score${prefix}…${n}`, couleurs `P${k}Dark/Light/Lightest`, avatar
`NoAvatar_P${k}`, nom `Joueur ${k}`, scores `sampleScores(playerRatings(...)[k - 1])`.
`barPrimitives(context, scores, section, roundSection, player)` reçoit les noms de section.
Ordre (UScreenScore.Draw puis DrawFG) :

1. barres de tous les joueurs ; 2. images de note de tous les joueurs ;
2. `statics('ScoreStatic')` ; pour chaque place : `Score${p}Player${n}Static*`, puis cases
   `StaticBoxLightest/Light/Dark${n}` ; puis les avatars de toutes les places ;
3. `texts('ScoreText')`, artiste, titre, artiste-titre ; pour chaque place :
   `Score${p}Player${n}Text*`, `TextName`, `TextScore`, `TextNotes`, `TextNotesScore`,
   `TextLineBonus`, `TextLineBonusScore`, `TextGoldenNotes`, `TextGoldenNotesScore`,
   `TextTotal`, `TextTotalScore`.
   Mettre à jour le commentaire d'en-tête du module (plus seulement « un joueur ») et le JSDoc
   `ThemeContext.players` dans `menuElements.js`.

- [ ] **Step 4: tests verts**

Run: `node --test test/parsers/screens/screens.test.js` → PASS ; puis `npm test` et
`npm run lint` → tout vert.

- [ ] **Step 5: commit**

```bash
git add src/parsers/screens/scoreScreen.js src/parsers/menuElements.js test/parsers/screens/screens.test.js
git commit -m "feat: dispositions de l'écran Score pour 1 à 6 joueurs"
```

---

### Task 2: paramètre `players` de l'aperçu

**Files:**

- Modify: `src/services/previewService.js` (`options.players`, mis dans `context.players`, JSDoc)
- Modify: `src/controllers/themesController.js` (`{ rating: params.rating, players: params.players }`)
- Modify: `test/fixtures/themes/Modern.ini` (ajouter `[ScoreStaticRatingPicture2]` et
  `[ScoreStaticRatingPicture3]`, X Y W H comme `…Picture1`, juste après lui)
- Test: `test/controllers/themesController.test.js`, `test/services/previewService.test.js`

**Interfaces:**

- Consumes: `buildScoreScene` lit `context.players` (tâche 1).
- Produces: `buildPreview(…, options: { rating?: unknown, players?: unknown })` ;
  `GET /api/themes/:theme/preview?players=` et corps POST `{ players }`.

- [ ] **Step 1: tests qui échouent**

```js
// themesController.test.js
it('GET /preview ?players= : disposition demandée, 1 joueur si la valeur est invalide', async () => {
  const sections = async (query) => /* éléments de screens.score, editable.kind === 'rating',
    map editable.section */;
  assert.deepEqual(await sections('?players=2'),
    ['ScoreStaticRatingPicture2', 'ScoreStaticRatingPicture3']);
  for (const query of ['?players=5', '?players=abc', '?players=', ''])
    assert.deepEqual(await sections(query), ['ScoreStaticRatingPicture1'], query);
});
it('POST /preview { players: 2, edits } : disposition demandée avec les modifications', …);
// previewService.test.js
it('nombre de joueurs de l’écran Score (options.players)', …); // { players: 2 } → 2 images de note
```

- [ ] **Step 2: les lancer, ils échouent**

Run: `node --test test/controllers/themesController.test.js test/services/previewService.test.js`
Expected: FAIL (une seule image de note, section …1).

- [ ] **Step 3: transmettre `players`** comme `rating` (contrôleur → `buildPreview` → contexte).
      Aucune validation au contrôleur : `playerCount` ramène tout à 1–6.

- [ ] **Step 4: tests verts** — `npm test` et `npm run lint`.

- [ ] **Step 5: commit**

```bash
git add src/services/previewService.js src/controllers/themesController.js test/fixtures/themes/Modern.ini test/controllers/themesController.test.js test/services/previewService.test.js
git commit -m "feat: nombre de joueurs transmis à l'aperçu de l'écran Score"
```

---

### Task 3: liste « Joueurs » dans l'interface, PLAN.md

**Files:**

- Modify: `public/js/api.js` (`getPreview(theme, skin, color, lang, rating, players)`,
  `getEditedPreview(…, rating, players)` : `players` ajouté comme `rating`)
- Modify: `public/index.html` (dans `#score-rating-field` ou juste après, même style
  `.score-rating` : `<label for="score-players" data-i18n="screens.scorePlayers">` +
  `<select id="score-players">` avec les options 1, 2, 3, 4, 6)
- Modify: `public/js/main.js` (`let scorePlayers = 1` ; liste visible quand celle des notes
  l'est ; `change` → `loadPreview(selectors.current())`, modifications gardées ; transmis
  aux deux appels d'aperçu)
- Modify: `public/locales/en.json` (`screens.scorePlayers: "Players"`), `fr.json`
  (`"Joueurs"`)
- Modify: `PLAN.md` § 8 ter : remplacer le paragraphe « **À faire : Score à plusieurs
  joueurs.** … » par la description de ce qui est fait (liste, table des 5 dispositions
  conservée, notes d'exemple décroissantes, couleurs des barres par joueur, avatars même
  numérotation que le reste — corriger la phrase sur `ArrayStartModifier` —, un seul écran) ;
  ligne « Avancement » : nouveau total de tests.

**Interfaces:**

- Consumes: paramètre `players` (tâche 2), `PLAYER_COUNTS` (valeurs à reprendre en dur dans
  le HTML : le front n'importe pas `src/`).

- [ ] **Step 1: implémenter** les fichiers ci-dessus.
- [ ] **Step 2: `npm run lint` et `npm test`** → verts.
- [ ] **Step 3: vérification navigateur** (serveur bac à sable sur copies des fixtures,
      jamais THEMES_DIR) : la liste n'apparaît que sur Score ; 2 / 3 / 4 / 6 joueurs changent la
      disposition ; une modification en attente survit au changement ; sélectionner un élément
      du joueur 2, repasser à 1 joueur → pas d'erreur console (Review Focus 5).
- [ ] **Step 4: commit**

```bash
git add public/js/api.js public/index.html public/js/main.js public/locales/en.json public/locales/fr.json PLAN.md
git commit -m "feat: liste Joueurs de l'écran Score"
```
