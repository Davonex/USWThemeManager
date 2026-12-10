# Interface « à la draw.io » — plan d'implémentation

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal :** réorganiser la page en éditeur type draw.io (menus Fichier | Thème | Paramètres,
écrans à gauche en onglets Écrans / Popups, aperçu zoomable avec grille magnétique au centre,
propriétés de l'élément sélectionné à droite, barre d'état en bas).

**Architecture :** on garde les modules existants et on change surtout `index.html`,
`app.css` et le câblage de `main.js`. Nouveaux petits modules : `zoom.js` / `viewport.js`
(zoom et défilement), `grid.js` (calculs + dessin de la grille), `settings.js` (réglages de la
grille en `localStorage`), `themePanel.js` (panneau offcanvas du menu Thème). Les calculs sont
des fonctions pures testées dans `test/public/`.

**Tech stack :** HTML + Bootstrap 5.3 (local, déjà présent) + modules ES natifs, Canvas 2D,
`node:test`, Biome. Aucune nouvelle dépendance.

**Spec :** `docs/superpowers/specs/2026-12-10-interface-drawio-design.md` (à lire avec ce plan).

## Global Constraints

- Pas de framework, pas de build, **aucune nouvelle dépendance npm**.
- CSP stricte : aucun `<script>` en ligne, aucun attribut `style=` / `onclick=` ; styles
  dynamiques via `element.style` ou classes.
- Tout texte visible : clé dans `public/locales/en.json` **et** `fr.json` (le test
  `test/public/locales.test.js` exige les mêmes clés et les mêmes variables `{…}`).
- `// @ts-check` + JSDoc dans chaque module ; commentaires en français.
- Une tâche se termine par `npm run lint` et `npm test` verts.
- Aucun changement serveur (`src/`), aucun accès à `USDX_DIR` / `THEMES_DIR` dans les tests.
- Coordonnées « du thème » = écran virtuel USDX **800×600** ; 100 % de zoom = **1024×768**
  pixels CSS (`PREVIEW_SCALE` = 1,28).
- Paliers de zoom : **25, 50, 75, 100, 125, 150, 200, 300, 400 %** ; démarrage en **Ajuster**.
- Grille : afficher **oui**, magnétique **oui**, pas **10** (bornes **2 à 100**), ligne
  renforcée toutes les **5** cases ; moins de **4 px** par case → seules les lignes renforcées.
- Commits Conventional Commits en français, terminés par
  `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`. Le dépôt contient d'autres
  modifications non validées de Davo : **n'ajouter (`git add`) que les fichiers de la tâche**,
  et pour un fichier déjà modifié avant la tâche (ex. `main.js`, `index.html`, `app.css`,
  locales), le signaler dans le rapport plutôt que de le valider en entier : demander à Davo
  avant le premier commit s'il veut d'abord valider son travail en cours.

## Review Focus

1. **Glisser puis zoomer / défiler** : un clic ou un glisser à 50 %, 200 % ou défilé doit
   toucher le même élément et écrire les mêmes X / Y qu'à 100 % (conversions par
   `getBoundingClientRect`). Test : `usdxFromClient` (Task 5).
2. **Texte de bouton aimanté** : X / Y relatifs au bouton ; c'est la position absolue qui
   tombe sur la grille. Test : `snapDrag` avec base non nulle (Task 6).
3. **`localStorage` corrompu ou ancien** (JSON invalide, pas hors bornes, couleur invalide) :
   retour aux valeurs par défaut, jamais d'exception. Test : `normalizeGridSettings` (Task 6).
4. **Modifications en attente + Ouvrir / Nouveau / changer d'écran** : jamais deux fenêtres
   Bootstrap empilées ; « Annuler » ne perd rien. Vérification manuelle listée en Task 2.
5. **Écran sélectionné puis changement d'écran** : la sélection d'une section qui n'existe
   plus redevient « rien » (panneau vide), pas « Écran ». Test : `kindOfSelection` (Task 3).

---

## Fichiers

| Fichier                             | Rôle                                                                     | Tâche   |
| ----------------------------------- | ------------------------------------------------------------------------ | ------- |
| `public/index.html`                 | nouvelle structure (menus, colonnes, barre d'état, fenêtres, offcanvas)  | 1–6     |
| `public/css/app.css`                | grille CSS de la page, menus, barre d'état, zone centrale défilante      | 1–6     |
| `public/js/main.js`                 | câblage                                                                  | 1–6     |
| `public/js/themeSelectors.js`       | thème/skin appliqués par « Ouvrir »                                      | 2       |
| `public/js/screenTabs.js`           | onglets Écrans / Popups                                                  | 3       |
| `public/js/editState.js`            | sélection « rien » / « Écran »                                           | 3       |
| `public/js/editPanel.js`            | panneau vide, entrées « (aucun) » / « Écran », base des textes de bouton | 3, 6    |
| `public/js/previewCanvas.js`        | dessin à n'importe quelle taille de canvas                               | 5       |
| `public/js/appMenu.js`              | entrées de langue dans Paramètres (inchangé sauf emplacement)            | 1       |
| `public/js/previewInfo.js`          | compteur d'avertissements                                                | 4       |
| `public/js/themePanel.js` (nouveau) | offcanvas du menu Thème                                                  | 1       |
| `public/js/zoom.js` (nouveau)       | calculs du zoom (purs)                                                   | 5       |
| `public/js/viewport.js` (nouveau)   | zone centrale : taille du canvas, molette, défilement                    | 5       |
| `public/js/grid.js` (nouveau)       | magnétisme et plan de la grille (purs) + dessin                          | 6       |
| `public/js/settings.js` (nouveau)   | réglages de la grille (`localStorage`)                                   | 6       |
| `public/locales/en.json`, `fr.json` | nouvelles clés                                                           | 1–6     |
| `test/public/*.test.js`             | tests des fonctions pures                                                | 3, 5, 6 |
| `PLAN.md`, `CARTOGRAPHIE.md`        | documentation                                                            | 7       |

---

### Task 1 : Squelette de la page, barre de menus, panneau du menu Thème

**Files :**

- Modify : `public/index.html`, `public/css/app.css`, `public/js/main.js`, `public/js/appMenu.js` (commentaire d'en-tête seulement), locales
- Create : `public/js/themePanel.js`

**Interfaces :**

- Produces : `createThemePanel(element: HTMLElement): { open(name: 'colors' | 'fonts' | 'fontApply'): void }` ;
  structure HTML (ids ci-dessous) utilisée par les tâches suivantes :
  `#menubar`, `#toolbar`, `#side` (colonne gauche), `#stage` (zone centrale, défilante),
  `#preview-frame`, `#preview-canvas`, `#edit-panel`, `#statusbar`.

- [ ] **Step 1 : Structure HTML.** Remplacer `<header>` (menu ☰ + `#theme-toolbar`) par :
  - `<nav id="menubar">` : trois `.dropdown` Bootstrap (`Fichier`, `Thème`, `Paramètres`) ;
    à droite `#current-theme` (texte « thème · skin ») et `#edit-status` (déplacé tel quel).
    - Fichier : `#menu-new` (Nouveau…), `#menu-open` (Ouvrir un thème…), séparateur,
      `#edit-save` (Enregistrer, raccourci affiché « Ctrl+S »), `#edit-save-as`, séparateur,
      `#reload-themes` (Relire les thèmes), `#menu-font-import` (Importer une police…).
      Les ids `edit-save`, `edit-save-as`, `reload-themes` sont gardés : `updateEditButtons`
      et les écouteurs existants continuent de marcher sur des `button.dropdown-item`.
    - Thème : `#menu-colors`, `#menu-fonts`, `#menu-font-apply`.
    - Paramètres : en-tête « Langue » + `#language-items` (déplacé), `#menu-grid` (Grille…),
      séparateur, À propos (`data-bs-target="#about-dialog"`, déplacé).
  - `<div id="toolbar">` : les champs Teinte (`#color-select`) et Langue du jeu
    (`#game-language-select`) actuels, même markup `input-group`.
  - `#theme-select` et `#skin-select` partent dans une nouvelle fenêtre `#open-dialog`
    (`.modal`, formulaire `#open-form`, boutons Annuler / `#open-submit` « Ouvrir »).
  - Nouvelle fenêtre `#new-dialog` (formulaire `#new-form` : `select#new-source`,
    `input#new-name` maxlength 40, `#new-error` `.invalid-feedback`, boutons Annuler /
    `#new-submit` « Créer »). Branchée en Task 2.
  - `<main class="app-main">` : `#side` (contient pour l'instant `#screen-tabs` inchangé et
    `#show-under-field`), `#stage` (contient `#preview-frame` inchangé), `#edit-panel`
    (inchangé).
  - `<footer id="statusbar">` vide pour l'instant (rempli en Tasks 4 et 5).
  - Offcanvas `#theme-panel` : `class="offcanvas offcanvas-end"`, `data-bs-backdrop="false"`,
    `data-bs-scroll="true"`, en-tête avec titre `#theme-panel-title` et bouton ✕
    (`btn-close`, `data-bs-dismiss="offcanvas"`), corps avec trois blocs
    `[data-theme-panel="colors"]` (contient `#palette`, `#theme-colors`, la section
    `#edit-colors` / `#edit-no-colors`), `[data-theme-panel="fonts"]` (`#edit-fonts` +
    `#font-import-open`), `[data-theme-panel="fontApply"]` (`#font-apply-form`).
    Les ids déplacés ne changent pas : `createEditPanel` les retrouve.
  - `#warnings` part dans une fenêtre `#warnings-dialog` (`.modal`, corps = `#warnings`).
  - `#no-themes` : déplacé au-dessus de `#stage` dans la zone centrale.

- [ ] **Step 2 : CSS de la page.** `.app` en grille :
      `grid-template-rows: auto auto 1fr auto` (menus, barre d'outils, main, barre d'état),
      `height: 100dvh; overflow: hidden`. `.app-main` : `display: grid;
  grid-template-columns: 14rem 1fr 17rem; min-height: 0`. `#side` et `#edit-panel` :
      `overflow-y: auto`. `#stage` : `overflow: auto; display: grid; place-items: center;`
      fond gris neutre (`--rideau` ou équivalent existant). Supprimer les règles de `.app-menu`,
      `.app-menu-button`, `.app-toolbar` (padding pour le bouton ☰) et le bloc
      `@media (max-width: 767.98px)` qui empile la page (cible : bureau). Le `#theme-panel`
      prend la largeur de la colonne droite (`--bs-offcanvas-width: 17rem` ou un peu plus).
      `.preview-frame` garde provisoirement sa taille « ajustée » actuelle (règle `container`
      déplacée sur `#stage`) ; la Task 5 la remplace.

- [ ] **Step 3 : `themePanel.js`.** `createThemePanel(element)` : `open(name)` montre le bloc
      `[data-theme-panel=name]`, masque les autres, met le titre (`t('themePanel.<name>')`) et
      appelle `bootstrap.Offcanvas.getOrCreateInstance(element).show()`. Ouvrir une autre entrée
      quand le panneau est déjà ouvert remplace seulement le contenu.

- [ ] **Step 4 : Câblage `main.js`.** `#menu-colors` / `#menu-fonts` / `#menu-font-apply`
      → `themePanel.open(...)`. `#menu-font-import` → même action que `#font-import-open`
      (factoriser en `openFontImport()`). Le gestionnaire de `byId('warnings')` est inchangé.
      Après chaque `loadPreview`, écrire `#current-theme` = `${preview.theme} · ${preview.skin}`
      (vide sans aperçu). `#menu-open` et `#menu-new` : provisoirement `openDialog.show()` /
      désactivé (branchés en Task 2). Raccourci **Ctrl+S** (`keydown`, `event.ctrlKey &&
  event.key === 's'`) : `preventDefault()` puis `save()` si `#edit-save` n'est pas désactivé.

- [ ] **Step 5 : Locales.** Clés `menu.file`, `menu.theme`, `menu.settings`, `menu.new`,
      `menu.openTheme`, `menu.reload`, `menu.fontImport`, `menu.colors`, `menu.fonts`,
      `menu.fontApply`, `menu.grid`, `menu.language`, `themePanel.colors`, `themePanel.fonts`,
      `themePanel.fontApply`, `open.title`, `open.submit`, `newTheme.title`, `newTheme.source`,
      `newTheme.name`, `newTheme.submit`, `warnings.title`, en `en` et `fr`. Supprimer
      `menu.open` (« Menu », bouton ☰ disparu).

- [ ] **Step 6 : Vérifier.** `npm run lint` et `npm test` verts. `npm run dev`, ouvrir
      `http://127.0.0.1:3001` : les trois menus s'ouvrent ; Enregistrer / Enregistrer sous
      s'activent après une modification ; Thème → Couleurs ouvre le panneau à droite sans voile,
      modifier une couleur met l'aperçu à jour pendant que le panneau est ouvert ; Importer une
      police s'ouvre par-dessus le panneau ; langue de l'interface et À propos marchent.

- [ ] **Step 7 : Commit** `feat: barre de menus et panneau du menu Thème`.

### Task 2 : Fichier → Ouvrir un thème… et Nouveau…

**Files :**

- Modify : `public/js/themeSelectors.js`, `public/js/main.js`, `public/index.html` (si besoin), locales

**Interfaces :**

- Consumes : `#open-dialog`, `#new-dialog` (Task 1) ; `saveThemeAs(theme, name, edits, { skin, edits })` (api.js) ; `confirmLeave()` (main.js).
- Produces (ajouts à l'objet renvoyé par `createThemeSelectors`) :
  - `applyThemeChoice(): Promise<boolean>` — applique le thème / skin affichés dans les
    listes (après `beforeThemeChange`) ; false = refusé, les listes reviennent au choix affiché.
  - `revertThemeChoice(): void` — remet dans les listes le thème / skin affichés.
  - `usableThemes(): ThemeSummary[]` — thèmes `isUsable`, dans l'ordre de la liste.

- [ ] **Step 1 : `themeSelectors.js`.** Les écouteurs `change` de `theme` et `skin` ne
      chargent plus rien : `theme` → `refreshSkins()` (liste des skins du thème choisi, teinte
      inchangée : `refreshSkins('', false)`), `skin` → rien. `applyThemeChoice` : mémoriser
      `{theme, skin}` voulus, `confirmChange()` (existant), si refus → `return false` ; sinon
      remettre les valeurs voulues, `refreshSkins(wanted.skin)` puis `emit()` et `return true`.
      Si les valeurs voulues sont identiques au choix affiché : `return true` sans rien faire.
      Mettre à jour le JSDoc du module et de `beforeThemeChange`.

- [ ] **Step 2 : Ouvrir.** Dans `main.js` : `#menu-open` → `openDialog.show()`.
      Soumission de `#open-form` : `preventDefault`, `applyOnClose = true`, `openDialog.hide()`.
      `hidden.bs.modal` sur `#open-dialog` : si `applyOnClose` → `selectors.applyThemeChoice()`
      (qui peut afficher la fenêtre « modifications non enregistrées » : l'autre est déjà fermée),
      sinon `selectors.revertThemeChoice()` ; puis `applyOnClose = false`.

- [ ] **Step 3 : Nouveau.** `#menu-new` → `if (!(await confirmLeave())) return;` **avant**
      d'ouvrir la fenêtre (ainsi jamais deux fenêtres empilées, et une erreur de nom s'affiche
      dans la fenêtre Nouveau). Remplir `#new-source` avec `selectors.usableThemes()` (thème
      affiché présélectionné), `#new-name` = `${source}-copie` sélectionné. Soumission :
      `saveThemeAs(source, name.trim(), {}, { skin: <defaultSkin du thème source>, edits: {} })`,
      puis `newDialog.hide()`, `selectors.rememberTheme(name)`, `await loadThemes()`,
      `flashStatus(t('edit.created', { name }))`. Erreur : même affichage que
      `submitSaveAs` (`#new-error`, `is-invalid`, focus). Factoriser l'affichage d'erreur commun
      avec `submitSaveAs` en `showNameError(input, errorBox, error)`.

- [ ] **Step 4 : Vérifier.** lint + test verts. À la main : (a) Ouvrir, changer de thème →
      la liste des skins suit, l'aperçu ne change pas ; Annuler → retour au thème affiché.
      (b) Avec une modification en attente : Ouvrir → autre thème → Ouvrir : la fenêtre se
      ferme, puis « Enregistrer / Abandonner / Annuler » apparaît ; Annuler garde la
      modification et le thème. (c) Nouveau depuis Modern avec le nom d'un thème existant →
      message d'erreur dans la fenêtre ; avec un nom libre → le thème est créé dans THEMES_DIR
      et ouvert. (Pour ce test, utiliser un nom jetable et le supprimer ensuite à la main —
      le signaler à Davo, l'outil n'écrit que dans THEMES_DIR.)

- [ ] **Step 5 : Commit** `feat: menus Ouvrir un thème et Nouveau`.

### Task 3 : Colonne gauche Écrans / Popups et sélection « rien »

**Files :**

- Modify : `public/index.html`, `public/css/app.css`, `public/js/screenTabs.js`, `public/js/editState.js`, `public/js/editPanel.js`, `public/js/main.js`, locales
- Test : `test/public/editState.test.js`

**Interfaces :**

- Produces (editState.js) :
  - `export const SCREEN_SELECTION = '@screen'` (aucune section USDX ne commence par `@`).
  - `SelectionKind` devient `'none' | 'screen' | 'text' | 'button' | 'static'`.
  - `export function kindOfSelection(section: string | null, imageKind: 'button' | 'static' | null): SelectionKind`
  - `availableTabs('none')` → `[]` ; `chooseTab(current, 'none')` → `current` (cas à
    traiter : liste vide → on garde l'onglet en cours).
- Produces (screenTabs.js) : `initScreenTabs(tabList, panel, onSelect, beforeSelect, groupList)` —
  `groupList` = conteneur des onglets de groupe `[data-screen-group]`.
- Produces (editPanel.js) : `panel.select(section: string | null)` accepte
  `SCREEN_SELECTION` ; `panel.selected()` peut le renvoyer.

- [ ] **Step 1 : Tests `kindOfSelection` / onglets** dans `editState.test.js` :

```js
it('sélection : rien, écran, image, texte', () => {
  assert.equal(kindOfSelection(null, null), 'none');
  assert.equal(kindOfSelection(SCREEN_SELECTION, null), 'screen');
  assert.equal(kindOfSelection('MainButtonSolo', 'button'), 'button');
  assert.equal(kindOfSelection('MainStatic1', 'static'), 'static');
  assert.equal(kindOfSelection('MainText1', null), 'text');
  assert.deepEqual(availableTabs('none'), []);
  assert.equal(chooseTab('arrange', 'none'), 'arrange');
});
```

- [ ] **Step 2 :** `npm test` → échec (`kindOfSelection` non exporté).
- [ ] **Step 3 :** implémenter dans `editState.js` (`TABS_BY_KIND.none = []`).
- [ ] **Step 4 :** `npm test` → vert.

- [ ] **Step 5 : HTML / CSS colonne gauche.** Dans `#side` : un `role="tablist"`
      `#screen-groups` avec deux boutons `[data-screen-group="screens"]` /
      `[data-screen-group="popups"]` (`aria-controls` → `#screen-list-screens` /
      `#screen-list-popups`). `#screen-tabs` (role tablist, aria-orientation vertical) contient
      les deux listes `div#screen-list-screens` (loading, main, options, song, sing, score) et
      `div#screen-list-popups` (search, quit), `role="presentation"`. `#show-under-field` va dans
      `#screen-list-popups`, sous les boutons. Tout le reste de l'ancienne colonne a déjà quitté
      `#side` en Task 1.

- [ ] **Step 6 : `screenTabs.js`.** Garder **un seul** `initTabs` sur `#screen-tabs`
      (8 écrans, un seul actif). Ajouter `initTabs(groupList, { attribute: 'screen-group' })`
      (sans `panel` : chaque groupe montre son propre panneau). Au changement de groupe :
      `tabs.setEnabled(id, visible)` pour chaque écran (les flèches ne vont pas dans le groupe
      caché) — sauf l'écran actif, qui garde `disabled = false`. Au démarrage, le groupe ouvert
      est celui de l'écran actif. Changer de groupe n'appelle pas `onSelect`.

- [ ] **Step 7 : Sélection dans `editPanel.js`.** `kindOf(section)` →
      `kindOfSelection(section, buttonMap.get(section)?.kind ?? null)`. Dans `update` : une
      sélection qui n'est ni `SCREEN_SELECTION` ni une section de l'écran devient `null`. Kind
      `'none'` : masquer tout le contenu du panneau (titre, onglets, panneaux ; envelopper le
      contenu existant de `#edit-panel` dans `#edit-panel-body` et le passer `hidden`) — la
      colonne garde sa largeur. Liste des éléments : première entrée `{ value: '', label:
  t('edit.noElement') }` (« (aucun) »), puis `{ value: SCREEN_SELECTION, label:
  t('edit.screenElement') }`, puis les sections. L'écouteur `change` passe `value || null`.

- [ ] **Step 8 : Clics dans `main.js`.** Clic sur le canvas sans élément →
      `selectText(SCREEN_SELECTION)` ; clic sur `#stage` hors du canvas (cible = `#stage`
      lui-même) → `selectText(null)`. Échap (existant) → `null`. `showSelection()` : pour
      `SCREEN_SELECTION`, cadre sur tout l'écran `{ x: 0, y: 0, w: 800, h: 600 }`. Au
      changement d'écran (`renderScreen` via `onSelect`), `panel.select(null)` avant `update`.

- [ ] **Step 9 : Vérifier.** lint + test verts. À la main : onglets Écrans / Popups, flèches
      au clavier, case « Afficher l'écran dessous » seulement sous Popups ; clic dans le vide de
      l'aperçu → Écran (fond réglable) ; clic dans la zone grise ou Échap → panneau droit vide
      (pas grisé) ; changer d'écran → panneau vide.

- [ ] **Step 10 : Commit** `feat: écrans et popups à gauche, sélection vide`.

### Task 4 : Barre d'état (élément, écran, position, avertissements)

**Files :**

- Modify : `public/index.html`, `public/css/app.css`, `public/js/main.js`, `public/js/previewInfo.js`, locales

**Interfaces :**

- Consumes : `SCREEN_SELECTION`, `#edit-element` (Task 3).
- Produces : `renderWarningCount(button: HTMLButtonElement, count: number): void` (previewInfo.js) ;
  `#statusbar` contient, dans l'ordre : `#status-element` (label + `select#edit-element`
  déplacé du panneau droit), `#status-screen`, `#status-pointer`, `button#status-warnings`
  (ouvre `#warnings-dialog`), puis `#status-zoom` (vide, rempli en Task 5).

- [ ] **Step 1 : HTML / CSS.** Déplacer `.prop-element` (label + `#edit-element`) dans la
      barre d'état. Barre d'état sur une ligne, `--text-small`, séparateurs « · ».
- [ ] **Step 2 : `renderWarningCount`.** Texte `⚠ ${count}`, `title` = `t('warnings.count',
  { n: count })`, `hidden` si 0. Appelé partout où `renderWarnings` l'est (y compris
      `showError`).
- [ ] **Step 3 : `main.js`.** `#status-screen` = `t('screens.<id>')` dans `renderScreen`.
      `mousemove` sur le canvas : `#status-pointer` = `x ${Math.round(x)}  y ${Math.round(y)}`
      (coordonnées de `usdxPoint`) ; `mouseleave` → vide.
- [ ] **Step 4 : Vérifier.** lint + test verts ; à la main : la liste « Élément » sélectionne
      (« (aucun) » vide le panneau, « Écran » montre le fond) ; position affichée en 0–800 ×
      0–600 ; ⚠ n ouvre la liste des avertissements.
- [ ] **Step 5 : Commit** `feat: barre d'état`.

### Task 5 : Zoom

**Files :**

- Create : `public/js/zoom.js`, `public/js/viewport.js`, `test/public/zoom.test.js`
- Modify : `public/js/previewCanvas.js`, `public/js/main.js`, `public/index.html`, `public/css/app.css`, locales

**Interfaces :**

- Produces (zoom.js, purs) :
  - `export const ZOOM_STEPS = Object.freeze([0.25, 0.5, 0.75, 1, 1.25, 1.5, 2, 3, 4])`
  - `export function stepZoom(current: number, direction: 1 | -1): number` — palier voisin
    strictement plus grand / petit ; bornes 0,25 et 4 ; une valeur entre deux paliers (mode
    Ajuster) va au palier suivant dans la direction.
  - `export function fitZoom(areaWidth: number, areaHeight: number): number` — plus grand
    `z` tel que `1024·z ≤ areaWidth` et `768·z ≤ areaHeight` (marge déjà retirée par
    l'appelant), borné à [0,25 ; 4].
  - `export function anchoredScroll(o: { scroll: number, offset: number, pointer: number, oldSize: number, newSize: number }): number`
    — nouveau `scrollLeft` (ou `scrollTop`) qui garde fixe le point sous la souris :
    `offset` = position du cadre dans le contenu défilant, `pointer` = position de la souris
    dans la zone visible. Formule :
    `frac = (scroll + pointer - offset) / oldSize ; return offset + frac * newSize - pointer`.
  - `export function usdxFromClient(clientX: number, clientY: number, rect: { left: number, top: number, width: number, height: number }): { x: number, y: number }`
    (déplace le calcul de `usdxPoint` de main.js ici, pour le tester).
- Produces (viewport.js) : `createViewport({ stage, frame, canvas, onRedraw }): { zoomIn(): void, zoomOut(): void, fit(): void, zoom(): number, isFit(): boolean, onChange(fn: (zoom: number, isFit: boolean) => void): void }` —
  fixe `frame.style.width/height` (px CSS = 1024·z × 768·z), `canvas.width/height` =
  arrondi(px CSS × `devicePixelRatio`), puis appelle `onRedraw()`. Mode Ajuster :
  `ResizeObserver` sur `stage`. Ctrl + molette sur `stage` : `preventDefault()` (écouteur
  `{ passive: false }`), `stepZoom` selon `deltaY`, défilement par `anchoredScroll` ; redessins
  regroupés par `requestAnimationFrame`.
- Produces (previewCanvas.js) : `drawPreview(canvas, screen, emptyMessage)` inchangé de
  signature ; dessine à l'échelle `k = canvas.width / PREVIEW_WIDTH`.

- [ ] **Step 1 : Tests** `test/public/zoom.test.js` :

```js
it('paliers', () => {
  assert.equal(stepZoom(1, 1), 1.25);
  assert.equal(stepZoom(1, -1), 0.75);
  assert.equal(stepZoom(4, 1), 4);
  assert.equal(stepZoom(0.25, -1), 0.25);
  assert.equal(stepZoom(0.9, 1), 1);
  assert.equal(stepZoom(0.9, -1), 0.75);
});
it('ajuster', () => {
  assert.equal(fitZoom(1024, 768), 1);
  assert.equal(fitZoom(2048, 768), 1);
  assert.equal(fitZoom(512, 2000), 0.5);
  assert.equal(fitZoom(100, 100), 0.25);
  assert.equal(fitZoom(10000, 10000), 4);
});
it('le point sous la souris reste fixe', () => {
  // cadre à 0, 1024 px ; souris à 512 px ; zoom × 2 → le même point est à 1024 px
  assert.equal(
    anchoredScroll({ scroll: 0, offset: 0, pointer: 512, oldSize: 1024, newSize: 2048 }),
    512,
  );
});
it('coordonnées du thème quel que soit le zoom', () => {
  assert.deepEqual(usdxFromClient(612, 500, { left: 100, top: 100, width: 1024, height: 768 }), {
    x: 400,
    y: 312.5,
  });
  assert.deepEqual(usdxFromClient(300, 300, { left: 100, top: 100, width: 512, height: 384 }), {
    x: 312.5,
    y: 312.5,
  });
});
```

- [ ] **Step 2 :** `npm test` → échec (module absent).
- [ ] **Step 3 :** écrire `zoom.js`.
- [ ] **Step 4 :** `npm test` → vert.
- [ ] **Step 5 : `previewCanvas.js`.** `k = canvas.width / PREVIEW_WIDTH` ; fond noir et
      image de fond sur `canvas.width × canvas.height` ; message : `ctx.scale(k, k)` puis code
      actuel ; `drawScene(ctx, PREVIEW_SCALE * k, …)`.
- [ ] **Step 6 : `viewport.js` + CSS.** `.preview-frame` : plus de `width: min(…)` ni
      `container` ; taille donnée par `viewport.js`. `.preview-canvas` : `width: 100%;
  height: 100%`. `#stage` : `overflow: auto`, `place-items: center` remplacé par
      `display: grid; place-content: safe center` (centré quand il tient, défilable depuis le bord
      quand il dépasse). Les cadres `#hover-box` / `#selection-box` restent en % : rien à changer.
- [ ] **Step 7 : `main.js`.** Remplacer `usdxPoint` par `usdxFromClient(event.clientX,
  event.clientY, canvas.getBoundingClientRect())`. Extraire de `renderScreen` une fonction
      `drawCurrent()` (seulement `drawPreview` + `hits` + `showSelection`) passée en `onRedraw`.
      Barre d'état `#status-zoom` : boutons `#zoom-out` (−), `#zoom-level` (texte « 100 % »,
      `Ajuster` affiché en plus quand `isFit()`), `#zoom-in` (+), `#zoom-fit` (Ajuster).
      Ctrl + 0 → `fit()`.
- [ ] **Step 8 : Vérifier.** lint + test verts ; à la main : Ajuster suit la fenêtre ; 400 %
      net (texte et images) ; Ctrl + molette garde le point sous la souris ; à 200 % défilé,
      cliquer et glisser un bouton écrit les mêmes X / Y qu'à 100 % ; le zoom du navigateur
      reste possible hors de l'aperçu.
- [ ] **Step 9 : Commit** `feat: zoom de l'aperçu`.

### Task 6 : Grille et magnétisme

**Files :**

- Create : `public/js/grid.js`, `public/js/settings.js`, `test/public/grid.test.js`, `test/public/settings.test.js`
- Modify : `public/index.html`, `public/css/app.css`, `public/js/main.js`, `public/js/editPanel.js`, `public/js/viewport.js`, locales

**Interfaces :**

- Produces (settings.js) :
  - `/** @typedef {{ show: boolean, snap: boolean, step: number, color: string }} GridSettings */`
  - `export const GRID_DEFAULTS = Object.freeze({ show: true, snap: true, step: 10, color: '#c0c0c0' })`
  - `export function normalizeGridSettings(raw: unknown): GridSettings` — champ par champ :
    booléen sinon défaut ; `step` entier dans [2 ; 100] sinon défaut ; `color` `#rrggbb`
    sinon défaut.
  - `export function readGridSettings(storage: Pick<Storage, 'getItem'>): GridSettings` —
    clé `'uswtm.grid'`, JSON invalide → défauts.
  - `export function writeGridSettings(storage: Pick<Storage, 'setItem'>, settings: GridSettings): void` — erreurs ignorées.
- Produces (grid.js) :
  - `export function snap(value: number, step: number): number` — multiple de `step` le plus
    proche ; renvoie `0` et jamais `-0` (`assert.equal` strict les distingue).
  - `export function snapDrag(o: { origin: number, delta: number, base: number, step: number, enabled: boolean }): number`
    — valeur à écrire : `enabled` ? `snap(base + origin + delta, step) - base` :
    `origin + delta`.
  - `export function gridPlan(step: number, pxPerUnit: number): { step: number, majorOnly: boolean, hidden: boolean }`
    — `majorOnly` si `step * pxPerUnit < 4` ; `hidden` si `5 * step * pxPerUnit < 4`.
  - `export function drawGrid(canvas: HTMLCanvasElement, settings: GridSettings): void` —
    efface ; si `!settings.show` rien ; sinon `gridPlan(step, canvas.clientWidth / 800)`
    (pixels **CSS** par unité, pour que le seuil de 4 px ne dépende pas de l'écran) ;
    lignes verticales et horizontales sur 800×600 unités, tracées à `canvas.width / 800`
    pixels physiques par unité, lignes mineures alpha 0,25,
    renforcées (multiples de `5·step`) alpha 0,5, épaisseur 1 px physique, alignées sur
    `n + 0,5`.
- Produces (editPanel.js) : `panel.position(section)` renvoie en plus `baseX`, `baseY` :
  0 pour une image ou un texte hors bouton ; pour un texte de bouton,
  `Math.round(text.x - text.themeX)` / `Math.round(text.y - text.themeY)` (position du
  bouton, puisque `themeX` est relatif).

- [ ] **Step 1 : Tests** `settings.test.js` :

```js
it('défauts et valeurs corrompues', () => {
  assert.deepEqual(normalizeGridSettings(undefined), GRID_DEFAULTS);
  assert.deepEqual(normalizeGridSettings({ show: 'oui', step: 1, color: 'rouge' }), GRID_DEFAULTS);
  assert.deepEqual(
    normalizeGridSettings({ show: false, snap: false, step: 25, color: '#112233' }),
    { show: false, snap: false, step: 25, color: '#112233' },
  );
  assert.equal(normalizeGridSettings({ step: 101 }).step, 10);
  assert.equal(normalizeGridSettings({ step: 7.5 }).step, 10);
  assert.deepEqual(readGridSettings({ getItem: () => '{pas du json' }), GRID_DEFAULTS);
  assert.deepEqual(readGridSettings({ getItem: () => null }), GRID_DEFAULTS);
});
```

`grid.test.js` :

```js
it('magnétisme', () => {
  assert.equal(snapDrag({ origin: 100, delta: 13, base: 0, step: 10, enabled: true }), 110);
  assert.equal(snapDrag({ origin: 100, delta: 13, base: 0, step: 10, enabled: false }), 113);
  // texte de bouton : bouton à x = 47, texte à +20 → absolu 67 + 6 = 73 → 70 → écrit 23
  assert.equal(snapDrag({ origin: 20, delta: 6, base: 47, step: 10, enabled: true }), 23);
  assert.equal(snap(-4, 10), 0);
  assert.equal(snap(15, 10), 20);
});
it('plan de la grille selon le zoom', () => {
  assert.deepEqual(gridPlan(10, 1.28), { step: 10, majorOnly: false, hidden: false });
  assert.deepEqual(gridPlan(10, 0.32), { step: 10, majorOnly: true, hidden: false });
  assert.deepEqual(gridPlan(2, 0.32), { step: 2, majorOnly: true, hidden: true });
});
```

- [ ] **Step 2 :** `npm test` → échec.
- [ ] **Step 3 :** écrire `settings.js` et les fonctions pures de `grid.js`.
- [ ] **Step 4 :** `npm test` → vert.
- [ ] **Step 5 : Canvas de grille.** Dans `#preview-frame`, après `#preview-canvas` :
      `<canvas id="grid-canvas" class="grid-canvas" aria-hidden="true">` positionné
      par-dessus (`position: absolute; inset: 0; width: 100%; height: 100%;
  pointer-events: none`), sous les cadres de survol / sélection. `viewport.js` lui donne la
      même taille en pixels que l'aperçu et appelle `drawGrid` à chaque changement de taille
      (`createViewport` reçoit `gridCanvas` et `gridSettings: () => GridSettings`).
- [ ] **Step 6 : Fenêtre Paramètres → Grille…** `#grid-dialog` (`.modal`) : cases
      `#grid-show`, `#grid-snap`, `input#grid-step` (number, min 2, max 100), `input#grid-color`
      (type color), application immédiate à chaque `change` (`normalizeGridSettings`,
      `writeGridSettings(localStorage, …)`, `drawGrid`). Texte d'aide : « Maintenir Alt pendant
      le glissement pour ignorer la grille. »
- [ ] **Step 7 : Magnétisme dans `main.js`.** `drag` garde `altKey` du dernier `mousemove`.
      Pendant le geste et au relâchement, les valeurs à écrire sont
      `snapDrag({ origin: origin.x, delta: dx, base: origin.baseX, step, enabled: settings.snap && !altKey })`
      (idem en y) ; le cadre déplacé suit la valeur aimantée (`box.x + (newX - origin.x)`).
      Le seuil « petit glissement = clic » reste calculé sur le déplacement brut de la souris.
- [ ] **Step 8 : Vérifier.** lint + test verts ; à la main : grille visible au démarrage, pas
      10 aligné sur 0,0 ; glisser un bouton → X / Y multiples de 10 dans le panneau ; avec Alt →
      au pixel ; un texte de bouton se cale sur la grille visible ; réglages gardés après
      rechargement ; à 25 % seules les lignes renforcées restent.
- [ ] **Step 9 : Commit** `feat: grille magnétique`.

### Task 7 : Documentation

**Files :** Modify : `PLAN.md`, `CARTOGRAPHIE.md`

- [ ] **Step 1 :** `PLAN.md` : nouvelle section « 8 quinquies. Disposition de l'interface »
      (résumé de la spec : menus, colonnes, barre d'état, zoom, grille, Nouveau / Ouvrir) ;
      remplacer dans § 8 quater les mentions de la colonne gauche (palette, polices) par le menu
      Thème ; mettre à jour le nombre de tests de l'Avancement.
- [ ] **Step 2 :** `CARTOGRAPHIE.md` : ajouter `zoom.js`, `viewport.js`, `grid.js`,
      `settings.js`, `themePanel.js` et leurs tests, au format existant du fichier.
- [ ] **Step 3 :** `npm run lint` et `npm test` verts.
- [ ] **Step 4 : Commit** `docs: disposition de l'interface à la draw.io`.
