# Écrans À propos, Statistiques et Jukebox — plan d'implémentation

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** dessiner et rendre modifiables 5 nouveaux écrans d'USDX dans leur état
d'ouverture : À propos, Statistiques (accueil, détail), Jukebox (choix de la playlist,
lecture avec la liste ouverte).

**Architecture:** un module de scène pur par écran dans `src/parsers/screens/`, bâti sur
`menuElements.js` / `drawList.js` et les aides de `partyScreens.js` (`basicElements`,
`slidePrimitives`, `namedButton`) et `quitPopup.js` (`popupButton`) ; enregistré dans
`SCREEN_SECTIONS` / `SCENE_BUILDERS` ; onglets dans `public/index.html`. Deux briques
communes d'abord : les formats Delphi (`%0:s`) côté serveur et les sauts de ligne `\n` côté
rendu.

**Tech Stack:** Node ≥ 22.9 ESM, `node:test`, Express 5, Canvas 2D, Bootstrap 5, Biome.

**Spec:** `docs/superpowers/specs/2026-12-19-ecrans-apropos-stats-jukebox-design.md`

## Global Constraints

- Branche `feat/ecrans-apropos-stats-jukebox` (déjà créée depuis `feat/masquer-elements`).
- Parsers = fonctions pures, jamais d'accès disque ; aucune nouvelle dépendance npm.
- Aucun texte d'interface en dur : clés dans `public/locales/en.json` et `fr.json`.
- CSP stricte : pas de script ni de style en ligne dans le HTML.
- Lecture seule de `USDX_DIR` et `THEMES_DIR` : tests sur `test/fixtures/` uniquement ;
  dans l'aperçu, ne jamais enregistrer ni importer.
- Une tâche est finie quand `npm run lint` et `npm test` passent ; commits Conventional
  Commits en français, trailer `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- Référence : code d'USDX (master) cité par la spec ; ordre de dessin `TMenu.DrawFG`
  (groupes, statiques, textes, boutons, listes) sauf la Lecture du Jukebox (ordre propre).
- Données d'exemple fixes (spec) ; elles ne sont jamais écrites dans un fichier.
- Commentaires du code en français.

## Review Focus

1. Thème dérivé (NouvelAn) sans ces sections : tout vient de Modern par BaseTheme ; thème
   sans aucune de ces sections : écran vide, aucun plantage.
2. Thème sans `[StatDetailTextList1]` : aucune ligne, un avertissement, pas d'exception.
3. Textes existants sans `\n` : rendu inchangé (même découpage, même zone cliquable).
4. Paramètre `stat` invalide (`'9'`, `'abc'`, absent) : Meilleurs scores.
5. Ligne 4 du Jukebox sélectionnée puis déplacée : la valeur écrite est le `Y` du thème de
   `JukeboxSongDescription` (pas le Y dessiné de la ligne 4).

---

### Task 1: Formats Delphi et sauts de ligne `\n`

**Files:**

- Create: `src/utils/delphiFormat.js`, `public/js/textLines.js`
- Modify: `public/js/sceneRenderer.js` (`drawTextPrimitive`, `wrapText`)
- Test: `test/utils/delphiFormat.test.js`, `test/public/textLines.test.js`

**Interfaces:**

- Produces: `formatDelphi(format: string, args: (string | number)[]): string` ;
  `splitLineBreaks(text: string): string[]` (coupe sur la suite littérale `\n`, chaque
  morceau sans espaces autour, comme `Trim` de TText.SetText ; texte sans `\n` → `[text]`).

- [ ] **Step 1: Write the failing tests**
  - `delphiFormat.test.js` :
    - `'index et type'` : `formatDelphi('%0:s - %1:d', ['Anna', 7420])` → `'Anna - 7420'`.
    - `'zéros à gauche'` : `formatDelphi('%0:.2d/%1:.2d/%2:d', [1, 1, 2026])` →
      `'01/01/2026'`.
    - `'sans index : rang suivant'` : `formatDelphi('%s%.2d', ['-', 5])` → `'-05'`.
    - `'argument manquant : format laissé tel quel'` : `formatDelphi('%3:s', ['a'])` →
      `'%3:s'`.
    - `'%% donne %'`.
  - `textLines.test.js` :
    - `'sans \\n : une ligne'` : `splitLineBreaks('Bonjour  le monde')` →
      `['Bonjour  le monde']`.
    - `'\\n coupe et retire les espaces'` : `splitLineBreaks('Page 1 sur 3 \\n (10 entrées)')`
      → `['Page 1 sur 3', '(10 entrées)']`.
    - `'\\n \\n : ligne vide'` : `splitLineBreaks('a\\n \\nb')` → `['a', '', 'b']`.

- [ ] **Step 2: Run them to see them fail**
      Run: `node --test test/utils/delphiFormat.test.js test/public/textLines.test.js`
      Expected: FAIL (modules introuvables).

- [ ] **Step 3: Implement both modules**, puis dans `sceneRenderer.js` : `drawTextPrimitive`
      passe par `splitLineBreaks` ; un texte sans `W` et sans `\n` garde le chemin d'une ligne ;
      sinon chaque morceau est coupé par `wrapText` si `W > 0`, et toutes les lignes sont
      empilées avec `lineStep` (la zone renvoyée couvre toutes les lignes).

- [ ] **Step 4: Run them to see them pass** — même commande, Expected: PASS ; puis
      `npm test` — Expected: tout passe (aucun écran existant ne change).

- [ ] **Step 5: Lint, commit** `feat: formats Delphi et sauts de ligne \n des textes`

### Task 2: Écran À propos

**Files:**

- Create: `src/parsers/screens/aboutScreen.js`
- Modify: `src/parsers/screenBackground.js` (`SCREEN_SECTIONS.about = 'AboutMain'`,
  `BACKGROUND_PREFIXES.about = 'bg-about'`, `BUTTON_IMAGE_PREFIXES.about = 'about'`),
  `src/services/previewService.js` (`SCENE_BUILDERS.about`), `public/index.html` (onglet
  `tab-about` après Options), `public/js/screenTabs.js` (typedef `ScreenId`),
  `public/js/backgroundName.js` (3 tables + `ELEMENT_SECTION_PREFIXES.about = 'AboutMain'`),
  locales (`screens.about` « About » / « À propos »), fixtures (`test/fixtures/themes/Modern.ini` :
  sections `AboutMain…` de Modern ; `test/fixtures/languages/*.ini` : `ABOUT_OVERVIEW`)
- Test: `test/parsers/screens/aboutScreen.test.js`

**Interfaces:**

- Produces: `buildAboutScene(context: ThemeContext): Primitive[]`.

- [ ] **Step 1: Write the failing tests** (contexte Modern des fixtures, langue French)
  - `'présentation traduite avant les textes numérotés'` : le premier texte de la scène vient
    de `AboutMainTextOverview` et vaut `translate('ABOUT_OVERVIEW')` ; les textes
    `AboutMainText<n>` suivent.
  - `'Crédits sélectionné, Retour non'` : le bouton `AboutMainButtonCredits` est dessiné
    sélectionné (couleur `Color`), `AboutMainButtonExit` non.
  - `'thème sans ces sections : scène vide'`.

- [ ] **Step 2: Run them to see them fail**
      Run: `node --test test/parsers/screens/aboutScreen.test.js` — Expected: FAIL.

- [ ] **Step 3: Implement `buildAboutScene`** d'après `UScreenAbout.pas` (Create, OnShow) :
      groupes et statiques (`basicElements(context, 'AboutMain')`), présentation puis textes,
      boutons Crédits (sélectionné) et Retour.

- [ ] **Step 4: Run them to see them pass** — même commande, Expected: PASS.

- [ ] **Step 5: Wire the screen**, puis `npm test` — Expected: tout passe (parité de
      `backgroundName.test.js` comprise).

- [ ] **Step 6: Check in the preview** (`preview_start uswtm-dev`, Modern puis un thème du
      dossier de travail, rien enregistré) : onglet, texte coupé à la largeur `W`, clic sur un
      bouton → son panneau, console sans erreur.

- [ ] **Step 7: PLAN.md (§ 8 septies ✓), lint, commit** `feat: écran À propos`

### Task 3: Statistiques — accueil et détail, liste « Type »

**Files:**

- Create: `src/parsers/screens/statScreens.js`
- Modify: les mêmes tables que la tâche 2 pour `statMain` (`StatMain`) et `statDetail`
  (`StatDetail`) : fonds `bg-stat`, images `stat` ; `SCENE_BUILDERS` ;
  `src/services/previewService.js` et `src/controllers/themesController.js` (option `stat`
  transmise comme `rating`) ; `public/js/api.js` (`stat` dans `getPreview` / `postPreview`) ;
  `public/index.html` (intertitre « Statistiques » avec `tab-statMain`, `tab-statDetail` ;
  champ `stat-type-field` avec la liste `stat-type`, 4 choix) ; `public/js/main.js` (liste
  visible sur Statistiques : Détail seulement, valeur gardée, `GROUP_TITLE_KEYS` pour le titre
  « Statistiques : Détail ») ; locales (`screens.statGroup`, `screens.statMain`,
  `screens.statDetail`, `screens.statType`, `screens.statScores`, `…Singers`, `…Songs`,
  `…Bands`) ; fixtures (sections `StatMain…`, `StatDetail…` de Modern avec 10
  `StatDetailTextList<n>` ; clés `STAT_*`, `SING_EASY/MEDIUM/HARD`, `SING_OPTIONS_EXIT`,
  `SING_OPTIONS_NETWORK_DESC` en anglais et en français)
- Test: `test/parsers/screens/statScreens.test.js`, `test/services/previewService.test.js`
  (option `stat`)

**Interfaces:**

- Consumes: `formatDelphi` (tâche 1) ; `popupButton` (quitPopup.js) pour le texte d'un bouton
  sans texte (`AddButtonText(14, 20, …)`).
- Produces: `buildStatMainScene(context)`, `buildStatDetailScene(context)` ;
  `STAT_TYPES: readonly ('scores' | 'singers' | 'songs' | 'bands')[]` ;
  `statType(value: unknown): number` (0 à 3, sinon 0) ; `context.stat` lu par
  `buildStatDetailScene`.

- [ ] **Step 1: Write the failing tests**
  - `'accueil : présentation en 5 morceaux séparés par \\n \\n'` : le texte de
    `StatMainTextOverview` vaut
    `formatDelphi(translate('STAT_OVERVIEW_INTRO'), [translate('US_VERSION'), 1, 1, 2026])`
    `+ '\\n \\n' +` le morceau chansons `[1250, 412, 838, 300, 'Queen', 'Bohemian Rhapsody']`
    `+ '\\n \\n' +` le morceau joueurs `[6, 'Anna', 7420, 'Marc', 9870]`.
  - `'accueil : Scores sélectionné'` ; `'bouton sans texte : description du jeu'` (thème dérivé
    qui vide `[StatMainButtonScoresText1]` → texte `translate('STAT_DESC_SCORES')` ; Retour sans
    texte → `translate('SING_OPTIONS_EXIT')`).
  - `'détail : 10 lignes de meilleurs scores, page 1 sur 3'` : titre
    `translate('STAT_DESC_SCORES')` ; ligne 1 = `formatDelphi(STAT_FORMAT_SCORES,
    [chanteur, score, translate('SING_MEDIUM'), artiste, titre, date])` avec la date formatée
    par `STAT_FORMAT_DATE` ; page = `formatDelphi(STAT_PAGE, [1, 3, 10, 27])` ; Page suivante
    sélectionné.
  - `'détail : type 2 = chansons favorites'` (`context.stat = 2`) : titre
    `STAT_DESC_SONGS`, lignes `STAT_FORMAT_SONGS`.
  - `'statType : invalide → 0'` : `statType('9')`, `statType('abc')`, `statType(undefined)`
    → 0 ; `statType('3')` → 3.
  - `'détail sans lignes : avertissement, pas d'exception'` (thème dérivé sans
    `StatDetailTextList`).
  - `'Retour du détail sans texte : description Réseau'` → `SING_OPTIONS_NETWORK_DESC`.
  - `previewService.test.js` : `'option stat transmise au détail'`.

- [ ] **Step 2: Run them to see them fail**
      Run: `node --test test/parsers/screens/statScreens.test.js test/services/previewService.test.js`
      Expected: FAIL.

- [ ] **Step 3: Implement** d'après `UScreenStatMain.pas` (Create, SetOverview, Format…) et
      `UScreenStatDetail.pas` (Create, SetPage, SetTitle). Données d'exemple : celles de la
      spec ; 27 entrées par type, scores et nombres décroissants. Liste vide : aucune ligne et
      un avertissement de `themeWarning.js` (nouvelle clé de message dans les locales).

- [ ] **Step 4: Run them to see them pass** — même commande, Expected: PASS.

- [ ] **Step 5: Wire the screens, la liste Type et le paramètre `stat`**, puis `npm test` —
      Expected: tout passe.

- [ ] **Step 6: Check in the preview** : présentation sur plusieurs lignes, 4 types dans la
      liste, titre de la barre d'état, clic sur une ligne → panneau Texte, console sans erreur.

- [ ] **Step 7: PLAN.md (§ 8 septies ✓), lint, commit** `feat: écrans Statistiques`

### Task 4: Jukebox — choix de la playlist et lecture

**Files:**

- Create: `src/parsers/screens/jukeboxScreens.js`
- Modify: les mêmes tables pour `jukeboxPlaylist` (`JukeboxPlaylist`) et `jukebox`
  (`Jukebox`) : fonds `bg-jukebox`, images `jukebox` ; `SCENE_BUILDERS` ;
  `public/index.html` (4ᵉ groupe d'onglets `group-jukebox`, liste `screen-list-jukebox`) ;
  `public/js/main.js` (`GROUP_TITLE_KEYS` : « Jukebox : … ») ; locales
  (`screens.groupJukebox`, `screens.jukeboxPlaylist`, `screens.jukebox`) ; fixtures
  (sections `JukeboxPlaylist…` et `Jukebox…` de Modern ; clés `PARTY_PLAYLIST_ALL`,
  `JUKEBOX_SONGLIST`, `JUKEBOX_FIND`, `JUKEBOX_SORT`, `OPTION_VALUE_ARTIST`)
- Test: `test/parsers/screens/jukeboxScreens.test.js`

**Interfaces:**

- Consumes: `slidePrimitives`, `basicElements` (partyScreens.js) ; les paroles d'exemple de
  `singScreen.js` (`SAMPLE_LINE`, `SAMPLE_NEXT_LINE`).
- Produces: `buildJukeboxPlaylistScene(context)`, `buildJukeboxScene(context)` ;
  `JUKEBOX_LYRIC_BARS` (haute `{x: 40, y: 490, w: 720, h: 52}`, basse `{x: 40, y: 540,
  w: 720, h: 52}`).

- [ ] **Step 1: Write the failing tests**
  - `'playlist : Toutes les chansons sélectionnée, puis ---'` : `JukeboxPlaylistSelectPlayList`
    sélectionnée, choix `translate('PARTY_PLAYLIST_ALL')`, flèche droite seulement ;
    `…SelectPlayList2` choix `'---'`, non sélectionnée.
  - `'lecture : ordre de dessin du jeu'` : les sections apparaissent dans l'ordre
    `JukeboxTimeBackground`, `JukeboxTimeProgress`, `JukeboxSongListBackground`,
    `JukeboxSongCover`, `JukeboxSongListUp`, `JukeboxSongListDown`, `JukeboxListText`,
    `JukeboxCountText`, `JukeboxFind`, `JukeboxSort`, `JukeboxRepeat`, `JukeboxRandom`,
    `JukeboxLyric`, `JukeboxSongListClose`, `JukeboxOptions`, `JukeboxSongListFixPin`,
    `JukeboxPlayPause`, `JukeboxSongDescription` ; paroles avant la liste ; aucune section
    `JukeboxStatic<n>`, `JukeboxText<n>`, `JukeboxSongMenu…`, `JukeboxSongOptions…`,
    `JukeboxStaticActualSong…`.
  - `'lecture : 10 lignes, 1re sélectionnée'` : 10 boutons `JukeboxSongDescription` à
    `Y + H × i` ; ligne 1 sélectionnée, textes blancs ; Text1 « Artiste - Titre », Text2 vide ;
    compteur `'1/25'`.
  - `'lecture : chaque ligne garde le Y du thème dans l'éditeur'` : la ligne 4 a
    `editable.y === Y` de la section (et non `Y + 3H`).
  - `'lecture : Tri et Recherche'` : Text1 du Tri = `translate('OPTION_VALUE_ARTIST')` ;
    Text1 de la Recherche vide, Text2 = `translate('JUKEBOX_FIND')`.
  - `'lecture : barre d'avancement'` : rectangle de `JukeboxTimeProgress` à sa couleur
    (zone modifiable), puis avancement à 40 % de sa largeur, couleur de
    `JukeboxSongMenuTimeProgress`.
  - `'lecture : pochette position seulement, image SongCover, alpha 0,7'` : `editable.kind`
    propre (onglet Organiser seul).
  - `'thème sans ces sections : paroles seules'`.

- [ ] **Step 2: Run them to see them fail**
      Run: `node --test test/parsers/screens/jukeboxScreens.test.js` — Expected: FAIL.

- [ ] **Step 3: Implement** d'après `UScreenJukeboxPlaylist.pas` (Create) et
      `UScreenJukebox.pas` (Create, Draw, DrawPlaylist), `UDraw.pas` (SingDrawJukebox,
      SingDrawJukeboxTimeBar). Rectangle `JukeboxTimeProgress` : `AddStaticColorRectangle` =
      image fixe sans texture, type Plain (vérifier son rendu dans `UMenuStatic` / `UTexture`
      et ledger la décision). Fond : `[JukeboxBackground]` du thème s'il existe, sinon noir.
      Pochette : comme celle du choix des chansons (`SongCover`), `editable.kind` à ajouter
      dans `drawList.js`, `editState.js` (`TABS_BY_KIND` : `['arrange']`), `editPanel.js`
      (libellé), `index.html` (`data-for` des champs X, Y, W, H) — sur le modèle de
      `volumeBar`.

- [ ] **Step 4: Run them to see them pass** — même commande, Expected: PASS.

- [ ] **Step 5: Wire the screens and the Jukebox group tab**, puis `npm test` — Expected: tout
      passe.

- [ ] **Step 6: Check in the preview** : 4 groupes d'onglets, les 2 écrans dessinés, clic sur
      la ligne 4 → `JukeboxSongDescription`, pochette → onglet Organiser seul, import d'image
      proposé `[jukebox]…` (fenêtre annulée), console sans erreur.

- [ ] **Step 7: PLAN.md et README, lint, commit** `feat: écrans du Jukebox`
  - PLAN.md : § 8 septies, ligne Jukebox scindée (choix de la playlist ✓, lecture liste
    ouverte ✓, menu de la chanson et options —) ; nouveau § 8 decies (À propos, Statistiques,
    Jukebox : choix et limites de la spec) ; compteur de tests de « Avancement ».
  - README.md / README-fr.md : écrans ajoutés à la liste, « quatre onglets Écrans / Popups /
    Fête / Jukebox ».

## Closing checks

- Run: `npm run lint` — Expected: « No fixes applied ».
- Run: `npm test` — Expected: 0 échec.
- Aperçu : les 5 écrans avec NouvelAn (dossier de travail), sans enregistrer ; serveur
  d'aperçu arrêté à la fin.
