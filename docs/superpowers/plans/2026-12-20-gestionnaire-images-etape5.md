# Gestionnaire d'images, étape 5 : images d'autres thèmes, garder l'image de Modern — plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** dans « Images du thème » (mode gestion), signaler les images qu'un skin du thème prend
dans un **autre thème que Modern** (`../<autre>/…`) et les **copier dans ce thème** (lignes
réécrites vers la copie) ; et, pour une copie identique à une image de Modern, **garder celle
de Modern** (reporté de l'étape 4).

**Architecture:** le rapport d'images (`buildImageReport`, `themeImages.report`) gagne une liste
`borrowed` ; `imageActions.js` gagne `copyIntoTheme` et étend `keepImage` à une image de
Modern ; une route ; un groupe « Images d'autres thèmes » dans la fenêtre.

**Tech Stack:** Node ≥ 22.9, Express 5, `node:test`, Bootstrap 5, modules ES sans build.

**Spec:** `docs/superpowers/specs/2026-12-20-gestionnaire-images-design.md` (étape 5 ; « Le thème
reste autonome »).

## Global Constraints

- Mêmes règles que les étapes 3 et 4 : dossier de travail seulement, sans modification en
  attente, thèmes relus avant de décider et après un échec, sauvegarde dans `BACKUP_DIR` des
  skins réécrits, skins tous dans le dossier du thème. Le thème d'où vient l'image n'est
  **jamais** modifié (il peut être dans le jeu : lecture seule).
- Tests sur `fs.mkdtemp` ; essai dans le navigateur sur une copie (port 3002) ; jamais dans le
  vrai `THEMES_DIR`. CSP, i18n `en` + `fr`, `npm run lint` et `npm test` verts.

## Décisions de ce plan (à valider par Davo)

1. **Ce qui est signalé** : une ligne `[Textures]` d'un skin du thème dont le chemin mène hors
   du dossier du thème et hors de celui de son BaseTheme (`../Champagne/…`, `..\Deluxe\…`).
   Le fichier est cherché comme le jeu : par rapport au dossier du skin, dans `THEMES_DIR` puis
   `USDX_DIR\themes`. Signalé même si rien ne demande la texture ; introuvable : « image
   manquante » (déjà listée) et pas de copie possible.
2. **Copier dans ce thème** (par image, et « Tout copier » pour la liste) : copie sous le
   **même nom** dans le dossier du thème, puis toutes les lignes des skins du thème qui la
   nomment pointent vers la copie. Nom déjà pris : contenu identique → réutilisé sans copie ;
   contenu différent → copie sous `<nom>-<thème d'origine>.<ext>`, refus si ce nom est aussi
   pris.
3. **Garder l'image de Modern** : en sélectionnant une image du groupe Modern qui a des copies
   dans le thème, « Garder celle-ci » fait pointer les lignes de ces copies vers
   `../Modern/<fichier>` et supprime les copies (ou les garde, inutilisées), comme à l'étape 4.
   Modern n'est jamais modifié.

## Review Focus

1. Chemin `..\Autre\x.png` (barres inverses) ou casse différente : signalé et réécrit.
2. Thème d'origine dans le jeu seulement (`USDX_DIR\themes`) : copie possible, rien écrit dans
   le jeu.
3. Copie sous un nom pris au contenu différent : jamais d'écrasement.
4. Garder l'image de Modern quand une copie est nommée par un autre thème : copie épargnée.
5. Une ligne `../<propre dossier>/…` ou `../Modern/…` n'est jamais signalée.

---

### Task 1: rapport — images prises dans un autre thème

**Files:** `src/parsers/imageUsage.js`, `src/services/themeImages.js` ; tests miroirs.

- Produces: `ImageReport.borrowed: { skin: string, texture: string, value: string,
  folder: string, file: string, found: boolean, uses: TextureUse[] }[]` (`folder` : dossier
  d'origine tel qu'écrit ; `file` : nom du fichier ; `found` : fichier trouvé sur le disque).
  Pur côté parser (liste des lignes) ; recherche du fichier dans le service.
- [ ] Tests : `../Champagne/x.png` signalé ; `..\Champagne\x.png` ; `../<propre dossier>/` et
      `../Modern/` (BaseTheme) non signalés ; introuvable → `found: false`. RED → GREEN.

### Task 2: `copyIntoTheme` et `keepImage` pour Modern

**Files:** `src/services/imageActions.js` ; test `test/services/imageActions.test.js`.

- Produces: `copyIntoTheme(theme, values: string[]): Promise<{ copied: { value, file }[],
  reused: { value, file }[], updatedTextures }>` — `values` : chemins tels qu'écrits dans le
  skin (doivent figurer dans `borrowed` et être `found`, sinon 404 `IMAGE_NOT_FOUND`) ;
  400 `INVALID_FILE_NAME` ; 409 `IMAGE_NAME_TAKEN` (décision 2). Écritures : copies
  (`COPYFILE_EXCL`), sauvegarde et écriture des skins, `library.load()` dans un `finally`.
- `keepImage(theme, file, deleteCopies)` accepte `file = '../<dossier de Modern>/<nom>'` :
  copies = images du thème au même contenu ; lignes réécrites vers ce chemin (valeur entière,
  pas le nom seul : `retargetTextureFiles` reçoit un nom qui contient `/` → valeur remplacée).
- [ ] Tests : copie simple ; deux skins ; nom pris identique → réutilisé ; nom pris différent
      → suffixe ; thème d'origine dans le jeu ; Review Focus 1, 3 ; garder Modern (lignes vers
      `../Modern/…`, copies supprimées et sauvegardées) ; Review Focus 4 ; échec en route →
      thèmes relus.

### Task 3: route et API du navigateur

**Files:** controller, `src/routes/api.js`, `public/js/api.js`, locales ;
test `test/controllers/themeSave.test.js`.

- `POST /api/themes/:theme/images/copy-in { values }` ; `copyIntoTheme` dans api.js.
- [ ] Tests : 200 ; corps invalide 400 ; thème inconnu 404.

### Task 4: fenêtre

**Files:** `public/js/imagePicker.js`, `imagePickerModel.js`, `main.js`, `index.html`,
`app.css`, locales ; test `test/public/imagePickerModel.test.js`.

- Groupe « Images d'autres thèmes » en tête du mode gestion (après les manquantes) : vignette,
  chemin, écrans qui l'utilisent, « Copier dans ce thème » ; « Tout copier (N) ». Mêmes
  conditions que les autres actions (`writeState`).
- « Garder celle-ci » aussi pour une image du groupe Modern qui a des copies dans le thème
  (`duplicateCopies` étendu : copies du thème dont `duplicateOf` vaut cette image).
- [ ] Tests du modèle : `duplicateCopies` pour une image de Modern ; ordre du groupe.

### Task 5: documentation et essai sur une copie

- [ ] PLAN.md (§ 8 undecies : étape 5 ✓), README, README-fr.
- [ ] Essai sur la copie : une ligne `../Deluxe/…` ajoutée au skin → signalée, copiée, plus
      aucun `../Deluxe/` ; garder une image de Modern dont le thème a une copie ; aucun
      avertissement ; vrai Champagne inchangé.
- [ ] `npm run lint` et `npm test` → tout passe.
