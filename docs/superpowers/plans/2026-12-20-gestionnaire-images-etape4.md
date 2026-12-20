# Gestionnaire d'images, étape 4 : renommer, garder celle-ci — plan d'implémentation

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** dans la fenêtre « Images du thème » (mode gestion), renommer une image du thème (les
skins suivent) et, pour des doublons, « garder celle-ci » (les écrans pointent vers l'image
gardée, les copies devenues inutilisées sont supprimées).

**Architecture:** même chemin que l'étape 3 : un parser pur réécrit les valeurs `[Textures]`
d'un fichier vers un autre ; `imageActions.js` gagne `renameImage` et `keepImage`, avec les
mêmes contrôles (thèmes relus, skins du dossier de travail, autres thèmes, sauvegarde,
`library.load()` même en cas d'échec) ; deux routes ; boutons et saisie dans le pied de la
fenêtre.

**Tech Stack:** Node ≥ 22.9, Express 5, `node:test`, Bootstrap 5, modules ES sans build.

**Spec:** `docs/superpowers/specs/2026-12-20-gestionnaire-images-design.md` (étape 4, « Règles
des actions qui écrivent sur le disque »).

## Global Constraints

- Mêmes règles qu'à l'étape 3 : dossier de travail seulement, sans modification en attente,
  copie dans `BACKUP_DIR` de chaque fichier modifié, renommé ou supprimé, tout vérifié avant
  la première écriture, refus si un autre thème nomme le fichier (liste des thèmes).
- Pas de test ni de vérification qui écrive dans le vrai `THEMES_DIR` : tests sur
  `fs.mkdtemp`, essai dans le navigateur sur une copie (serveur d'essai, port 3002).
- CSP stricte, i18n `en` + `fr`, parsers purs testés, `npm run lint` et `npm test` verts.

## Décisions de ce plan (à valider par Davo)

1. **Renommer** : l'extension ne change pas ; le champ propose le préfixe actuel (`[main]`…),
   modifiable comme le nom (préfixe facultatif, entre crochets, mêmes caractères), avec les
   règles des noms d'import pour le nom (lettres, chiffres, espaces, `-`, `_`, 40 caractères
   au plus : `isSafeFileName`). Nom déjà pris (casse ignorée, sauf le fichier lui-même) : refus.
   Une image utilisée peut être renommée (c'est le but) : toutes les lignes `[Textures]` des
   skins du thème qui la nomment (nom nu ou `../<dossier>/…`) sont réécrites vers le nouveau
   nom. Les images de Modern ne se renomment pas.
2. **Garder celle-ci** (image d'un groupe de doublons, filtre Doublons ou image marquée
   « Copie de… ») : les lignes qui nomment les autres copies **du thème** sont réécrites vers
   l'image gardée, puis ces copies, devenues inutilisées, sont **supprimées dans la même
   action** (une seule confirmation : « Garder X : N lignes réécrites, M copies supprimées,
   sauvegardées »). Garder une image de Modern est permis (« Copie de ../Modern/… ») : les
   lignes pointent alors vers `../Modern/…`, comme pour les images que le thème prend déjà
   dans Modern.
3. **Mode gestion seulement**, comme Supprimer ; saisie du nouveau nom et confirmations dans
   le pied de la fenêtre (pas de seconde fenêtre).

## Review Focus

1. Ligne qui nomme l'image avec une autre casse ou par `../<dossier>/…` : réécrite.
2. Renommer vers un nom qui ne diffère que par la casse (`a.png` → `A.png`) : permis, le
   fichier change bien de nom sous Windows (passage par un nom temporaire).
3. Autre thème qui nomme l'image ou une copie : refus 409, rien touché.
4. Garder une copie alors qu'une autre copie est nommée par un autre thème : refus, rien touché.
5. Échec en route (fichier verrouillé) : thèmes relus, aperçu et rapport relus.

---

### Task 1: réécrire les valeurs `[Textures]` (parser pur)

**Files:** Modify `src/parsers/themeEdits.js` ; Test `test/parsers/themeEdits.test.js`

- Produces: `export function retargetTextureFiles(text: string, files: ReadonlySet<string>,
  to: string): { text: string, changed: string[] }` — comme `removeTextureFiles` (mêmes
  blocs, mêmes comparaisons `pathKey`), mais la **valeur** de la ligne devient `to` (le reste
  de la ligne, espaces autour de `=` compris, est gardé) ; `changed` = noms de texture.
- [ ] Tests : valeur remplacée, alignement et `\r\n` gardés ; casse et `..\<dossier>\…` ;
      plusieurs blocs ; rien à changer → texte identique. RED (export absent) → GREEN.

### Task 2: `imageActions.renameImage` et `keepImage`

**Files:** Modify `src/services/imageActions.js` ; Test `test/services/imageActions.test.js`

- Produces: `renameImage(theme, file: string, name: string): Promise<{ value: string,
  changedTextures: { skin, texture }[] }>` — `name` = `[préfixe]nom` sans extension ;
  `value` = `name` + extension de `file`.
  Erreurs : 400 `INVALID_FILE_NAME` (nom), 404 `IMAGE_NOT_FOUND`, 409 `IMAGE_NAME_TAKEN`,
  409 `IMAGE_USED_BY_OTHER_THEME` (`params.themes`), 403 `THEME_READ_ONLY`.
  Écritures : sauvegardes (image, skins), skins réécrits, `rename` (via un nom temporaire si
  seule la casse change), `library.load()` dans un `finally`.
- Produces: `keepImage(theme, keep: string, copies: string[]): Promise<{ changedTextures,
  deleted: string[] }>` — `keep` : image du thème ou `../<BaseTheme>/…` ; `copies` : images du
  thème au même contenu (vérifié par l'empreinte du rapport, sinon 409 `NOT_A_DUPLICATE`).
- Réutiliser la préparation de `deleteImages` (relecture, skins, autres thèmes) en l'extrayant
  dans une fonction locale commune, sans changer son comportement (tests de l'étape 3 verts).
- [ ] Tests : renommer une image utilisée (fichier renommé, lignes réécrites dans deux skins,
      sauvegardes) ; Review Focus 1 à 4 ; nom pris ; Modern refusé ; garder une copie du thème
      (lignes réécrites, autres copies supprimées) ; garder l'image de Modern ; échec en route
      (`removeFile` / `renameFile` injectés) → thèmes relus.

### Task 3: routes et API du navigateur

**Files:** `src/controllers/themesController.js`, `src/routes/api.js`, `public/js/api.js`,
locales ; Test `test/controllers/themeSave.test.js`

- `POST /api/themes/:theme/images/rename { file, name }`,
  `POST /api/themes/:theme/images/keep { keep, copies }` ; `renameThemeImage`,
  `keepThemeImage` dans api.js ; messages `IMAGE_NAME_TAKEN`, `NOT_A_DUPLICATE` (en/fr).
- [ ] Tests : 200 pour chacune ; corps invalide 400 ; thème inconnu 404.

### Task 4: fenêtre — Renommer, Garder celle-ci

**Files:** `public/js/imagePicker.js`, `public/js/imagePickerModel.js`, `public/js/main.js`,
`public/index.html`, `public/css/app.css`, locales ; Test `test/public/imagePickerModel.test.js`

- Produces (modèle) : `splitImageName(value) → { prefix, name, ext }` ;
  `duplicateGroup(images, value) → { keep: string, copies: string[] } | null` (l'image choisie
  et les autres images **du thème** au même contenu).
- Pied de la fenêtre : « Renommer… » (champ du nom, préfixe et extension affichés à côté,
  [Renommer] [Annuler]) ; « Garder celle-ci » si l'image fait partie d'un groupe de doublons
  (phrase de confirmation avec les nombres) ; grisés comme Supprimer (`deleteState`).
  Après l'action : aperçu relu, rapport relu, image renommée ou gardée sélectionnée.
- [ ] Tests du modèle (préfixe absent, extension en majuscules ; groupe avec une image de
      Modern, image sans doublon → null) ; RED → GREEN ; lint et tests verts.

### Task 5: documentation et essai sur une copie

- [ ] PLAN.md (§ 8 undecies : étape 4 ✓), README.md, README-fr.md.
- [ ] Essai sur la copie de Champagne (serveur d'essai, port 3002) : renommer un fond utilisé
      (l'écran garde son image), garder une image d'un groupe de doublons (les autres copies
      supprimées, sauvegardées, l'aperçu des écrans inchangé, aucun avertissement).
- [ ] `npm run lint` et `npm test` → tout passe.
