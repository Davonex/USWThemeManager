# Nom des images importées d'après l'élément — plan de développement

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Objectif :** une image importée pour un élément est nommée d'après lui
(`[options]ButtonGameImg.png`) et remplace, après sauvegarde, un fichier de même nom.

**Architecture :** côté serveur, `importButtonImage` (`themeWriter.js`) remplace le fichier
existant après une copie datée dans `BACKUP_DIR` et renvoie `replaced`. Côté navigateur, une
fonction pure `suggestElementImageName` (`backgroundName.js`) propose le nom ; `main.js`
pré-remplit le champ à l'ouverture de la fenêtre et vide le cache d'images après un
remplacement.

**Pile :** Node ≥ 22.9, ESM + `// @ts-check`, Express 5, `node:test`, Bootstrap 5, modules ES
sans build.

**Conception :** `docs/superpowers/specs/2026-12-12-nom-images-importees-design.md`

## Contraintes globales

- Français pour les commentaires ; textes d'interface via `public/locales/en.json` et `fr.json`
  (mêmes clés).
- Écriture uniquement dans le dossier du skin (THEMES_DIR), écriture atomique
  (`writeAtomic`), sauvegarde datée avant tout remplacement ; tests dans `createThemeDirs()`.
- Fonds d'écran (`importBackground`) : comportement inchangé (refus `BACKGROUND_EXISTS`).
- Aucune dépendance npm, CSP stricte.
- `npm run lint` et `npm test` verts à la fin de chaque tâche. Commits Conventional Commits
  en français, avec `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`. Pas de push.

## Points de vigilance (relecture)

1. **Fond d'écran de même nom** : toujours refusé (le remplacement ne vaut que pour les
   images d'élément) — test existant `importBackground … BACKGROUND_EXISTS` conservé, tâche 1.
2. **Même contenu** : réutilisé sans réécriture ni sauvegarde — test existant conservé, plus
   aucune copie dans `BACKUP_DIR`, tâche 1.
3. **Texture sans préfixe connu** (`Rating_5`) : nom inchangé — test, tâche 2.
4. **Nom tapé à la main puis choix d'un fichier** : le nom tapé reste — étape de vérification
   dans le navigateur, tâche 2.
5. **Même nom de fichier après remplacement** : l'aperçu montre la nouvelle image (cache vidé)
   — étape de vérification dans le navigateur, tâche 2.

---

### Task 1: remplacement après sauvegarde (serveur)

**Fichiers :**

- Modifier : `src/services/themeWriter.js`
- Test : `test/services/themeWriter.test.js` (bloc `describe('importButtonImage')`)

**Interfaces :**

- Produit : `importButtonImage(skin, screen, name, bytes) → Promise<{ value: string, width:
  number, height: number, reused: boolean, replaced: boolean }>` ; `importBackground`
  renvoie aussi `replaced: false` (même helper).

- [ ] **Étape 1 : écrire le test qui échoue**, et ajouter `replaced: false` aux `deepEqual`
      existants de `importButtonImage` et `importBackground` :

```js
it('remplace un fichier de même nom au contenu différent, après sauvegarde', async () => {
  const skin = skinOf('NouvelAn');
  const old = png(120, 40);
  await writer.importButtonImage(skin, 'options', 'ButtonGameImg', old);
  const result = await writer.importButtonImage(skin, 'options', 'ButtonGameImg', png(160, 60));
  assert.deepEqual(result, {
    value: '[options]ButtonGameImg.png',
    width: 160,
    height: 60,
    reused: false,
    replaced: true,
  });
  assert.deepEqual(
    new Uint8Array(await readFile(path.join(folder(), '[options]ButtonGameImg.png'))),
    png(160, 60),
  );
  assert.deepEqual(
    new Uint8Array(
      await readFile(
        path.join(backupDir, '2026-12-03_09-41-07', 'NouvelAn', '[options]ButtonGameImg.png'),
      ),
    ),
    old,
  );
});
```

Dans le test « réutilise un fichier de même nom au contenu identique », ajouter :
`assert.equal(await exists(path.join(backupDir, '2026-12-03_09-41-07', 'NouvelAn', '[options]Meme.png')), false);`
(helper `exists` sur `stat`, comme dans `gameDeploy.test.js`, si le fichier n'en a pas).

- [ ] **Étape 2 : lancer, vérifier l'échec** — `node --test test/services/themeWriter.test.js` ;
      attendu : le nouveau test échoue sur `BACKGROUND_EXISTS`, les `deepEqual` sur `replaced`.

- [ ] **Étape 3 : modifier `importImage`** : nouveau paramètre
      `onExisting: 'refuse' | ((target: string) => Promise<void>)`. Fichier existant au contenu
      identique → `reused: true` (inchangé) ; contenu différent → `'refuse'` lève
      `BACKGROUND_EXISTS` (fonds), sinon appel de la fonction (sauvegarde) puis `writeAtomic`,
      `replaced: true`. `importButtonImage` passe
      `(target) => backup(target, path.basename(skin.dir))` ; `importBackground` passe
      `'refuse'`. Mettre à jour le JSDoc (en-tête de `importImage` : « sans jamais remplacer »
      devient vrai pour les fonds seulement) et le typedef `ThemeWriter`.

- [ ] **Étape 4 : lancer, vérifier que ça passe** ; puis `npm run lint` et `npm test` verts.

- [ ] **Étape 5 : commit** — `git commit -m "feat: une image d'élément de même nom remplace l'ancienne, après sauvegarde"`
      (fichiers : `src/services/themeWriter.js`, `test/services/themeWriter.test.js`).

---

### Task 2: nom proposé d'après l'élément (navigateur)

**Fichiers :**

- Modifier : `public/js/backgroundName.js`, `public/js/main.js`, `public/js/api.js`,
  `public/locales/en.json`, `public/locales/fr.json`
- Test : `test/public/backgroundName.test.js`

**Interfaces :**

- Consomme : `replaced` de la tâche 1 ; `ownTexture(kind, section)` (`editState.js`) ;
  `panel.imageKind(section)`, `panel.editable(section)?.texture` (`main.js`, comme
  `setButtonImage`).
- Produit : `export function suggestElementImageName(screen: string, texture: string): string`

- [ ] **Étape 1 : écrire le test qui échoue**

```js
it('nom d’une image d’élément : texture sans le préfixe de section de l’écran', () => {
  assert.equal(suggestElementImageName('options', 'OptionsButtonGameImg'), 'ButtonGameImg');
  assert.equal(suggestElementImageName('main', 'MainButtonSoloImg'), 'ButtonSoloImg');
  assert.equal(suggestElementImageName('search', 'SongJumptoStatic1Img'), 'Static1Img');
  assert.equal(
    suggestElementImageName('songMenuParty', 'SongMenuSelectSlide3SBGImg'),
    'SelectSlide3SBGImg',
  );
  assert.equal(suggestElementImageName('quit', 'CheckPopupButton1Img'), 'Button1Img');
  assert.equal(suggestElementImageName('song', 'SongRouletteStatic2Img'), 'Static2Img');
  assert.equal(suggestElementImageName('score', 'Rating_5'), 'Rating_5');
  // Préfixe d'un autre écran : rien n'est retiré.
  assert.equal(suggestElementImageName('options', 'MainButtonSoloImg'), 'MainButtonSoloImg');
});
```

- [ ] **Étape 2 : lancer, vérifier l'échec** — `node --test test/public/backgroundName.test.js`.

- [ ] **Étape 3 : écrire `suggestElementImageName`** : table écran → préfixe de section
      (copie de `SCREEN_SECTIONS` côté serveur pour les écrans, sauf les popups : `quit`
      `CheckPopup`, `search` `SongJumpto`, `error` `ErrorPopup`, `pause` `PausePopUp`,
      `songMenu`/`playlist`/`songMenu*` `SongMenu`) ; retire ce préfixe s'il commence la texture
      (casse ignorée) ; puis `suggestBackgroundName(reste)`. Lancer : vert.

- [ ] **Étape 4 : `main.js`** — dans `openImageImport(section)` pour un élément : texture =
      `panel.editable(section)?.texture` si `panel.imageKind(section) === 'rating'`, sinon
      `ownTexture(panel.imageKind(section) ?? 'button', section)` ; pré-remplir
      `backgroundImportName.value = suggestElementImageName(activeScreen(), texture)` après le
      `reset()` du formulaire. Dans l'écouteur `change` du fichier : ne pré-remplir depuis le
      nom du fichier que pour un fond (`importSection === ''`). Dans `submitButtonImage` :
      si `result.replaced`, appeler `clearImageCache()` avant `setButtonImage`, et choisir le
      message `buttonImageImport.replaced`. Typedef de `importButtonImage` (`api.js`) :
      ajouter `replaced: boolean`.

- [ ] **Étape 5 : textes** (en / fr) :
  - `buttonImageImport.help` : ajouter « An image with the same name is replaced; the old one
    is backed up. » / « Une image du même nom est remplacée ; l'ancienne est sauvegardée. »
  - `buttonImageImport.replaced` : « Image “{file}” replaced for {section} (old version backed
    up). Click Save to write the change. » / « Image « {file} » remplacée pour {section}
    (ancienne version sauvegardée). Clique sur Enregistrer pour écrire la modification. »

- [ ] **Étape 6 : vérifier dans le navigateur** — `preview_start` `uswtm-dev`, thème du
      dossier de travail, écran Options, sélectionner `OptionsButtonGame`, « Importer une
      image… » : champ « Nom » = `ButtonGameImg`, nom final `[options]ButtonGameImg.png` ; taper
      un autre nom puis choisir un fichier : le nom tapé reste. **Ne pas valider l'import**
      (écrirait dans THEMES_DIR) ; le remplacement et le cache sont couverts par la tâche 1 et la
      lecture du code. Console sans erreur.

- [ ] **Étape 7 : `npm run lint` et `npm test` verts, puis commit** —
      `git commit -m "feat: nom des images importées tiré de l'élément"`.

---

### Task 3: PLAN.md

**Fichiers :** Modifier : `PLAN.md`

- [ ] **Étape 1** : § 8 quater, paragraphe « Importer une image… » des boutons : nom proposé
      = texture de l'élément sans le préfixe de l'écran (`[options]ButtonGameImg.png`) ; fichier
      de même nom au contenu différent remplacé après sauvegarde dans BACKUP_DIR (fonds : refus
      inchangé) ; mettre à jour la phrase « Un fichier de même nom et de contenu identique est
      réutilisé… » ; nombre de tests de la ligne « Avancement ».
- [ ] **Étape 2** : `npm run lint` et `npm test` verts, puis commit
      `docs: nom des images importées dans le PLAN`.
