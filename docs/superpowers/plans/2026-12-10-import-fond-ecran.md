# Importer une image comme fond d'écran — plan de mise en œuvre

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Objectif :** un bouton « Importer une image… » sous « Image de cet écran » copie un PNG / JPEG
vérifié et renommé `[bg-…]<nom>.<ext>` dans le dossier du skin, puis le choisit comme fond.

**Architecture :** parser pur (format + dimensions, nom du fichier) → méthode
`importBackground` du `themeWriter` (copie immédiate, jamais d'écrasement) → route
`POST …/skins/:skin/backgrounds` (JSON base64, comme l'import de police) → fenêtre Bootstrap
dans `main.js`, qui recharge la liste et appelle `session.setBackground`.

**Pile :** Node ≥ 22.9, Express 5, `node:test`, Bootstrap 5, modules ES sans build.

**Conception :** `docs/superpowers/specs/2026-12-10-import-fond-ecran-design.md`

## Contraintes globales

- Aucune dépendance npm nouvelle. Code et commentaires en français, `// @ts-check` + JSDoc.
- Rien n'est jamais écrit hors de THEMES_DIR ; un fichier existant n'est jamais écrasé.
- Taille maximale de l'image : **20 Mo** (`MAX_BACKGROUND_BYTES = 20 * 1024 * 1024`) ;
  limite JSON de la route : **`'30mb'`**.
- Formats : PNG et JPEG reconnus **par leur contenu** ; l'extension écrite suit le contenu
  (`.png` / `.jpg`).
- Nom saisi : règle `isSafeFileName` existante (`src/utils/fileWrite.js`).
- Avertissements (pas de refus) : rapport ≠ 4:3 → `NOT_4_3` ; largeur < 800 ou hauteur < 600 → `TOO_SMALL`.
- Aucun texte d'interface en dur : clés dans `public/locales/en.json` et `fr.json`.
- CSP : pas de script ni de style en ligne ; appels réseau uniquement via `public/js/api.js`.
- Fin de chaque tâche : `npm run lint` et `npm test` verts.

## Points d'attention de la relecture

- Fichier renommé en `.png` mais qui n'est pas une image → 400 `INVALID_IMAGE`, rien d'écrit (tâche 1 + 3).
- Nom avec `..`, `/`, `\` ou accents → 400 `INVALID_FILE_NAME`, rien d'écrit hors du skin (tâche 2).
- Même nom importé deux fois → 409 `BACKGROUND_EXISTS`, premier fichier intact (tâche 2).
- Skin d'un thème du jeu (Modern) → 403 `THEME_READ_ONLY`, rien d'écrit dans USDX_DIR (tâche 3).
- Corps de plus de 30 Mo → erreur JSON 413, le serveur continue (tâche 3).
- JPEG dont le marqueur de taille (SOF0 / SOF2) suit des segments APPn → dimensions lues (tâche 1).

---

### Task 1: parser `imageFile.js` et nom de fichier de fond

**Fichiers :**

- Créer : `src/parsers/imageFile.js`
- Modifier : `src/parsers/screenBackground.js` (ajout du préfixe et du nom de fichier)
- Tests : `test/parsers/imageFile.test.js`, `test/parsers/screenBackground.test.js` (créer s'il n'existe pas)

**Interfaces :**

- Produit : `readImageInfo(bytes: Uint8Array): { format: 'png' | 'jpeg', width: number, height: number } | null`
- Produit : `backgroundWarnings(info: { width: number, height: number }): ('NOT_4_3' | 'TOO_SMALL')[]`
- Produit : `MAX_BACKGROUND_BYTES` (exporté par `imageFile.js`)
- Produit : `BACKGROUND_PREFIXES` et `backgroundFileName(screen: ScreenId, name: string, format: 'png' | 'jpeg'): string`
  dans `screenBackground.js`

- [ ] **Étape 1 : tests en échec**

Aides de test : `png(w, h)` = signature `89 50 4E 47 0D 0A 1A 0A` + longueur `00 00 00 0D` +
`IHDR` + largeur et hauteur sur 4 octets gros-boutiste + 5 octets à 0 ;
`jpeg(w, h, sof = 0xC0)` = `FF D8` + segment `FF E0` (longueur 16, 14 octets de remplissage) +
`FF <sof>` longueur 17, précision 8, hauteur puis largeur sur 2 octets.

```js
assert.deepEqual(readImageInfo(png(1024, 768)), { format: 'png', width: 1024, height: 768 });
assert.deepEqual(readImageInfo(jpeg(800, 600)), { format: 'jpeg', width: 800, height: 600 });
assert.deepEqual(readImageInfo(jpeg(1600, 1200, 0xc2)), {
  format: 'jpeg',
  width: 1600,
  height: 1200,
});
assert.equal(readImageInfo(new TextEncoder().encode('MZ pas une image')), null);
assert.equal(readImageInfo(png(1024, 768).subarray(0, 20)), null); // tronqué
assert.equal(readImageInfo(jpeg(0, 600)), null); // taille nulle
assert.deepEqual(backgroundWarnings({ width: 1024, height: 768 }), []);
assert.deepEqual(backgroundWarnings({ width: 1920, height: 1080 }), ['NOT_4_3']);
assert.deepEqual(backgroundWarnings({ width: 640, height: 480 }), ['TOO_SMALL']);
assert.equal(backgroundFileName('loading', 'Nouvel An', 'png'), '[bg-load]Nouvel An.png');
assert.equal(backgroundFileName('quit', 'neige', 'jpeg'), '[bg-main]neige.jpg');
assert.equal(backgroundFileName('search', 'x', 'png'), '[bg-song]x.png');
```

- [ ] **Étape 2 :** `npm test` → les nouveaux tests échouent (fonctions absentes).
- [ ] **Étape 3 : implémenter.** JPEG : parcourir les segments depuis l'octet 2 (`FF xx` +
      longueur sur 2 octets) jusqu'à un SOFn (`C0`–`CF` sauf `C4`, `C8`, `CC`) ; `null` si on sort
      du tampon. 4:3 testé par `width * 3 === height * 4`. Préfixes :
      `{ loading: 'bg-load', main: 'bg-main', quit: 'bg-main', options: 'bg-options', song: 'bg-song', search: 'bg-song', sing: 'bg-sing', score: 'bg-score' }`.
- [ ] **Étape 4 :** `npm test` et `npm run lint` → verts.
- [ ] **Étape 5 :** `git commit -m "feat: lecture du format et de la taille des images de fond"`

### Task 2: `themeWriter.importBackground`

**Fichiers :**

- Modifier : `src/services/themeWriter.js` (méthode et type `ThemeWriter`)
- Tests : `test/services/themeWriter.test.js`

**Interfaces :**

- Consomme : tâche 1 ; `resolveInside`, `isSafeFileName`, `writeAtomic`.
- Produit : `importBackground(skin: SkinEntry, screen: ScreenId, name: string, bytes: Uint8Array): Promise<{ value: string, width: number, height: number, warnings: string[] }>`.
  Erreurs `ThemeWriteError` : `THEME_READ_ONLY` 403 (`!skin.isWritable`), `INVALID_IMAGE` 400
  (`readImageInfo` null), `IMAGE_TOO_LARGE` 413 (plus de `MAX_BACKGROUND_BYTES`),
  `INVALID_FILE_NAME` 400 (`!isSafeFileName(name)` ou `resolveInside(skin.dir, fichier)` null),
  `BACKGROUND_EXISTS` 409 (fichier déjà présent, casse ignorée par Windows : tester avec `exists`).

- [ ] **Étape 1 : tests en échec** (dossiers de `createThemeDirs`, skin `NouvelAn/2026`) :
  - importe `png(1024, 768)` en `loading` / `Neige` → `value === '[bg-load]Neige.png'`,
    fichier présent dans `travail/NouvelAn/` avec les mêmes octets, `warnings` vide,
    **le fichier du skin n'a pas changé** ;
  - même import une 2ᵉ fois → rejet `BACKGROUND_EXISTS`, fichier intact ;
  - noms `'../Neige'`, `'a/b'`, `'Noël'` → `INVALID_FILE_NAME`, aucun nouveau fichier ;
  - texte quelconque → `INVALID_IMAGE` ;
  - skin `Modern/Blue` → `THEME_READ_ONLY`, `usdx/themes/Modern` inchangé ;
  - `png(1920, 1080)` → `warnings` = `['NOT_4_3']`.
- [ ] **Étape 2 :** `npm test` → échec.
- [ ] **Étape 3 :** implémenter (écriture avec `writeAtomic` ; pas de sauvegarde BACKUP_DIR :
      rien n'est remplacé ; pas de `library.load()` : `listBackgrounds` relit le disque).
- [ ] **Étape 4 :** `npm test` et `npm run lint` → verts.
- [ ] **Étape 5 :** `git commit -m "feat: copie d'une image de fond dans le dossier du skin"`

### Task 3: route `POST /api/themes/:theme/skins/:skin/backgrounds`

**Fichiers :**

- Créer : `src/utils/base64.js` — `decodeBase64(value: unknown, maxBytes: number): Uint8Array | null`
  (code de `decodeFile` déplacé depuis `fontsController.js`, qui l'utilise désormais avec `MAX_FONT_BYTES`)
- Modifier : `src/controllers/themesController.js` (`importBackground`), `src/routes/api.js`,
  `src/app.js` (avant le parseur 100 ko :
  `app.use('/api/themes/:theme/skins/:skin/backgrounds', express.json({ limit: '30mb' }))`)
- Tests : `test/utils/base64.test.js`, `test/controllers/themeSave.test.js`

**Interfaces :**

- Corps : `{ screen: ScreenId, name: string, data: string /* base64 */ }` →
  `{ data: { value, width, height, warnings } }`. `screen` invalide (`!isScreenId`) ou `data`
  non décodable → 400 `INVALID_REQUEST`. Erreurs du writer via `runWrite`.

- [ ] **Étape 1 : tests en échec :** `decodeBase64` (valeur valide, non-chaîne, caractères
      interdits, trop longue → `null`) ; API : import NouvelAn → 200 et `value` ; puis
      `GET …/backgrounds?kind=screen` contient `[bg-load]Neige.png` ; skin Modern → 403 ;
      `screen: 'xxx'` → 400 ; corps de 31 Mo → 413 en JSON `{ error }` ; la réponse ne contient
      aucun chemin du disque.
- [ ] **Étape 2 :** `npm test` → échec.
- [ ] **Étape 3 :** implémenter.
- [ ] **Étape 4 :** `npm test` et `npm run lint` → verts.
- [ ] **Étape 5 :** `git commit -m "feat: API d'import d'une image de fond"`

### Task 4: bouton, fenêtre et branchement dans l'interface

**Fichiers :**

- Créer : `public/js/backgroundName.js` — `suggestBackgroundName(fileName: string): string`
  (sans extension, accents retirés par `normalize('NFD')`, caractères hors `[A-Za-z0-9 _-]`
  → `-`, 40 caractères au plus, `'image'` si vide)
- Modifier : `public/js/api.js` (`importBackground(theme, skin, screen, name, data)`),
  `public/index.html` (bouton `edit-background-import` sous `#edit-background` ; fenêtre
  `#background-import-dialog` calquée sur `#font-import-dialog` : fichier
  `accept=".png,.jpg,.jpeg"`, nom, nom final affiché, zone d'erreur, aide),
  `public/js/main.js`, `public/locales/en.json`, `public/locales/fr.json`
- Tests : `test/public/backgroundName.test.js`

**Interfaces :**

- Consomme : tâche 3 ; `readBase64`, `loadBackgrounds`, `session.setBackground`,
  `flashStatus`, `activeScreen()`, `preview.screens[id].texture`.

- [ ] **Étape 1 : test en échec :** `suggestBackgroundName('Fond Noël 2026.PNG') === 'Fond Noel 2026'`,
      `'a/b:c.jpg'` → `'a-b-c'`, `'.png'` → `'image'`.
- [ ] **Étape 2 :** `npm test` → échec.
- [ ] **Étape 3 : implémenter.** Comportement :
  - bouton masqué si l'écran n'a pas de texture de fond, désactivé si `!preview.isWritable`
    (info-bulle `backgroundImport.readOnly`) ;
  - choisir un fichier pré-remplit le nom ; le nom final `[bg-…]<nom>.<ext>` s'affiche ;
  - succès : fermer la fenêtre, `backgroundsKey = ''`, `await loadBackgrounds()`,
    `session.setBackground(texture, value)`, `updateEditButtons()`, `schedulePreview()`,
    `flashStatus(t('backgroundImport.done', { file: value }))` suivi des avertissements
    traduits (`backgroundImport.warnings.NOT_4_3`, `.TOO_SMALL`, avec largeur × hauteur) ;
  - échec : `errors.<code>` dans la zone d'erreur (ajouter `INVALID_IMAGE`,
    `IMAGE_TOO_LARGE`, `INVALID_FILE_NAME`, `BACKGROUND_EXISTS` en `en` et `fr`).
- [ ] **Étape 4 :** `npm test` et `npm run lint` → verts ; vérifier dans l'aperçu
      (`preview_start uswtm-dev`) : import sur NouvelAn → fond affiché, bouton Enregistrer actif ;
      bouton grisé sur Modern.
- [ ] **Étape 5 :** mettre à jour `PLAN.md` (§ 8 bis, puce « Fond » : import d'une image ;
      nombre de tests) ; `git commit -m "feat: importer une image comme fond d'écran"`
