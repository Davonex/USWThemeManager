# Gestionnaire d'images, étape 1 (mode choix) — plan d'implémentation

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal :** remplacer les cinq listes déroulantes d'images (fond de l'écran, fond de fenêtre, image
de bouton / image fixe, image de la note, icônes) par une fenêtre en vignettes : clic sur une
image, puis OK, et elle est affectée.

**Architecture :** le serveur ne propose plus que les images du thème et de son BaseTheme
(groupe `theme` / `base`). Un module pur `imagePickerModel.js` range et filtre les images
(testé sous Node) ; `imagePicker.js` dessine la fenêtre Bootstrap et rend le fichier choisi ;
`main.js` l'ouvre depuis le panneau d'édition et le panneau Icônes, puis réutilise les circuits
d'affectation et d'import existants.

**Tech Stack :** Node ≥ 22.9, Express 5, Bootstrap 5 (modal), modules ES natifs, `node:test`,
Biome.

**Spec :** `docs/superpowers/specs/2026-12-20-gestionnaire-images-design.md`

## Global Constraints

- Lecture seule dans `USDX_DIR` et `THEMES_DIR` pendant le développement et les tests :
  tests dans un dossier temporaire (`fs.mkdtemp`, comme `test/services/themeWriter.test.js`).
- Aucune nouvelle dépendance npm ; pas de framework, pas de build.
- CSP stricte : pas de script ni de style en ligne, pas d'attribut `style=` ni `onclick=` ;
  styles par classes dans `public/css/app.css`.
- Aucun texte d'interface en dur : clés dans `public/locales/en.json` (référence) et `fr.json`.
- Appels du navigateur seulement par `public/js/api.js`.
- Choisir une image reste une **modification en attente** (Enregistrer / Abandonner), écrite
  dans le **skin courant** seulement.
- Les images des **autres thèmes** (ni le thème, ni son BaseTheme) ne sont plus proposées.
- Fin de tâche : `npm run lint` et `npm test` verts. Code et commentaires en français.
- Commit : un seul à la fin, et seulement si Davo le demande (jamais de `git push` sans accord).

## Review Focus

1. **Image actuelle absente des propositions** (chemin `../Blue Sensation/…`, image à la
   racine `../[bg-main]2026.jpg`, nom hors convention comme `button.jpg`) : elle est montrée,
   présélectionnée, et OK sans rien changer ne modifie rien. Test : Tâche 2.
2. **Noms de fichier avec espaces, accents, `'`, `#`, `&`** : la vignette s'affiche (URL
   encodée) et la sélection se fait par valeur, jamais par un sélecteur CSS construit avec le
   nom. Test : Tâche 2 (modèle) ; vérification : Tâche 4.
3. **Aucune image pour l'écran courant** (ex. pas de `[bg-score]`) : la fenêtre montre toutes
   les images au lieu d'une grille vide. Test : Tâche 2.
4. **Thème du jeu ouvert** (lecture seule) : « Importer… » est grisé, choisir reste possible.
   Vérification : Tâche 4.
5. **Choix en attente ou image tout juste importée** : en rouvrant la fenêtre, l'image en
   attente est présélectionnée et l'image importée figure dans la grille. Vérification :
   Tâche 4.

---

### Task 1 : le serveur ne propose que le thème et son BaseTheme

**Files :**

- Modify : `src/services/themeLibrary.js` (`listBackgrounds`, typedef `BackgroundChoice`)
- Modify : `src/controllers/themesController.js` (`backgrounds`)
- Modify : `public/js/api.js` (typedef `BackgroundChoice`)
- Test : `test/services/themeWriter.test.js` (tests `listBackgrounds` existants, l. 169-204)

**Interfaces :**

- Produces : `listBackgrounds(skin: SkinEntry, kind?: BackgroundKind, baseFolder?: string)
  → Promise<BackgroundChoice[]>` ; `BackgroundChoice = { value: string, folder: string,
  group: 'theme' | 'base' }`. `baseFolder` : nom du dossier du BaseTheme (`'Modern'`), `''`
  sans BaseTheme. Ordre : images du dossier du skin, puis du BaseTheme, chacune par ordre
  alphabétique (comme aujourd'hui).

- [ ] **Step 1 : adapter le test existant**

```js
it('listBackgrounds : fonds [bg…] du skin puis du BaseTheme, pas des autres thèmes', async () => {
  await writeFile(path.join(dirs.workDir, '[bg-main]fete.png'), 'x');
  await mkdir(path.join(dirs.workDir, 'Autre'), { recursive: true });
  await writeFile(path.join(dirs.workDir, 'Autre', '[bg-main]autre.jpg'), 'x');
  await writeFile(path.join(dirs.workDir, 'NouvelAn', 'photo.jpg'), 'x');
  const skin = library.findSkin(theme('NouvelAn'), '2026');
  assert.ok(skin);
  assert.deepEqual(await library.listBackgrounds(skin, 'screen', 'Modern'), [
    { value: '[bg-main]2026.jpg', folder: 'NouvelAn', group: 'theme' },
    { value: '../Modern/[bg-load]blue.jpg', folder: 'Modern', group: 'base' },
    { value: '../Modern/[bg-main]blue.jpg', folder: 'Modern', group: 'base' },
  ]);
  assert.deepEqual(
    (await library.listBackgrounds(skin)).map((b) => b.value),
    ['[bg-main]2026.jpg'],
    'sans BaseTheme : le dossier du skin seulement',
  );
});
```

Les tests `popup` et `icon` passent `'Modern'` en troisième argument (le test icon attend
toujours `../Modern/[icon]main.png`).

- [ ] **Step 2 : lancer et voir échouer**

Run : `node --test test/services/themeWriter.test.js`
Expected : FAIL sur `listBackgrounds` (racine et `Autre` encore proposés, pas de `group`).

- [ ] **Step 3 : implémenter**

`listBackgrounds(skin, kind = 'screen', baseFolder = '')` : dossier du skin (`group: 'theme'`),
puis, dans chaque `themeDirs`, le seul dossier `baseFolder` s'il existe et n'est pas celui du
skin (`group: 'base'`, valeur `../<baseFolder>/<fichier>`, premier trouvé gagne comme
aujourd'hui). Plus de racine ni d'autres dossiers. Mettre à jour la JSDoc (`ThemeLibrary`,
`BackgroundChoice`) et le typedef de `public/js/api.js`.

Contrôleur `backgrounds` : `baseFolder` = `path.basename` du `dir` du premier skin de
`library.findTheme(found.theme.header.baseTheme)`, `''` si pas de BaseTheme, thème introuvable
ou sans skin (fonction locale `baseFolderOf(theme)`).

- [ ] **Step 4 : lancer et voir passer**

Run : `node --test test/services/themeWriter.test.js test/controllers/themeSave.test.js`
Expected : PASS.

---

### Task 2 : modèle de la fenêtre (rangement, filtre, recherche)

**Files :**

- Create : `public/js/imagePickerModel.js` (fonctions pures, pas de DOM)
- Test : `test/public/imagePickerModel.test.js`

**Interfaces :**

- Consumes : `BackgroundChoice` (Tâche 1).
- Produces :
  - `fileName(value: string): string` : dernier segment du chemin.
  - `pickerSections({ choices, current, prefix, showAll, query }) → { sections:
    PickerSection[], screenMatches: number }` avec `choices: BackgroundChoice[]`,
    `current: string | null` (fichier actuel), `prefix: string` (`'bg-load'`, `'main'`,
    `'score'`, `''` = pas de filtre d'écran), `showAll: boolean`, `query: string` ;
    `PickerSection = { group: 'theme' | 'base' | 'other', folder: string, items:
    { value: string, name: string }[] }`.

Règles :

- Filtre d'écran actif si `prefix !== ''`, `!showAll` et `screenMatches > 0` : seuls les noms
  qui commencent par `[<prefix>]` (casse ignorée). `screenMatches` : nombre de `choices`
  dont le nom commence ainsi.
- `query` (espaces retirés autour) : nom qui la contient, casse ignorée.
- L'image `current` est **toujours** gardée, quels que soient le filtre et la recherche.
- `current` absente de `choices` : section `{ group: 'other', folder: '', items: [current] }`,
  en dernier.
- Tri par nom (`localeCompare`) dans chaque section ; sections vides retirées ; ordre
  `theme`, `base`, `other`.

- [ ] **Step 1 : écrire les tests**

```js
const choices = [
  { value: '[bg-main]Main.jpg', folder: 'Champagne', group: 'theme' },
  { value: "[bg-load]Fête d'été #1.jpg", folder: 'Champagne', group: 'theme' },
  { value: '[bg-load]2026.jpg', folder: 'Champagne', group: 'theme' },
  { value: '../Modern/[bg-load]blue.jpg', folder: 'Modern', group: 'base' },
];
const names = (r) => r.sections.map((s) => [s.group, s.items.map((i) => i.name)]);

it('filtre de l’écran : seulement ses images, triées, groupes thème puis base', () => {
  const r = pickerSections({
    choices,
    current: null,
    prefix: 'bg-load',
    showAll: false,
    query: '',
  });
  assert.equal(r.screenMatches, 3);
  assert.deepEqual(names(r), [
    ['theme', ['[bg-load]2026.jpg', "[bg-load]Fête d'été #1.jpg"]],
    ['base', ['[bg-load]blue.jpg']],
  ]);
});
it('toutes les images ; recherche sans casse', () => {
  const all = pickerSections({
    choices,
    current: null,
    prefix: 'bg-load',
    showAll: true,
    query: '',
  });
  assert.equal(all.sections[0].items.length, 3);
  const found = pickerSections({
    choices,
    current: null,
    prefix: '',
    showAll: false,
    query: ' FÊTE ',
  });
  assert.deepEqual(names(found), [['theme', ["[bg-load]Fête d'été #1.jpg"]]]);
});
it('aucune image de l’écran : tout est montré', () => {
  const r = pickerSections({
    choices,
    current: null,
    prefix: 'bg-score',
    showAll: false,
    query: '',
  });
  assert.equal(r.screenMatches, 0);
  assert.equal(r.sections.flatMap((s) => s.items).length, 4);
});
it('image actuelle toujours montrée ; hors propositions : groupe other, en dernier', () => {
  const kept = pickerSections({
    choices,
    current: '[bg-main]Main.jpg',
    prefix: 'bg-load',
    showAll: false,
    query: 'zzz',
  });
  assert.deepEqual(names(kept), [['theme', ['[bg-main]Main.jpg']]]);
  const other = pickerSections({
    choices,
    current: '../Blue Sensation/[bg-load]city.jpg',
    prefix: 'bg-load',
    showAll: false,
    query: '',
  });
  assert.deepEqual(other.sections.at(-1), {
    group: 'other',
    folder: '',
    items: [{ value: '../Blue Sensation/[bg-load]city.jpg', name: '[bg-load]city.jpg' }],
  });
});
it('fileName : dernier segment', () => {
  assert.equal(fileName('../Modern/[icon]main.png'), '[icon]main.png');
  assert.equal(fileName('button.jpg'), 'button.jpg');
});
```

- [ ] **Step 2 : lancer et voir échouer**

Run : `node --test test/public/imagePickerModel.test.js`
Expected : FAIL (module absent).

- [ ] **Step 3 : implémenter `fileName` et `pickerSections` dans `public/js/imagePickerModel.js`**
      (`// @ts-check`, JSDoc, typedef `PickerSection` exporté par JSDoc).

- [ ] **Step 4 : lancer et voir passer**

Run : `node --test test/public/imagePickerModel.test.js`
Expected : PASS.

---

### Task 3 : la fenêtre « Images du thème » (mode choix)

**Files :**

- Create : `public/js/imagePicker.js`
- Modify : `public/index.html` (modale `#image-picker-dialog`, à côté des autres modales)
- Modify : `public/css/app.css`
- Modify : `public/locales/en.json`, `public/locales/fr.json` (bloc `imagePicker`)

**Interfaces :**

- Consumes : `pickerSections`, `fileName` (Tâche 2).
- Produces : `createImagePicker(): { open(request: PickerRequest): void }` ;
  `PickerRequest = { texture: string, current: string | null, choices: BackgroundChoice[],
  prefix: string, canImport: boolean, imageUrl: (file: string) => string,
  onChoose: (file: string) => void, onImport: (() => void) | null }`.

Comportement :

- En-tête : titre `imagePicker.title` et la texture (`(LoadingBG)`), comme les champs actuels.
- Barre : deux boutons radio « Cet écran » / « Toutes les images » (cachés si `prefix === ''`
  ou si `screenMatches === 0`), champ de recherche, bouton « Importer… » (caché si
  `onImport === null`, grisé si `!canImport`, avec le titre `backgroundImport.readOnly`).
- Corps : une section par `PickerSection` ; titres `imagePicker.groups.theme` (`{name}` =
  `folder`), `imagePicker.groups.base` (`{name}` = `folder`), `imagePicker.groups.other`.
  La section `base` est un `<details>` fermé, sauf si elle contient l'image actuelle.
  Chaque image : un `<button type="button" aria-pressed>` avec `<img loading="lazy" alt="">`
  (`src` = `imageUrl(value)`) et le nom en légende ; la valeur est gardée dans une `Map`
  bouton → valeur (pas de sélecteur CSS construit avec le nom).
- Pied : fichier sélectionné et ses dimensions (`naturalWidth × naturalHeight` de la vignette,
  une fois chargée), boutons Annuler et OK. OK grisé tant que rien n'est sélectionné.
- Clic = sélection ; double-clic ou Entrée sur une vignette = OK ; OK appelle
  `onChoose(valeur)` puis ferme, **sauf** si la valeur est `current` (ferme sans rien appeler) ;
  Échap / Annuler = ferme sans rien appeler. « Importer… » ferme la fenêtre puis appelle
  `onImport()`.
- À l'ouverture : image actuelle présélectionnée et amenée dans la vue (`scrollIntoView`),
  filtre « Cet écran » si possible, recherche vide.
- CSS : grille `repeat(auto-fill, minmax(10rem, 1fr))`, vignette en 4:3 `object-fit: contain`
  sur fond sombre, sélection en contour de la couleur d'accent ; modale `modal-xl`,
  corps défilant.
- Textes (en / fr) : `title` « Theme images » / « Images du thème », `choose` « Choose… » /
  « Choisir… », `thisScreen` « This screen » / « Cet écran », `all` « All images » /
  « Toutes les images », `search` « Search » / « Rechercher », `groups.theme` « This theme
  ({name}) » / « Ce thème ({name}) », `groups.base` « {name} (base theme) » / « {name} (thème
  de base) », `groups.other` « Other themes (avoid) » / « Autres thèmes (à éviter) »,
  `import` « Import… » / « Importer… », `ok` « OK », `cancel` « Cancel » / « Annuler »,
  `none` « No image » / « Aucune image », `empty` « No image matches. » / « Aucune image ne
  correspond. ».

- [ ] **Step 1 : ajouter la modale, le CSS et les clés de langue**
- [ ] **Step 2 : écrire `createImagePicker` dans `public/js/imagePicker.js`**
- [ ] **Step 3 : vérifier les clés**

Run : `node --test test/public/locales.test.js && npm run lint`
Expected : PASS (mêmes clés en `en` et `fr`), lint propre.

---

### Task 4 : brancher les cinq champs sur la fenêtre

**Files :**

- Modify : `public/index.html` (les `<select>` `edit-background`, `edit-dialog`,
  `edit-button-image`, `edit-rating` deviennent un champ « vignette + nom + Choisir… »)
- Modify : `public/js/editPanel.js` (`fillImageSelect` → `fillImageField`, écouteurs, typedefs)
- Modify : `public/js/iconPanel.js` (liste remplacée par « Choisir… »)
- Modify : `public/js/main.js` (ouverture de la fenêtre, éléments `byId`)
- Modify : `public/css/app.css` (`.image-field`)

**Interfaces :**

- Consumes : `createImagePicker` (Tâche 3), `listBackgrounds` groupé (Tâche 1),
  `backgroundPrefix(screen)`, `buttonImagePrefix(screen)` (`public/js/backgroundName.js`),
  `textureImageUrl` (`api.js`), `openImageImport(section)`, `setButtonImage(section, kind,
  file)`, `session.setBackground(texture, file)` (`main.js`).
- Produces :
  - callbacks de `editPanel` : `onPickImage(field: ImageFieldRequest)` remplace l'écoute
    `change` des listes ; `ImageFieldRequest = { target: 'background' | 'dialog' | 'button'
    | 'rating', texture: string, file: string | null, section: string }` (`section` vide pour
    le fond et la fenêtre) ; `imageUrl(texture: string, file: string): string` pour la
    vignette du champ.
  - hook de `iconPanel` : `pick(texture: string, file: string | null)` remplace la liste ;
    `IconContext.images` disparaît.

Correspondances dans `main.js` (`pickImage(field)`) :

| target       | liste (`backgrounds.<kind>`) | prefix                              | import                     | affectation                            |
| ------------ | ---------------------------- | ----------------------------------- | -------------------------- | -------------------------------------- |
| `background` | `screen`                     | `backgroundPrefix(activeScreen())`  | `openImageImport('')`      | `session.setBackground(texture, file)` |
| `dialog`     | `popup`                      | `''`                                | aucun (`onImport: null`)   | `session.setBackground(texture, file)` |
| `button`     | `button`                     | `buttonImagePrefix(activeScreen())` | `openImageImport(section)` | `setButtonImage(section, kind, file)`  |
| `rating`     | `button`                     | `'score'`                           | `openImageImport(section)` | `session.setBackground(texture, file)` |
| icône        | `icon`                       | `''`                                | aucun (bouton du panneau)  | hook `choose(texture, file)` existant  |

`canImport` = thème du dossier de travail (même condition que les boutons d'import actuels).
Après `setBackground`, comme aujourd'hui : `updateEditButtons()` et `schedulePreview()`.
`imageUrl` : `textureImageUrl(preview.theme, preview.skin, texture, file, imageStamp)`, où
`imageStamp` (nouveau, dans `main.js`) augmente à chaque `clearImageCache()`.
Les boutons « Importer une image… » sous les champs restent (rien ne change pour eux).
Clé `edit.themesFolder` retirée si plus utilisée.

- [ ] **Step 1 : remplacer les quatre `<select>` et la liste des icônes**, brancher
      `onPickImage`, `pick` et `pickImage` comme dans le tableau.
- [ ] **Step 2 : lint et tests**

Run : `npm run lint && npm test`
Expected : PASS, 0 échec.

- [ ] **Step 3 : vérifier dans l'aperçu** (`preview_start` « uswtm-dev »), sans enregistrer :
  - Chargement → Fond → Choisir… : seules les `[bg-load]` ; « Toutes les images » ; groupe
    Modern replié ; une image + OK → le fond de l'aperçu change, Enregistrer s'active ;
    rouvrir → l'image en attente est présélectionnée (Review Focus 5).
  - Menu principal → un bouton → Choisir… : images `[main]` ; OK → l'image du bouton change.
  - Score → image de la note ; Quitter (Popups) → fond de la fenêtre ; Thème → Icônes.
  - Un nom avec espace ou accent s'affiche en vignette (Review Focus 2).
  - Thème du jeu (Modern installé) : « Importer… » grisé, choisir possible (Review Focus 4).
  - Recharger la page pour abandonner les essais, arrêter le serveur.

---

### Task 5 : documentation

**Files :**

- Modify : `PLAN.md` (§ 8 undecies : étape 1 faite, nombre de tests ; § 8 bis « Fond » et § des
  boutons : « liste des images » → fenêtre « Images du thème », autres thèmes plus proposés)
- Modify : `README.md`, `README-fr.md` (onglet Style : choix de l'image dans une fenêtre en
  vignettes)

- [ ] **Step 1 : mettre à jour la documentation**
- [ ] **Step 2 : `npm run lint && npm test`** — Expected : PASS.
- [ ] **Step 3 : proposer le commit à Davo** (`feat: fenêtre Images du thème pour choisir une
  image`), sans pousser.
