# Écrans Noms des joueurs, Fête, Tournoi et Aide — plan d'implémentation

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** dessiner et rendre modifiables 9 nouveaux écrans d'USDX : Noms des joueurs, les 3
écrans Fête, les 4 écrans du Tournoi et le popup Aide, dans leur état d'ouverture.

**Architecture:** un module de scène pur par écran dans `src/parsers/screens/`, bâti sur
`menuElements.js` (lecture des sections) et `drawList.js` (primitives) ; enregistré dans
`SCREEN_SECTIONS` / `SCENE_BUILDERS` ; onglet dans `public/index.html`. L'Aide ajoute une
primitive `help` mise en page par le navigateur (largeur des textes mesurée par le canvas).

**Tech Stack:** Node ≥ 22.9 ESM, `node:test`, Express 5, Canvas 2D, Bootstrap 5, Biome.

**Spec:** `docs/superpowers/specs/2026-12-14-ecrans-fete-aide-design.md`

## Global Constraints

- Branche `feat/ecrans-fete-aide` créée depuis `feat/popups-erreur-pause-menu`.
- Parsers = fonctions pures, jamais d'accès disque ; aucune nouvelle dépendance npm.
- Aucun texte d'interface en dur : clés dans `public/locales/en.json` et `fr.json`.
- CSP stricte : pas de script ni de style en ligne dans le HTML.
- Lecture seule de `USDX_DIR` et `THEMES_DIR` : tests sur `test/fixtures/` uniquement.
- Une tâche est finie quand `npm run lint` et `npm test` passent ; commits Conventional
  Commits en français, trailer `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- Référence de comportement : code d'USDX (master), fichiers nommés dans chaque tâche ;
  ordre de dessin `TMenu.DrawFG` comme les écrans existants (statiques, textes, boutons, puis
  listes de choix), le Z n'est pas utilisé.
- Exemples fixes (spec) : noms par défaut d'UIni (`Player<n>`, `Team<n>`), couleurs
  `GetPlayerColor` / `GetPlayerLightColor`, aucun vrai avatar ni vrai mode de plugin.

## Review Focus

1. Thème dérivé (NouvelAn) sans ces sections : tout vient de Modern par `Inherits` /
   BaseTheme ; thème sans BaseTheme et sans ces sections : écran vide, aucun plantage.
2. Liste **Joueurs** changée sur Noms des joueurs (1, 2, 3, 4, 6) : autant d'emplacements,
   le cadre « joueur courant » reste sur le joueur 1, valeur invalide = 1.
3. Langue du jeu French : le titre de l'Aide est traduit (`MSG_HELP_TITLE`), le texte vient
   de l'anglais (French.ini n'a pas de `[ID_001]`).
4. Modification d'une section en double dans Modern (`[HelpPopupSelectVolAudio]` deux fois) :
   l'aperçu montre la nouvelle valeur.
5. Import d'une image sur un écran Fête / Tournoi : préfixe `[party]` / `[tournament]`, nom
   proposé sans le préfixe de section de l'écran (`PartyTournamentRoundsTextNameBlock1Player1Img`
   → `TextNameBlock1Player1Img`).

---

### Task 1: Écran Noms des joueurs

**Files:**

- Create: `src/parsers/screens/nameScreen.js`
- Modify: `src/parsers/screenBackground.js` (`SCREEN_SECTIONS.name = 'Name'`,
  `BACKGROUND_PREFIXES.name = 'bg-name'`, `BUTTON_IMAGE_PREFIXES.name = 'name'`),
  `src/services/previewService.js` (`SCENE_BUILDERS.name`), `src/parsers/colorTable.js`
  (export de la table des 16 couleurs du jeu), `public/index.html` (onglet après Menu principal,
  champ Joueurs séparé de la Note), `public/js/screenTabs.js` (typedef `ScreenId`),
  `public/js/backgroundName.js` (3 tables + `ELEMENT_SECTION_PREFIXES.name = 'Name'`),
  `public/js/main.js` (liste Joueurs visible sur Score **et** Noms des joueurs),
  `public/locales/en.json`, `fr.json` (`screens.name` : « Player names » / « Noms des joueurs »),
  `PLAN.md` (§ 8 septies : ✓, paragraphe court), `test/fixtures/themes/Modern.ini` (sections
  `Name…` copiées de Modern), `test/fixtures/languages/*.ini` (clés utilisées)
- Test: `test/parsers/screens/nameScreen.test.js`, `test/public/backgroundName.test.js`
  (parité déjà en place), `test/parsers/colorTable.test.js`

**Interfaces:**

- Produces: `buildNameScene(context: ThemeContext): Primitive[]` ;
  `GAME_PLAYER_COLORS: readonly { dark: [n,n,n], light: [n,n,n] }[]` (16 entrées,
  `GetPlayerColor` / `GetPlayerLightColor` 1 à 16, 0-255) et
  `gamePlayerColor(index: number, light?: boolean): Rgb01` (index 1 à 16, autre → 1)
  dans `colorTable.js` ; `context.players` lu avec `playerCount` de `scoreScreen.js`.

- [ ] **Step 1: Write the failing tests** (`nameScreen.test.js`, contexte Modern des fixtures)
  - `'1 joueur : emplacement 1, nom Player1, liste du nombre sélectionnée'` : la scène contient
    `T:Player1` (texte de `NamePlayerSelectStatic1Text`) et pas `Player2` ; le bouton
    `NamePlayerButtonName` porte le texte `Player1` (sans « | ») ; la liste
    `NameSelectPlayerCount` est la seule sélectionnée, choix affiché `'1'`.
  - `'listes : couleur et niveau du joueur 1'` : choix affichés
    `translate('OPTION_VALUE_BLUE')` et `translate('OPTION_VALUE_MEDIUM')`.
  - `'Joueurs = 3 : trois emplacements, cadre courant sur le joueur 1'` : textes `Player1`
    à `Player3` ; l'image de `NamePlayerSelectCurrent` a
    `x = X(NamePlayerSelectStatic1) + X(NamePlayerSelectCurrent)`.
  - `'Joueurs invalide (5) : 1 joueur'`.
  - `'avatars : image « sans avatar » teintée, carrousel de Count places'` : l'avatar de
    l'emplacement 1 a `editable.kind === 'avatar'` ; le carrousel compte `Count`
    (`NamePlayerScrollAvatar`, 5 par défaut) images, celle du centre à la taille de
    `NamePlayerAvatar`, les autres plus étroites.
  - `colorTable.test.js` : `gamePlayerColor(2)` = `[230/255, 0, 0]`,
    `gamePlayerColor(2, true)` = `[245/255, 162/255, 162/255]`, `gamePlayerColor(99)` = bleu.

- [ ] **Step 2: Run them to see them fail**
      Run: `node --test test/parsers/screens/nameScreen.test.js test/parsers/colorTable.test.js`
      Expected: FAIL (module `nameScreen.js` introuvable, export absent).

- [ ] **Step 3: Implement `buildNameScene` in `src/parsers/screens/nameScreen.js`**
      D'après `UScreenName.pas` (Create, OnShow, RefreshPlayers, SetAvatarScroll,
      ChangeSelectPlayerPosition, Draw) et `UThemes.pas` (ThemeName). Dessin : statiques
      `NameStatic<n>`, textes `NameText<n>`, emplacements visibles (`NamePlayerSelectStatic<i>`,
      son `Text` = `Player<i>`, son `Avatar` = image « sans avatar » du skin chargée par
      UScreenName, à défaut `NoAvatar_P<i>` comme `avatarPrimitives` de l'écran Score, teintée
      de la couleur du joueur `DefaultPlayerColors`), boutons `NamePlayerSelectCurrent`,
      `NamePlayerButtonAvatar`, `NamePlayerButtonName`, carrousel (formules de
      `SetAvatarScroll`, `AvatarCurrent = 0`, `Int` 1 au centre et 0,7 ailleurs, non modifiable),
      puis les 3 listes (une seule valeur, flèches : `oneItemOnly` / `showArrows`).
      Ajouter `GAME_PLAYER_COLORS` / `gamePlayerColor` dans `colorTable.js` (table de la spec).

- [ ] **Step 4: Run the tests to see them pass**
      Run: `node --test test/parsers/screens/nameScreen.test.js test/parsers/colorTable.test.js`
      Expected: PASS.

- [ ] **Step 5: Wire the screen** (tables serveur et navigateur, `SCENE_BUILDERS`, onglet,
      typedef, locales, champ Joueurs sur les deux écrans) puis
      Run: `npm test` — Expected: tout passe (dont la parité de `backgroundName.test.js`).

- [ ] **Step 6: Check in the preview** (`preview_start uswtm-dev`, thème Modern puis un thème
      du dossier de travail, sans rien enregistrer) : l'onglet s'affiche, Joueurs 1 → 6 change
      les emplacements, un clic sur un bouton ou une liste ouvre son panneau, console sans erreur.

- [ ] **Step 7: Update PLAN.md, lint, commit**
      Run: `npm run lint` — Expected: « No fixes applied ».
      `git commit -m "feat: écran Noms des joueurs"`

### Task 2: Onglet Fête — Options, Joueurs / équipes, Manches

**Files:**

- Create: `src/parsers/screens/partyScreens.js`
- Modify: les mêmes tables que la tâche 1 pour `partyOptions` (`PartyOptions`),
  `partyPlayer` (`PartyPlayer`), `partyRounds` (`PartyRounds`) : fonds `bg-party`, images
  `party` ; `public/index.html` (3ᵉ groupe d'onglets `data-screen-group="party"`, liste
  `screen-list-party`), locales (`screens.groupParty` « Party » / « Fête »,
  `screens.partyOptions`, `screens.partyPlayer`, `screens.partyRounds`), `PLAN.md`,
  fixtures (sections `Party…` de Modern, clés de langue)
- Test: `test/parsers/screens/partyScreens.test.js`

**Interfaces:**

- Consumes: `gamePlayerColor` (tâche 1).
- Produces: `buildPartyOptionsScene`, `buildPartyPlayerScene`, `buildPartyRoundsScene`,
  chacune `(context: ThemeContext) => Primitive[]`.

- [ ] **Step 1: Write the failing tests**
  - `'Options : Mode sélectionné, Classique, Facile, toutes les chansons, ---'` : choix
    affichés `translate('PARTY_MODE_CLASSIC')`, `translate('SING_EASY')`,
    `translate('PARTY_PLAYLIST_ALL')`, `'---'` ; seule `PartyOptionsSelectMode` sélectionnée,
    sans flèche gauche (premier choix).
  - `'Joueurs : 2 équipes d'un joueur'` : textes de boutons `Team1`, `Player1`, `Team2`,
    `Player5` et aucun autre ; listes `PartyPlayerSelectTeams` (`'2'`, sélectionnée),
    `SelectPlayers1` et `SelectPlayers2` (`'1'`) ; `SelectPlayers3` absente ; boutons de
    l'équipe 1 aux couleurs `gamePlayerColor(1)` (DColor) / `gamePlayerColor(1, true)` (Color),
    équipe 2 avec l'index 2.
  - `'Manches : 7 manches, mode hasard'` : `PartyRoundsSelectRoundCount` affiche `'7'`
    (sélectionnée) ; 7 listes `PartyRoundsSelectRound1…7` libellées
    `translate('PARTY_SELECTMODE')` avec `%d` remplacé par 1…7, choix
    `translate('MODE_RANDOM_NAME')`.

- [ ] **Step 2: Run them to see them fail**
      Run: `node --test test/parsers/screens/partyScreens.test.js` — Expected: FAIL.

- [ ] **Step 3: Implement the three builders** d'après `UScreenPartyOptions.pas`,
      `UScreenPartyPlayer.pas` (UpdateInterface, TeamColorButton), `UScreenPartyRounds.pas`
      (UpdateInterface) ; chaque écran commence par ses `…Static<n>` et `…Text<n>`.

- [ ] **Step 4: Run them to see them pass** — même commande, Expected: PASS.

- [ ] **Step 5: Wire the screens and the Party group tab**, puis `npm test` — Expected: PASS.

- [ ] **Step 6: Check in the preview** : 3 groupes d'onglets, chaque écran Fête dessiné,
      sélection d'un bouton et d'une liste, import d'image proposé `[party]…` (fenêtre annulée).

- [ ] **Step 7: PLAN.md, lint, commit** `feat: écrans du mode Fête`

### Task 3: Tournoi — Joueurs, Options, Manches, Vainqueur

**Files:**

- Create: `src/parsers/screens/tournamentScreens.js`
- Modify: tables pour `tournamentPlayer` (`PartyTournamentPlayer`), `tournamentOptions`
  (`PartyTournamentOptions`), `tournamentRounds` (`PartyTournamentRounds`), `tournamentWin`
  (`PartyTournamentWin`) : fonds `bg-tournament`, images `tournament` ; `public/index.html`
  (sous-titre « Tournoi » et 4 sous-onglets `screen-tab-sub` dans la liste Fête), locales
  (`screens.tournamentGroup`, `screens.tournamentPlayer`, `…Options`, `…Rounds`, `…Win`),
  `PLAN.md`, fixtures
- Test: `test/parsers/screens/tournamentScreens.test.js`

**Interfaces:**

- Consumes: `gamePlayerColor` (tâche 1).
- Produces: `buildTournamentPlayerScene`, `buildTournamentOptionsScene`,
  `buildTournamentRoundsScene`, `buildTournamentWinScene`, `(context) => Primitive[]`.

- [ ] **Step 1: Write the failing tests**
  - `'Joueurs : 2 joueurs, noms traduits'` : liste `'2'` sélectionnée ; boutons
    `Player1Name` et `Player2Name` seulement, textes `` `${translate('OPTION_VALUE_PLAYER')} 1` ``
    et `… 2`.
  - `'Options : seule la finale, 1 manche'` : une seule liste,
    `PartyTournamentOptionsSelectRoundsFinal`, choix `'1'`, sélectionnée.
  - `'Manches : 8 joueurs sur les boutons 0, 3, 4, 7, 8, 11, 12, 15'` : boutons dessinés =
    sections `…TextNameBlock1Player1, 4, 5, 8` et `…Block2Player1, 4, 5, 8`, textes
    `Joueur 1` à `Joueur 8` dans cet ordre ; marqueur `P1` à
    `x = X(NextPlayers) + X(bouton 0) + W(bouton 0)`, `P2` sur le bouton 3 ; bouton 0 seul
    sélectionné (couleurs du joueur 1), bouton 3 aux couleurs du joueur 2 ; premiers
    éléments = rectangles du tableau (`kind 'rect'`), tirets de 50 × 5 blancs à 0,4 pour les
    16 places, puis les traits colorés de la phase 0 et 1 (alpha 1).
  - `'Vainqueur : deux noms, 1 à 0, fonds aux couleurs des joueurs'` : textes `Joueur 1`,
    `Joueur 2`, `1`, `0` ; `StaticBGPlayer1` teinté `gamePlayerColor(1)`, `StaticBGPlayer2`
    `gamePlayerColor(4)` (DefaultPlayerColors : joueur 2 = jaune).

- [ ] **Step 2: Run them to see them fail**
      Run: `node --test test/parsers/screens/tournamentScreens.test.js` — Expected: FAIL.

- [ ] **Step 3: Implement the four builders** d'après `UScreenPartyTournamentPlayer.pas`,
      `…Options.pas`, `…Rounds.pas` (OnShow pour 8 joueurs après `PartyTournament.Clear` : phase
      1, duel boutons 0 et 3 ; `DrawGridBlock1/2`, `DrawLinePlayer1/2` ; dessin
      `DrawBG, DrawGrid, DrawFG`) et `…Win.pas`. Le tableau : `RectPrimitive` ; à noter, le
      bloc 2 prend la hauteur du bouton de gauche de même rang (code du jeu).

- [ ] **Step 4: Run them to see them pass** — même commande, Expected: PASS.

- [ ] **Step 5: Wire the screens**, puis `npm test` — Expected: PASS.

- [ ] **Step 6: Check in the preview** : les 4 sous-onglets, tableau à 8 joueurs lisible,
      sélection d'un nom, console sans erreur.

- [ ] **Step 7: PLAN.md, lint, commit** `feat: écrans du Tournoi`

### Task 4: Popup Aide

**Files:**

- Create: `src/parsers/helpFile.js`, `src/parsers/screens/helpPopup.js`
- Modify: `src/services/languageLibrary.js` (`help(name, id)`),
  `src/controllers/themesController.js` (aide `ID_001` passée à `buildPreview`),
  `src/services/previewService.js` (`options.help` → `context.help`, `SCENE_BUILDERS.help`),
  `src/parsers/menuElements.js` (typedef `ThemeContext.help`), `src/parsers/drawList.js`
  (typedef `HelpPrimitive` dans `Primitive`), `src/parsers/screenBackground.js` (`help: 'Main'`,
  fond `bg-main`, images `popup-help`), `public/js/sceneRenderer.js` (`drawHelpPrimitive`),
  `public/js/backgroundName.js` (`help: 'HelpPopup'`), `public/index.html` (onglet Aide dans
  Popups), locales (`screens.help` « Help » / « Aide »), `PLAN.md`, fixtures
  (`[ID_001]` et `[Keymap]` dans `test/fixtures/languages/English.ini`)
- Test: `test/parsers/helpFile.test.js`, `test/parsers/screens/helpPopup.test.js`,
  `test/services/languageLibrary.test.js` (nouveau, dossier de langues des fixtures), `test/parsers/themeEdits.test.js`

**Interfaces:**

- Produces:
  - `parseHelp(text: string, id: string): HelpEntry | null` (texte brut du fichier de
    langue : les clés en double sont gardées, comme `ReadSectionValues`), avec
    `HelpEntry = { title: string, description: string, subs: { title: string, lines: string[] }[],
    sections: { name: string, rows: { keys: string, description: string }[] }[] }` ;
    noms de touches traduits par `[Keymap]` du même fichier et mis en forme comme
    `THelp.GetHelpStr` (UHelp.pas).
  - `languageLibrary.help(name, id): Promise<HelpEntry | null>` : langue choisie, sinon
    English (comme `THelp.SetHelpID`).
  - `HelpPrimitive = { kind: 'help', title: string, entry: HelpEntry }` ;
    `buildHelpPopupScene(context): Primitive[]`.

- [ ] **Step 1: Write the failing tests**
  - `helpFile.test.js` : `'ID_001 : titre, description, sous-titres, sections et touches'`
    (valeurs de la fixture) ; `'clé en double gardée'` (deux `SEC_010`) ; `'ID absent : null'`.
  - `languageLibrary.test.js` : `'French sans ID_001 : aide anglaise'`.
  - `helpPopup.test.js` : `'menu principal dessous, aide, 4 barres de volume'` : éléments
    `under` du menu principal, une primitive `help` de titre
    `` `${translate('MSG_HELP_TITLE')}: Main Menu` ``, puis les listes
    `HelpPopupSelectVolAudio` (100), `…Vocals` (100), `…Sfx` (100), `…Preview` (30),
    Audio sélectionnée ; rien de `[HelpPopupBackground]`, `HelpPopupStatic<n>`,
    `HelpPopupButton1` ; une liste de largeur 0 n'est pas dessinée ; `context.help` absent :
    pas de primitive `help`, pas d'erreur.
  - `themeEdits.test.js` : `'section en double : la modification compte'` — modifier `X` de
    `[HelpPopupSelectVolAudio]` (présente deux fois) change la valeur relue par `parseIni`.

- [ ] **Step 2: Run them to see them fail**
      Run: `node --test test/parsers/helpFile.test.js test/parsers/screens/helpPopup.test.js test/services/languageLibrary.test.js test/parsers/themeEdits.test.js`
      Expected: FAIL (modules absents ; le test des sections en double peut déjà passer :
      il le documente alors).

- [ ] **Step 3: Implement** `parseHelp` (UHelp.pas), `help()` du service, le passage par le
      contrôleur et `buildPreview`, `buildHelpPopupScene` (UScreenPopup.pas : TScreenPopupHelp
      Create, ShowPopup, SyncVolumeSliders, dessin des barres de volume) et, côté navigateur,
      `drawHelpPrimitive` qui reproduit `TScreenPopupHelp.Draw` (cadre 25 / 120 / 770 / 575,
      fond gris 0,2 à 80 %, titre 36, description 24 style 1, sous-titres 24 et lignes 20,
      sections 28 centrées, tableau des touches colonnes 25 / 298 / 770, lignes de 22, retour
      à la ligne mesuré, partie visible sans défilement).

- [ ] **Step 4: Run them to see them pass** — même commande, Expected: PASS.

- [ ] **Step 5: Wire the tab**, puis `npm test` — Expected: PASS.

- [ ] **Step 6: Check in the preview** : onglet Aide en French et English, texte d'aide
      lisible dans le cadre, case « Afficher l'écran dessous », clic sur une barre de volume →
      panneau de liste de choix, console sans erreur.

- [ ] **Step 7: PLAN.md (§ 8 septies et nombre de tests), lint, commit**
      `feat: popup Aide`
