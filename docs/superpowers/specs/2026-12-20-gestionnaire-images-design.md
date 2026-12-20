# Gestionnaire d'images du thème — conception

Date : 2026-12-20. Validée par Davo dans la conversation (« oui ça me semble bien »).

## Intention

Enrichir un thème vite, en important ses propres images, sans qu'il devienne un fouillis de
doublons ni qu'il dépende d'un autre thème. Aujourd'hui, choisir une image passe par une longue
liste déroulante qui mélange le thème courant et tous les autres thèmes, sans aperçu ni
indication de ce qui sert déjà : on importe à nouveau, et les doublons s'accumulent.

## Objectifs

- **Une seule fenêtre « Images du thème »**, en vignettes, qui sert à deux choses :
  - **choisir** l'image d'un fond ou d'un élément : clic sur une vignette, puis OK, et
    l'image est affectée (modification en attente, comme aujourd'hui) ;
  - **gérer** les images du thème : utilisées ou non, doublons, suppression des inutilisées,
    renommage avec mise à jour des écrans qui les utilisent, import.
- Pour chaque image : vignette, nom du fichier, où elle est utilisée.
- Le thème reste **autonome** : on ne choisit pas une image dans un autre thème.

## Hors périmètre

- Retoucher une image (recadrer, redimensionner, recolorer).
- Gérer les images d'un thème du jeu (Modern installé) : il reste en lecture seule.
- Les polices (elles ont déjà leur propre gestion).

## Ce qui ferait échouer le projet, même si ça marche

- Une suppression ou un renommage qui casse un écran, un autre skin du thème ou un autre
  thème du dossier de travail.
- Une action qui modifie un fichier sans sauvegarde dans `BACKUP_DIR`.
- Une fenêtre plus lente ou plus confuse que la liste actuelle quand on veut juste choisir.

## Contraintes (CLAUDE.md)

- Lecture seule dans `USDX_DIR` ; écritures seulement dans le dossier de travail
  (`THEMES_DIR`), avec sauvegarde datée dans `BACKUP_DIR`.
- Tout nom de fichier reçu du navigateur passe par `resolveInside`.
- Pas de nouvelle dépendance npm : dimensions lues dans l'en-tête PNG / JPEG (lecteur déjà
  utilisé pour l'avertissement 4:3 de l'import), empreinte par `node:crypto` (SHA-256).
- CSP stricte, pas de framework, i18n `en` + `fr`, parsers purs testés, `npm run lint` et
  `npm test` verts.

## Ce qu'il faut savoir du fonctionnement actuel

- Une image est reliée à l'écran par un **nom de texture** du skin : `[Textures]`,
  `LoadingBG = [bg-load]Celebration.png`. Les sections du thème demandent des textures
  (`Tex`, `TexSBG`, `FadeTex`…), le code du jeu en charge d'autres (`Cursor`, notes…) :
  `parsers/textureUsage.js` sait déjà relier texture → sections et écrans (« Vérifier les
  images »).
- L'outil **ne voit pas les fichiers que rien ne nomme** : c'est pourtant ce qu'il faut pour
  trouver les images inutilisées.
- Les **skins d'un thème partagent son dossier** : une image est inutilisée seulement si
  aucun skin ne s'en sert.
- Cinq champs choisissent une image, chacun avec sa liste (`listBackgrounds`, sortes
  `screen`, `popup`, `button`, `icon`) : fond de l'écran, fond de fenêtre, image de bouton
  ou image fixe, image de la note, icônes (Thème → Icônes).
- Champagne contient 192 chemins `../Modern/…` (notes, curseur, aide…) ; aucun autre thème du
  dossier de travail n'emprunte d'image à un autre thème.
- Une image non enregistrée est déjà servie par `…/textures/<texture>?file=<chemin>`, avec les
  contrôles de l'enregistrement : les vignettes peuvent l'utiliser.

## Approches envisagées

1. **Une fenêtre modale en vignettes, à deux modes (choix / gestion)** — retenue.
   Grandes vignettes, « clic puis OK » naturel, un seul code pour les cinq champs et pour la
   gestion. Demande une fenêtre de plus dans l'interface.
2. **Listes déroulantes enrichies de vignettes + gestionnaire à part.** Le choix reste là où
   il est, mais une liste déroulante est trop étroite pour juger une image de fond, et on
   garderait deux interfaces pour la même chose.
3. **Panneau à droite (comme Thème → Couleurs).** L'aperçu reste visible, mais le panneau est
   trop étroit pour une grille de fonds 4:3 et il est déjà pris par l'élément sélectionné.

Choix : approche 1, validée par Davo.

## Décisions prises avec Davo

- Les images de **Modern (thème de base)** sont acceptées : Champagne hérite de Modern, toujours
  installé avec le jeu. Elles apparaissent dans un groupe à part, replié, en lecture seule.
  Les **autres thèmes ne sont pas proposés**.
- Choisir une image reste une **modification en attente** (Enregistrer / Abandonner).
- Supprimer : **seulement une image inutilisée**, après une copie dans `BACKUP_DIR`.
- Renommer : met à jour les skins du thème, garde le préfixe (`[bg-load]`, `[main]`…).
- Doublons (même contenu, noms différents) : signalés ; « garder celle-ci » fait pointer les
  écrans vers l'image gardée.
- Import : si l'image existe déjà sous un autre nom, proposer de réutiliser l'existante.
- « Vérifier les images » est intégré à la fenêtre.

## La fenêtre

```
┌ Images du thème — Champagne ──────────────────────── [Importer…] ✕ ┐
│ Afficher : (•) Fonds d'écran  ( ) Toutes les images   [ chercher ] │
│ ▾ Ce thème (Champagne)                                             │
│  ┌──────┐ ┌──────┐ ┌──────┐ ┌──────┐                               │
│  │ img  │ │ img  │ │ img  │ │ img  │                               │
│  └──────┘ └──────┘ └──────┘ └──────┘                               │
│  [bg-load]  [bg-load]  [bg-main]  [bg-party]                       │
│  2026.jpg   Celebr…    Main.jpg   Fond.png                         │
│  Chargement inutilisée Menu princ. ⚠ doublon de …                  │
│ ▸ Modern (thème de base) — 48 images                               │
│ ─────────────────────────────────────────────────────────────────  │
│ Sélection : [bg-load]Celebration.png · 1920×1200 · 412 Ko          │
│   Utilisée par : —            [Renommer…] [Supprimer]              │
│                                          [Annuler]  [OK]           │
└────────────────────────────────────────────────────────────────────┘
```

### Mode choix (ouvert depuis un champ image)

- Ouvert par un bouton « Choisir… » à côté de chacun des cinq champs (la liste déroulante
  actuelle est remplacée par le nom de l'image choisie et sa vignette).
- Filtre par défaut selon le champ (mêmes motifs que `listBackgrounds` : fonds `[bg…]`,
  fonds de fenêtre, PNG pour un bouton, PNG / JPEG pour une icône), images de l'écran courant
  en premier (préfixe de l'écran, ex. `[bg-load]` pour Chargement) ; « Toutes les images »
  enlève le filtre.
- L'image choisie est écrite dans le **skin courant** seulement (comme aujourd'hui).
- Thème du jeu ouvert (ex. Modern) : son dossier est « Ce thème », sans groupe de base ;
  choisir reste possible (Enregistrer sous), les actions de gestion sont grisées.
- Image actuelle prise dans un autre thème (chemin `../<autre thème>/…`) : montrée seule,
  dans un groupe « Autres thèmes (à éviter) », pour ne pas la perdre de vue (voir étape 5).
- L'image actuelle est présélectionnée. Clic = sélection, double-clic ou OK = affecter,
  Échap ou Annuler = rien.
- « Importer… » dans la fenêtre : mêmes règles que l'import actuel ; l'image importée est
  sélectionnée.
- Les actions de gestion (Renommer, Supprimer) restent disponibles si les conditions sont
  remplies (voir plus bas).

### Mode gestion (Thème → Images du thème…)

- Remplace « Vérifier les images… ». Toutes les images, sans filtre par défaut.
- Badges : « utilisée par <écrans> » (tous skins confondus, skin indiqué si le thème en a
  plusieurs), « inutilisée », « doublon de <nom> ».
- Section « Manquantes » : textures demandées mais sans fichier, avec la gravité actuelle
  (À corriger / Sans effet).
- Pas de bouton OK : Fermer.

## Règles des actions qui écrivent sur le disque

- Possibles seulement pour un thème du dossier de travail, **sans modification en attente**
  (sinon : « Enregistrer / Abandonner / Annuler » d'abord, comme « Tester dans le jeu »).
- Avant d'agir, le serveur vérifie qu'**aucun autre thème du dossier de travail** n'utilise
  le fichier (`../Champagne/…`) ; sinon refus, avec la liste des thèmes concernés.
- Chaque fichier modifié ou supprimé (image, skin `.ini`) est d'abord copié dans
  `BACKUP_DIR/<date>/…`, écriture atomique, refus si le fichier a changé ailleurs (comme
  `themeWriter`).
- **Supprimer** : refusé si l'image est utilisée. Les lignes `[Textures]` qui nomment ce
  fichier sans être demandées par aucune section sont retirées en même temps (sinon elles
  deviendraient des textures manquantes).
- **Renommer** : nouveau nom vérifié (caractères permis, extension inchangée, nom libre,
  casse comprise) ; le préfixe est proposé et gardé par défaut ; toutes les lignes
  `[Textures]` des skins du thème qui nomment l'ancien fichier sont réécrites.
- **Garder celle-ci** (doublons) : les lignes `[Textures]` qui nomment les autres copies sont
  réécrites vers l'image gardée ; les copies devenues inutilisées sont proposées à la
  suppression (une confirmation).

## Côté serveur (proposition, à préciser dans le plan)

- Parser pur `parsers/imageUsage.js` : à partir des fichiers d'un dossier (noms, tailles,
  empreintes), des skins du thème et des usages de textures (`textureUsage.js`), construit la
  liste des images avec leurs usages, les inutilisées, les doublons et les manquantes.
- Service (lecture du dossier, dimensions, empreintes, actions avec sauvegarde) et routes :
  - `POST /api/themes/:theme/images { edits, skinEdits }` : la liste, modifications en
    attente comprises (comme `…/icons`), pour que « utilisée par » suive les choix pas encore
    enregistrés ;
  - `DELETE`, renommage et « garder celle-ci » : routes à nommer dans le plan, avec
    `version` pour le refus si le fichier a changé.
- Import : la réponse indique `duplicateOf` quand un fichier identique existe sous un autre
  nom.

## Étapes

| #   | Étape                                                                                                                                            | Résultat vérifiable                                            |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------- |
| 1   | Fenêtre en vignettes, **mode choix**, pour les cinq champs image ; groupes « Ce thème » et « Modern » ; import intégré                           | choisir un fond par clic + OK ; même résultat qu'avec la liste |
| 2   | **Mode gestion** (menu Thème) : utilisées / inutilisées, manquantes (remplace « Vérifier les images »), doublons ; import qui signale un doublon | Champagne : images inutilisées et doublons listés              |
| 3   | **Supprimer** une image inutilisée (sauvegarde, lignes `[Textures]` orphelines retirées)                                                         | fichier dans `BACKUP_DIR`, thème sans avertissement            |
| 4   | **Renommer** (skins mis à jour) et **garder celle-ci** pour les doublons                                                                         | l'écran garde son image après renommage                        |
| 5   | Images prises dans un **autre thème que Modern** : signalées, avec « copier dans ce thème »                                                      | plus aucun `../<autre thème>/` dans le skin                    |

## Laissé au constructeur

- Taille des vignettes, nombre de colonnes, recherche par nom (simple filtre sur le texte).
- Ordre exact dans un groupe (préfixe de l'écran courant, puis alphabétique : proposition).
- Noms des clés i18n, des modules frontend (`imageManager.js` proposé) et des routes d'action.
- Images à la racine des dossiers de thèmes (`../[bg-main]2026.jpg`) : traitées comme un
  autre thème (non proposées, signalées à l'étape 5) — proposition.
