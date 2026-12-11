# Importer une image comme fond d'écran — conception courte

## Intention

Aujourd'hui, pour changer le fond d'un écran, il faut d'abord copier soi-même l'image dans le
dossier du skin avec un nom `[bg…]…` : la liste « Image de fond » ne propose que les fichiers
déjà présents. Davo veut choisir un fichier sur son disque et laisser l'outil le vérifier, le
renommer, le copier et le définir comme fond.

## Objectifs / non-objectifs

- Objectif : bouton **« Importer une image… »** sous la liste « Image de fond » (panneau
  Écran, onglet Style). Après l'import, l'image est dans la liste et **choisie** comme fond de
  l'écran affiché (modification en attente, écrite dans le skin par « Enregistrer »).
- Non-objectifs : fond des fenêtres (popups), images de boutons, recadrage ou conversion.
- À éviter : écrire quoi que ce soit dans le dossier du jeu ; écraser un fichier existant.

## Approche retenue (une seule raisonnable)

Fichier envoyé en **JSON base64**, comme « Importer une police… » (`express.json` avec une
limite dédiée à la route). Écartées : multipart (demande une dépendance npm, `multer`) ;
`express.raw` (possible, mais un second format d'envoi pour le même besoin).

**Copie immédiate** à l'import (choix de Davo) ; seul le choix du fond attend « Enregistrer ».
Un import puis « Abandonner les modifications » laisse le fichier dans le dossier : accepté.

## Conception

- `POST /api/themes/:theme/skins/:skin/backgrounds { screen, name, data }` → `{ data: { value } }`
  (`value` = chemin à écrire dans le skin, ex. `[bg-load]nouvel-an.png`).
- **Parser pur** `src/parsers/imageFile.js` : reconnaît PNG et JPEG par leur en-tête et lit
  largeur × hauteur (PNG : bloc IHDR ; JPEG : marqueur SOFn). Testé avec de petits tampons.
- **Nom** : `[bg-<écran>]<nom>.<ext>` ; préfixe `bg-load` pour Chargement, `bg-main`,
  `bg-options`, `bg-song`, `bg-sing`, `bg-score` pour les autres. Le nom est proposé depuis le
  fichier d'origine, modifiable dans la fenêtre ; caractères interdits par Windows refusés ;
  extension imposée par le contenu réel (`.png` / `.jpg`).
- **Service** (dans `themeWriter.js` ou un petit `backgroundImport.js`) : thème modifiable
  uniquement (THEMES_DIR) ; chemin vérifié par `resolveInside(skin.dir, …)` ; **refus si le
  fichier existe déjà** (409) ; écriture atomique (`utils/fileWrite.js`). Pas de sauvegarde
  dans BACKUP_DIR : on n'écrase jamais rien.
- **Contrôles** : PNG ou JPEG réel, 20 Mo au plus (limite JSON de la route ≈ 28 Mo en base64).
  Image pas en 4:3 ou plus petite que 800×600 : **avertissement** renvoyé et affiché, pas de
  refus.
- **Navigateur** : fenêtre Bootstrap (fichier + nom), appel via `api.js`, puis rechargement de
  la liste des fonds et sélection de la nouvelle valeur (`onBackgroundChange`). Bouton grisé
  pour un thème du jeu, avec une info-bulle « Enregistrer sous d'abord ». Textes en `en` / `fr`.

## Laissé au constructeur

Emplacement exact du service, découpage des fonctions, libellés précis des messages.
