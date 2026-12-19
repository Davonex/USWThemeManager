# Vérifier les images du thème — plan de développement

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Objectif :** pour chaque image manquante d'un skin, dire si c'est grave (« À corriger », avec
l'écran et la section qui l'utilisent) ou non (« Sans effet »), dans une fenêtre du menu Thème
et dans le compte rendu de « Tester dans le jeu ».

**Architecture :** un parser pur `textureUsage.js` relie chaque nom de texture aux sections du
thème (et du BaseTheme) qui la demandent, plus les textures chargées par le code d'USDX, et
déduit l'écran du nom de la section. Un service `imageCheck.js` cherche les fichiers sur disque
et applique les verdicts ; `gameDeploy.js` réutilise le même parser pour annoter ses images
introuvables. L'interface affiche le tout dans une fenêtre Bootstrap.

**Pile :** Node ≥ 22.9, ESM + `// @ts-check` + JSDoc, Express 5, `node:test`, Bootstrap 5,
modules ES natifs sans build.

**Conception :** `docs/superpowers/specs/2026-12-12-verification-images-design.md`

## Contraintes globales

- Réponses et commentaires en français ; textes d'interface uniquement via
  `public/locales/en.json` (référence) et `fr.json`, mêmes clés dans les deux.
- Parsers = fonctions pures, jamais d'accès disque ; sens routes → controllers → services →
  parsers.
- Lecture seule : ni `USDX_DIR` ni `THEMES_DIR` ne sont modifiés ; tests sur `test/fixtures/`
  ou `createThemeDirs()` (dossier temporaire).
- Aucune nouvelle dépendance npm ; CSP stricte (pas de script/style en ligne, pas d'attribut
  `style=`).
- Noms de texture comparés **en respectant la casse**, comme `TSkin.GetTextureFileName`
  (USkins.pas) et `textureFile()` de `src/parsers/skinFile.js`.
- Le contrôle porte sur la **version enregistrée** du thème et des skins (comme « Tester dans
  le jeu »), pas sur les modifications en attente.
- Une tâche n'est finie que si `npm run lint` et `npm test` passent.
- Commits Conventional Commits en français, terminés par
  `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`. Jamais de `git push`.

## Points de vigilance (relecture)

1. **Même fichier sous deux noms de texture**, l'un utilisé, l'autre non : le compte rendu de
   « Tester dans le jeu » doit dire « À corriger » (union des usages) — test dans la tâche 1
   (`verdictFor` avec deux noms).
2. **Casse différente** entre `Tex = optionsbg` et la clé `OptionsBG` du skin : le jeu ne
   trouve pas l'image → `optionsbg` « À corriger » (non déclarée), `OptionsBG` sans usage —
   test dans la tâche 1.
3. **Héritage** : une texture posée sur `[DefaultFadeButton]` n'est utilisée que par les
   sections qui en héritent ; la section `Default…` elle-même n'est jamais un usage — test
   dans la tâche 1.
4. **BaseTheme introuvable** : le contrôle se fait sur le thème seul, sans erreur 500 — test
   dans la tâche 2.
5. **Thème inconnu** dans l'URL : 404 `THEME_NOT_FOUND` — test dans la tâche 3.

---

### Task 1: parser `textureUsage.js`

**Fichiers :**

- Créer : `src/parsers/textureUsage.js`
- Test : `test/parsers/textureUsage.test.js`
- Modifier : `docs/superpowers/specs/2026-12-12-verification-images-design.md` (règle 1 :
  « casse ignorée » devient « casse respectée, comme GetTextureFileName »)

**Interfaces :**

- Consomme : `parseIni`, `sectionEntries` (`iniFile.js`) ; `createSectionResolver`,
  `readInherited` (`sectionResolver.js`) ; `textureFile`, type `SkinFile` (`skinFile.js`).
- Produit :
  - `type ScreenKey = 'all' | 'loading' | 'main' | 'name' | 'songSelection' | 'sing' |
    'score' | 'highScores' | 'options' | 'optionsSub' | 'stats' | 'about' | 'jukebox' |
    'jukeboxPlaylist' | 'editor' | 'party' | 'partyTournament' | 'popupCheck' | 'popupError' |
    'popupSearch' | 'popupSongMenu' | 'popupPause' | 'popupHelp' | 'popupInsertUser' |
    'popupSendScore' | 'popupScoreDownload' | 'other'`
  - `type TextureUse = { screen: ScreenKey, section: string | null }` (section `null` :
    chargée par le code du jeu)
  - `type ImageVerdict = 'fix' | 'harmless'`
  - `type ImageCheckItem = { texture: string, file: string | null, verdict: ImageVerdict,
    uses: TextureUse[] }` (`file` `null` : demandée mais non déclarée dans le skin)
  - `export const SCREEN_KEYS: readonly ScreenKey[]`
  - `export function screenOfSection(section: string): ScreenKey | null`
  - `export function textureUses(themeIni: IniFile, baseIni: IniFile | null): Map<string, TextureUse[]>`
  - `export function verdictFor(textures: string[], uses: Map<string, TextureUse[]>): { verdict: ImageVerdict, uses: TextureUse[] }`
  - `export function checkSkinImages(skin: SkinFile, uses: Map<string, TextureUse[]>, missingFiles: ReadonlySet<string>): ImageCheckItem[]`

- [ ] **Étape 1 : écrire les tests qui échouent**

```js
const THEME = `[DefaultFadeButton]
Tex = Button
FadeTex = ButtonFade
[MainButtonSolo]
Inherits = DefaultFadeButton
[MainButtonSoloText1]
Text = SING_SING
FadeText = 1
[SongMenuSelectSlide1]
TexSBG = Rectangle
[OptionsBackground]
Tex = OptionsBG
[OptionsStatic1]
Tex = optionsbg
`;
const BASE = `[OptionsBackground]
Tex = OldBG
[LoadingStatic1]
Tex = Leiste1
`;
const uses = textureUses(parseIni(THEME), parseIni(BASE));

it('screenOfSection : préfixe le plus long, casse ignorée', () => {
  assert.equal(screenOfSection('MainButton1'), 'main');
  assert.equal(screenOfSection('mainbackground'), 'main');
  assert.equal(screenOfSection('SongJumptoButtonSearchText'), 'popupSearch');
  assert.equal(screenOfSection('SongMenuButton1'), 'popupSongMenu');
  assert.equal(screenOfSection('SongRouletteCover'), 'songSelection');
  assert.equal(screenOfSection('ScoreDownloadPopupStatic1'), 'popupScoreDownload');
  assert.equal(screenOfSection('ScoreFourPPlayer1Static1'), 'score');
  assert.equal(screenOfSection('OptionsSubArea'), 'optionsSub');
  assert.equal(screenOfSection('OptionsButtonGame'), 'options');
  assert.equal(screenOfSection('PartyTournamentPlayerBackground'), 'partyTournament');
  assert.equal(screenOfSection('PausePopUpStatic'), 'popupPause');
  assert.equal(screenOfSection('SingLyricsDuetP1'), 'sing');
  assert.equal(screenOfSection('DefaultFadeButton'), null);
  assert.equal(screenOfSection('Bidule'), 'other');
});

it('textureUses : clés Tex*, héritage, BaseTheme masqué, Text ignoré', () => {
  assert.deepEqual(uses.get('ButtonFade'), [{ screen: 'main', section: 'MainButtonSolo' }]);
  assert.deepEqual(uses.get('Button'), [{ screen: 'main', section: 'MainButtonSolo' }]);
  assert.deepEqual(uses.get('Rectangle'), [
    { screen: 'popupSongMenu', section: 'SongMenuSelectSlide1' },
  ]);
  assert.deepEqual(uses.get('OptionsBG'), [{ screen: 'options', section: 'OptionsBackground' }]);
  assert.deepEqual(uses.get('optionsbg'), [{ screen: 'options', section: 'OptionsStatic1' }]);
  assert.deepEqual(uses.get('Leiste1'), [{ screen: 'loading', section: 'LoadingStatic1' }]);
  assert.equal(uses.has('OldBG'), false);
  assert.equal(uses.has('SING_SING'), false);
  assert.equal(uses.has('1'), false);
});

it('textureUses : textures chargées par le code du jeu', () => {
  assert.deepEqual(uses.get('Rating_3'), [{ screen: 'score', section: null }]);
  assert.deepEqual(uses.get('SongCover'), [
    { screen: 'songSelection', section: null },
    { screen: 'jukebox', section: null },
  ]);
  assert.deepEqual(uses.get('NoAvatar_P6'), [
    { screen: 'name', section: null },
    { screen: 'score', section: null },
  ]);
  assert.deepEqual(uses.get('Cursor'), [{ screen: 'all', section: null }]);
});

it('verdictFor : union des usages de plusieurs noms', () => {
  assert.deepEqual(verdictFor(['Inconnue'], uses), { verdict: 'harmless', uses: [] });
  assert.deepEqual(verdictFor(['Inconnue', 'Leiste1'], uses), {
    verdict: 'fix',
    uses: [{ screen: 'loading', section: 'LoadingStatic1' }],
  });
});

it('checkSkinImages : manquantes, non déclarées, tri À corriger puis Sans effet', () => {
  const skin = parseSkin(
    parseIni('[Textures]\nOptionsBG = a.mov\nMissing = b.jpg\nMainBG = c.jpg\nEmpty =\n'),
  );
  const items = checkSkinImages(skin, uses, new Set(['a.mov', 'b.jpg']));
  const byName = (name) => items.find((item) => item.texture === name);
  assert.deepEqual(byName('OptionsBG'), {
    texture: 'OptionsBG',
    file: 'a.mov',
    verdict: 'fix',
    uses: [{ screen: 'options', section: 'OptionsBackground' }],
  });
  assert.deepEqual(byName('Missing'), {
    texture: 'Missing',
    file: 'b.jpg',
    verdict: 'harmless',
    uses: [],
  });
  assert.deepEqual(byName('optionsbg'), {
    texture: 'optionsbg',
    file: null,
    verdict: 'fix',
    uses: [{ screen: 'options', section: 'OptionsStatic1' }],
  });
  assert.equal(byName('ButtonFade')?.file, null);
  assert.equal(byName('MainBG'), undefined);
  assert.equal(byName('Empty'), undefined);
  const verdicts = items.map((item) => item.verdict);
  assert.ok(verdicts.lastIndexOf('fix') < verdicts.indexOf('harmless'));
  const fixNames = items.filter((item) => item.verdict === 'fix').map((item) => item.texture);
  assert.deepEqual(
    fixNames,
    [...fixNames].sort((a, b) => a.localeCompare(b, 'en')),
  );
});
```

- [ ] **Étape 2 : lancer les tests, vérifier l'échec**

Commande : `node --test test/parsers/textureUsage.test.js`
Attendu : échec, module `src/parsers/textureUsage.js` introuvable.

- [ ] **Étape 3 : écrire `src/parsers/textureUsage.js`**

Valeurs fixées par la conception :

- **Clé de texture** : nom de clé qui correspond à `/(?:tex|texsbg|texture)$/i` (prend `Tex`,
  `TexSBG`, `FadeTex`, `DTex`, `FirstTexture` ; laisse `Text`, `Texts`, `FadeText`,
  `TextSize`).
- **Préfixes → écran** (préfixe le plus long qui commence le nom de section, casse ignorée) :
  `Loading` loading ; `Main` main ; `Name` name ; `SongJumpto` popupSearch ; `SongMenu`
  popupSongMenu ; `Song` songSelection ; `Sing` sing ; `ScoreDownloadPopup`
  popupScoreDownload ; `Score` score ; `HighScores` highScores ; `OptionsSub` optionsSub ;
  `OptionsNetworkLegend` optionsSub ; `Options` options ; `StatMain` stats ; `StatDetail`
  stats ; `AboutMain` about ; `JukeboxPlaylist` jukeboxPlaylist ; `Jukebox` jukebox ; `Edit`
  editor ; `PartyTournament` partyTournament ; `Party` party ; `CheckPopup` popupCheck ;
  `ErrorPopup` popupError ; `PausePopUp` popupPause ; `HelpPopup` popupHelp ;
  `InsertUserPopup` popupInsertUser ; `SendScorePopup` popupSendScore ; `Default` → `null`
  (lue seulement à travers `Inherits`) ; aucun préfixe → `'other'`.
- **Textures du code d'USDX** (relevé du 2026-12-12 dans UGraphic.pas, ULyrics.pas,
  UScreenScore.pas, UScreenSong.pas, UScreenJukebox.pas, UScreenName.pas, UScreenPopup.pas,
  UScreenOptionsJukebox.pas), dans cet ordre :
  - `all` : Cursor, Cursor_Pressed, Select_ArrowLeft, Select_ArrowRight
  - `sing` : NotePerfectStar, NoteStar, Ball, LyricHelpBar, TimeBar, SingBarBack, SingBarBar,
    SingBarFront, LineBonusBack, GrayLeft, GrayMid, GrayRight, NotePlainLeft, NotePlainMid,
    NotePlainRight, NoteBGLeft, NoteBGMid, NoteBGRight, les 9 mêmes suivies de `Rap`
    (GrayLeftRap…NoteBGRightRap), ScoreBG
  - `score` : Rating_0 à Rating_7, ScoreLevel_Dark, ScoreLevel_Dark_Round, ScoreLevel_Light,
    ScoreLevel_Light_Round, ScoreLevel_Lightest, ScoreLevel_Lightest_Round
  - `songSelection` puis `jukebox` : SongCover ; `jukebox` : JukeboxTimeBar
  - `name` puis `score` : NoAvatar_P1 à NoAvatar_P6
  - `popupScoreDownload` : ProgressBar ; `optionsSub` : Picker
- **`textureUses`** : pour chaque nom de section du thème (ordre du fichier) puis de la base
  (sections absentes du thème), prendre la chaîne `resolver.sectionList(nom)` ; si
  `screenOfSection(nom)` vaut `null`, passer ; sinon, pour chaque clé de texture présente dans
  une section de la chaîne, `readInherited(chaîne, clé)` non vide → usage
  `{ screen, section: nom }` sous ce nom de texture. Puis ajouter les usages du code
  (`section: null`). Usages sans doublon (`screen` + `section`), dans l'ordre d'ajout.
- **`checkSkinImages`** : une entrée par nom de texture du skin (première occurrence, valeur
  non vide) dont le fichier est dans `missingFiles` ; une entrée `file: null` par nom de
  `uses` pour lequel `textureFile(skin, nom)` vaut `null`. Tri : `fix` d'abord, puis
  `texture.localeCompare(…, 'en')`.

- [ ] **Étape 4 : lancer les tests, vérifier qu'ils passent**

Commande : `node --test test/parsers/textureUsage.test.js`
Attendu : tous les tests passent.

- [ ] **Étape 5 : corriger la règle 1 de la conception** (casse respectée), puis
      `npm run lint` et `npm test` verts.

- [ ] **Étape 6 : commit**

```bash
git add src/parsers/textureUsage.js test/parsers/textureUsage.test.js docs/superpowers/specs/2026-12-12-verification-images-design.md
git commit -m "feat: usages des textures d'un thème, écran par écran"
```

---

### Task 2: service `imageCheck.js`

**Fichiers :**

- Créer : `src/services/imageCheck.js`
- Test : `test/services/imageCheck.test.js`

**Interfaces :**

- Consomme : `textureUses`, `checkSkinImages`, `ImageCheckItem` (tâche 1) ;
  `ThemeLibrary.findTheme`, `ThemeLibrary.locateTexture`, `ThemeEntry`, `SkinEntry`
  (`themeLibrary.js`).
- Produit :
  - `type SkinImageReport = { skin: string, images: ImageCheckItem[] }`
  - `type ImageCheck = { check: (theme: ThemeEntry) => Promise<SkinImageReport[]> }`
  - `export function createImageCheck({ library }: { library: ThemeLibrary }): ImageCheck`

- [ ] **Étape 1 : écrire les tests qui échouent** (même mise en place que
      `test/services/gameDeploy.test.js` : `createThemeDirs()`, bibliothèque
      `[dirs.workDir, dirs.usdxThemes]`)

```js
it('NouvelAn : vidéo absente utilisée, images inutilisées, texture non déclarée', async () => {
  const [report] = await checker.check(theme('NouvelAn'));
  assert.equal(report.skin, '2026');
  const byName = (name) => report.images.find((item) => item.texture === name);
  assert.deepEqual(byName('OptionsBG'), {
    texture: 'OptionsBG',
    file: '../Modern/[bg-video]ribbon.mov',
    verdict: 'fix',
    uses: [{ screen: 'options', section: 'OptionsBackground' }],
  });
  assert.deepEqual(byName('Missing'), {
    texture: 'Missing',
    file: '[bg-main]absente.jpg',
    verdict: 'harmless',
    uses: [],
  });
  assert.deepEqual(byName('Escape'), {
    texture: 'Escape',
    file: '../../../secret.txt',
    verdict: 'harmless',
    uses: [],
  });
  assert.deepEqual(byName('MainIcon'), {
    texture: 'MainIcon',
    file: null,
    verdict: 'fix',
    uses: [{ screen: 'main', section: 'MainStatic1' }],
  });
  // Trouvées (dans le skin ou dans Modern du jeu) : absentes du rapport.
  assert.equal(byName('Button'), undefined);
  assert.equal(byName('MainBG'), undefined);
});

it('BaseTheme introuvable : contrôle sur le thème seul, sans erreur', async () => {
  await mkdir(path.join(dirs.workDir, 'Seul'));
  await dirs.write(
    'Seul.ini',
    '[Theme]\nName = Seul\nUS_Version = USD 110\nBaseTheme = Absent\nDefaultSkin = S\n[MainBackground]\nTex = MainBG\n',
  );
  await dirs.write(
    'Seul/S.ini',
    '[Skin]\nTheme = Seul\nName = S\n[Textures]\nMainBG = absente.jpg\n',
  );
  await library.load();
  const [report] = await checker.check(theme('Seul'));
  assert.deepEqual(
    report.images.find((item) => item.texture === 'MainBG'),
    {
      texture: 'MainBG',
      file: 'absente.jpg',
      verdict: 'fix',
      uses: [{ screen: 'main', section: 'MainBackground' }],
    },
  );
});
```

(Vérifier `[Theme]` contre `parseThemeHeader` / `test/fixtures/themes/NouvelAn.ini` pour les
clés exactes du thème `Seul`.)

- [ ] **Étape 2 : lancer les tests, vérifier l'échec**

Commande : `node --test test/services/imageCheck.test.js`
Attendu : échec, module introuvable.

- [ ] **Étape 3 : écrire `createImageCheck`**

Base : `theme.header.baseTheme ? library.findTheme(theme.header.baseTheme)?.ini ?? null :
null`. Un rapport par skin, dans l'ordre de `theme.skins`. Fichiers manquants : valeurs non
vides de `skin.skin.textures` pour lesquelles `await library.locateTexture(skin, file)` vaut
`null` (une recherche par valeur distincte).

- [ ] **Étape 4 : lancer les tests, vérifier qu'ils passent**

Commande : `node --test test/services/imageCheck.test.js`
Attendu : tous passent.

- [ ] **Étape 5 : `npm run lint` et `npm test` verts, puis commit**

```bash
git add src/services/imageCheck.js test/services/imageCheck.test.js
git commit -m "feat: vérification des images des skins d'un thème"
```

---

### Task 3: route `GET /api/themes/:theme/image-check`

**Fichiers :**

- Modifier : `src/app.js` (créer `imageChecker = createImageCheck({ library })`, le passer à
  `createApiRouter`)
- Modifier : `src/routes/api.js` (dépendance `imageChecker`, route
  `router.get('/themes/:theme/image-check', themes.imageCheck)`)
- Modifier : `src/controllers/themesController.js` (6ᵉ paramètre `imageChecker` de
  `createThemesController`, méthode `imageCheck`)
- Test : `test/controllers/themesController.test.js`

**Interfaces :**

- Consomme : `ImageCheck.check` (tâche 2).
- Produit : `GET /api/themes/:theme/image-check` → `200 { data: { skins: SkinImageReport[] } }`
  ; thème inconnu → `404 { error: { code: 'THEME_NOT_FOUND' } }`.

- [ ] **Étape 1 : écrire les tests qui échouent**

```js
it('GET /image-check : verdicts par skin, sans chemin du disque', async () => {
  const res = await request(app.baseUrl, '/api/themes/NouvelAn/image-check');
  assert.equal(res.status, 200);
  const [report] = res.json.data.skins;
  assert.equal(report.skin, '2026');
  assert.equal(report.images.find((i) => i.texture === 'OptionsBG').verdict, 'fix');
  assert.equal(res.text.includes(dirs.workDir), false);
});

it('GET /image-check : thème inconnu → 404', async () => {
  const res = await request(app.baseUrl, '/api/themes/Inconnu/image-check');
  assert.equal(res.status, 404);
  assert.equal(res.json.error.code, 'THEME_NOT_FOUND');
});
```

- [ ] **Étape 2 : lancer, vérifier l'échec** — `node --test test/controllers/themesController.test.js`
      ; attendu : 404 sur la première (route absente).

- [ ] **Étape 3 : écrire la route et `imageCheck(req, res)`** : `await library.ensureLoaded()`,
      `library.findTheme(String(req.params.theme))`, 404 sinon (même `sendError` que les autres
      méthodes), puis `res.json({ data: { skins: await imageChecker.check(theme) } })`. Mettre à
      jour le JSDoc de `createApiRouter` et de `createThemesController`.

- [ ] **Étape 4 : lancer, vérifier que ça passe** ; puis `npm run lint` et `npm test` verts.

- [ ] **Étape 5 : commit**

```bash
git add src/app.js src/routes/api.js src/controllers/themesController.js test/controllers/themesController.test.js
git commit -m "feat: route de vérification des images d'un thème"
```

---

### Task 4: verdict des images introuvables de « Tester dans le jeu »

**Fichiers :**

- Modifier : `src/services/gameDeploy.js`
- Test : `test/services/gameDeploy.test.js`

**Interfaces :**

- Consomme : `textureUses`, `verdictFor`, `TextureUse`, `ImageVerdict` (tâche 1).
- Produit : `DeployResult.missingImages: Array<{ file: string, verdict: ImageVerdict, uses:
  TextureUse[] }>`, triées par `file` comme aujourd'hui.

- [ ] **Étape 1 : adapter le test existant** (« copie le thème et son dossier… ») :

```js
missingImages: [
  { file: '../../../secret.txt', verdict: 'harmless', uses: [] },
  { file: '../Modern/[bg-video]ribbon.mov', verdict: 'fix', uses: [{ screen: 'options', section: 'OptionsBackground' }] },
],
```

- [ ] **Étape 2 : lancer, vérifier l'échec** — `node --test test/services/gameDeploy.test.js`.

- [ ] **Étape 3 : modifier `addParentImages`** : retenir, pour chaque fichier manquant, les
      noms de texture qui le désignent (clé de l'entrée `[Textures]`, tous skins copiés
      confondus) ; à la fin, `verdictFor(noms, textureUses(theme.ini, baseIni))` avec `baseIni`
      trouvé comme dans la tâche 2 (passer `theme` à `addParentImages`). Mettre à jour le
      typedef `DeployResult`.

- [ ] **Étape 4 : lancer, vérifier que ça passe** ; `npm run lint` et `npm test` verts (le
      test de route `game-copy`, s'il compare `missingImages`, suit le nouveau format).

- [ ] **Étape 5 : commit**

```bash
git add src/services/gameDeploy.js test/services/gameDeploy.test.js
git commit -m "feat: gravité des images introuvables lors de la copie dans le jeu"
```

---

### Task 5: interface (menu Thème, fenêtre, compte rendu)

**Fichiers :**

- Créer : `public/js/imageCheckText.js` (pur, testable) et `public/js/imageCheck.js` (fenêtre)
- Test : `test/public/imageCheckText.test.js`
- Modifier : `public/js/api.js`, `public/js/main.js`, `public/index.html`,
  `public/locales/en.json`, `public/locales/fr.json`, `public/css/…` seulement si une classe
  manque (réutiliser `game-copy-list`, `edit-hint`, `warning-text`)

**Interfaces :**

- Consomme : route de la tâche 3 ; format `missingImages` de la tâche 4.
- Produit :
  - `api.js` : `export const getImageCheck = (theme) => getJson(\`/themes/${encodeURIComponent(theme)}/image-check\`)`
  - `imageCheckText.js` : `export function describeUses(uses: TextureUse[], t: (key: string,
    params?: object) => string): string` — usages groupés par écran dans l'ordre d'arrivée :
    `« <écran> : <section>, <section> ; <écran> »` (écran seul pour les usages du code,
    `section: null`) ; liste vide → chaîne vide.
  - `imageCheck.js` : `export function openImageCheck(theme: string): Promise<void>`

- [ ] **Étape 1 : écrire le test qui échoue** (`t` factice qui renvoie la clé)

```js
const t = (key) => key;
it('describeUses : groupé par écran, écran seul pour le code du jeu', () => {
  assert.equal(
    describeUses(
      [
        { screen: 'main', section: 'MainButtonSolo' },
        { screen: 'main', section: 'MainButtonMulti' },
        { screen: 'score', section: null },
      ],
      t,
    ),
    'gameScreens.main : MainButtonSolo, MainButtonMulti ; gameScreens.score',
  );
  assert.equal(describeUses([], t), '');
});
```

- [ ] **Étape 2 : lancer, vérifier l'échec** — `node --test test/public/imageCheckText.test.js`.

- [ ] **Étape 3 : écrire `describeUses`**, relancer : vert.

- [ ] **Étape 4 : textes `en` / `fr`** (mêmes clés ; `locales.test.js` le vérifie) :
  - `menu.imageCheck` : « Check images… » / « Vérifier les images… »
  - `imageCheck.title` : « Theme images » / « Images du thème »
  - `imageCheck.hint` : « Saved version of the theme. » / « Version enregistrée du thème. »
  - `imageCheck.fix` : « To fix ({n}): the game will not show these images » / « À corriger
    ({n}) : le jeu n'affichera pas ces images »
  - `imageCheck.harmless` : « No effect ({n}): nothing uses them » / « Sans effet ({n}) : rien
    ne les utilise »
  - `imageCheck.allFound` : « All images were found. » / « Toutes les images sont trouvées. »
  - `imageCheck.undeclared` : « not in the skin » / « absente du skin »
  - `imageCheck.skin` : « Skin {name} » / « Skin {name} »
  - `gameCopy.harmless` : « no effect » / « sans effet »
  - `gameScreens.<ScreenKey>` pour les 27 clés de `SCREEN_KEYS`, par exemple fr : all « Tous
    les écrans », loading « Chargement », main « Menu principal », name « Noms des joueurs »,
    songSelection « Choix des chansons », sing « Chant », score « Score », highScores
    « Meilleurs scores », options « Options », optionsSub « Sous-écrans d'options », stats
    « Statistiques », about « À propos », jukebox « Jukebox », jukeboxPlaylist « Jukebox :
    playlist », editor « Éditeur », party « Mode Fête », partyTournament « Tournoi »,
    popupCheck « Fenêtre de question », popupError « Fenêtre d'erreur », popupSearch
    « Recherche », popupSongMenu « Menu de la chanson », popupPause « Pause », popupHelp
    « Aide », popupInsertUser « Nouvel utilisateur », popupSendScore « Envoi du score »,
    popupScoreDownload « Téléchargement des scores », other « Autre ».

- [ ] **Étape 5 : HTML** — dans le menu Thème, après `menu-font-apply` :
      `<li><hr class="dropdown-divider" /></li>` puis
      `<li><button id="menu-image-check" type="button" class="dropdown-item" disabled data-i18n="menu.imageCheck">Check images…</button></li>`
      ; fenêtre `#image-check-dialog` sur le modèle de `#game-copy-dialog` (titre, `#image-check-hint`,
      conteneur `#image-check-body`, bouton OK `data-bs-dismiss`), `modal-dialog-scrollable`.

- [ ] **Étape 6 : `openImageCheck(theme)`** — appelle `getImageCheck`, remplit
      `#image-check-body` avec `textContent` uniquement (pas d'`innerHTML` avec des données) :
      par skin (titre `imageCheck.skin` seulement s'il y a plusieurs skins), un paragraphe
      `imageCheck.fix` + liste, puis `imageCheck.harmless` + liste ; chaque ligne :
      `<file ou imageCheck.undeclared> (<texture>) — <describeUses>` ; aucun élément :
      `imageCheck.allFound`. Erreur réseau : même affichage d'erreur que les autres appels de
      `main.js`.

- [ ] **Étape 7 : `main.js`** — clic sur `menu-image-check` → `openImageCheck(preview.theme)` ;
      bouton activé quand un thème est affiché (même endroit que l'activation de
      `menu-game-copy`, sans la condition « modifiable »). Dans `showGameCopyResult`, chaque
      image introuvable s'affiche `« <file> — <describeUses> »` si `verdict === 'fix'`, sinon
      `« <file> — <gameCopy.harmless> »` ; mettre à jour le JSDoc de `copyThemeToGame`
      (`api.js`) et de `showGameCopyResult`.

- [ ] **Étape 8 : vérifier dans le navigateur** — `preview_start` (configuration de
      `.claude/launch.json`), choisir NouvelAn, Thème → Vérifier les images… : OptionsBG
      « À corriger — Options : OptionsBackground », Missing et Escape « Sans effet » ; pas
      d'erreur dans la console ; capture d'écran.

- [ ] **Étape 9 : `npm run lint` et `npm test` verts, puis commit**

```bash
git add public/js/imageCheckText.js public/js/imageCheck.js public/js/api.js public/js/main.js public/index.html public/locales/en.json public/locales/fr.json test/public/imageCheckText.test.js
git commit -m "feat: fenêtre Vérifier les images et gravité dans le compte rendu de copie"
```

---

### Task 6: PLAN.md

**Fichiers :** Modifier : `PLAN.md`

- [ ] **Étape 1** : dans § 8 octies, ajouter un point « Thème → Vérifier les images… »
      (verdicts À corriger / Sans effet, écran déduit du préfixe de section, textures chargées par
      le code d'USDX, version enregistrée ; verdict repris dans le compte rendu de « Tester dans
      le jeu ») ; mettre à jour le nombre de tests de la ligne « Avancement » avec celui que
      donne `npm test`.
- [ ] **Étape 2** : `npm run lint` et `npm test` verts, puis commit
      `docs: vérification des images dans le PLAN`.
