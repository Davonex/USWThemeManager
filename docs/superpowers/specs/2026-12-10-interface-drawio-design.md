# Interface « à la draw.io » — conception

Date : 2026-12-10 · Statut : à valider par Davo

## 1. Intention

Réorganiser la page de USWThemeManager comme un éditeur graphique de type draw.io :
menus en haut, liste des écrans à gauche, aperçu au centre avec une grille, réglages de
l'élément sélectionné à droite, barre d'état en bas avec le zoom.

Pourquoi : l'outil est devenu un éditeur de thème (sélection, glisser, panneau de
propriétés). La colonne de gauche actuelle mélange navigation (écrans) et réglages du
thème (couleurs, polices, avertissements) ; la barre du haut mélange choix du thème et
enregistrement. La disposition draw.io est familière, sépare clairement « où je suis »
(gauche), « ce que je regarde » (centre) et « ce que je modifie » (droite), et laisse plus
de place à l'aperçu. La grille magnétique et le zoom rendent le placement précis.

## 2. Objectifs, non-objectifs, anti-objectifs

**Objectifs**

- Barre de menus : **Fichier | Thème | Paramètres**.
- Colonne gauche : **uniquement** la liste des écrans, en deux onglets **Écrans** / **Popups**.
- Colonne droite : réglages de l'élément sélectionné ; **vide** (pas grisée) si rien n'est
  sélectionné.
- Centre : l'aperçu de l'écran choisi, avec une **grille affichée par défaut** et
  **magnétique par défaut**.
- Barre d'état : infos, liste « Élément », avertissements, **zoom**.

**Non-objectifs (cette fois-ci)**

- Déplacement de la vue à la souris (barre d'espace + glisser) : plus tard.
- Panneaux redimensionnables ou repliables.
- Nouveaux réglages d'élément (reflet, opacité : déjà prévus séparément, « étape 2 » de
  PLAN.md § 8 quater).
- Aucun changement côté serveur (API, parsers, services).

**Anti-objectifs (échec même si « ça marche »)**

- Perdre une fonction existante en route (enregistrer sous, import de police, police de
  tout le thème, fond de fenêtre, case « menu dessous », avertissements, confirmation des
  modifications non enregistrées).
- Une grille dessinée dans l'image de l'aperçu, ou qui fausse les coordonnées écrites dans
  le thème.
- Un aperçu flou en zoom avant.
- Réécrire des modules qui fonctionnent (`editPanel.js`, `sceneRenderer.js`, `tabs.js`,
  `editState.js`) au-delà du branchement nécessaire.

## 3. Contraintes (rappel du projet)

- Pas de framework, pas de build, CSP stricte (aucun script/style en ligne), Bootstrap 5 local.
- Tout texte visible passe par une clé `public/locales/en.json` + `fr.json`.
- Pas de nouvelle dépendance npm. Vérifié avec Davo (ouvert à un outil existant s'il est
  justifié) : Bootstrap couvre menus, panneaux et onglets ; les bibliothèques d'éditeur
  graphique (Konva, Fabric.js) remplaceraient `sceneRenderer.js`, et React / Vue imposent
  un build. Aucune dépendance ne se justifie pour ce chantier.
- `npm run lint` et `npm test` verts ; tout nouveau module « logique » arrive avec ses tests
  (les fonctions pures du frontend sont testées dans `test/public/`, comme `editState`).
- Cible : navigateur de bureau sur PC Windows.

## 4. Approches envisagées

1. **Réorganiser l'existant, par étapes — retenue.** On garde les modules actuels ; on
   change `index.html`, `app.css` et le câblage de `main.js` ; on ajoute quelques petits
   modules (menus, zoom/vue, grille, barre d'état, réglages). Chaque étape laisse l'outil
   utilisable. Choisie par Davo : risque faible, respecte « ne pas réécrire ce qui marche ».
2. **Refaire l'interface à neuf.** Plus « propre » sur le papier, mais réécrit la sélection,
   le glisser, le panneau droit : risque de régression élevé, contraire aux consignes.
   Écartée.

Choix techniques à l'intérieur de l'approche 1 (validés) :

| Sujet  | Retenu                                                                       | Écarté et pourquoi                                    |
| ------ | ---------------------------------------------------------------------------- | ----------------------------------------------------- |
| Zoom   | redessiner le canvas à la taille zoomée (`drawScene` a un facteur d'échelle) | agrandir le canvas en CSS : flou au-delà de 100 %     |
| Grille | second `<canvas>` transparent superposé, dessiné à part                      | dessiner dans l'aperçu : salirait l'image de l'aperçu |

## 5. Disposition

```
┌───────────────────────────────────────────────────────────────────┐
│ Fichier  Thème  Paramètres          NouvelAn · Champagne  ● modifié │  barre de menus
│ Teinte [Bleu ▾]   Langue du jeu [Français ▾]                      │  barre d'outils fine
├──────────────┬──────────────────────────────────┬─────────────────┤
│[Écrans|Popups]│ · · · · · · · · · · · · · · · ·  │ (vide si rien   │
│ Chargement   │ ·  ┌──────────────────────────┐ · │  n'est          │
│ Menu princ.  │ ·  │  aperçu 4:3 + grille     │ · │  sélectionné)   │
│ Options      │ ·  │                          │ · │                 │
│ Chansons     │ ·  └──────────────────────────┘ · │ Style|Texte|Org.│
│ Chant        │ · · · · · · · · · · · · · · · ·  │ …               │
│ Score        │                                  │                 │
├──────────────┴──────────────────────────────────┴─────────────────┤
│ Élément [▾] · Menu principal · x 412 y 230 · ⚠ 3  [−] 100 % [+] [Ajuster] │  barre d'état
└───────────────────────────────────────────────────────────────────┘
```

La page occupe toute la fenêtre (pas de défilement de la page) ; seules les colonnes et la
zone centrale défilent si besoin.

### 5.1 Barre de menus (menus déroulants Bootstrap)

| Menu       | Entrées                                                                                                           |
| ---------- | ----------------------------------------------------------------------------------------------------------------- |
| Fichier    | Nouveau… · Ouvrir un thème… · Enregistrer (Ctrl+S) · Enregistrer sous… · Relire les thèmes · Importer une police… |
| Thème      | Couleurs… · Polices du jeu… · Police de tout le thème…                                                            |
| Paramètres | Langue de l'interface (en / fr) · Grille… · À propos                                                              |

- À droite de la barre de menus : nom du **thème · skin** ouverts et l'état
  (« modifié », « enregistré », messages actuels de `edit-status`).
- **Enregistrer** grisé tant qu'il n'y a pas de modification, et pour un thème du jeu
  (lecture seule) ; **Enregistrer sous** grisé tant qu'il n'y a pas de modification —
  mêmes règles qu'aujourd'hui (`updateEditButtons`).
- **Nouveau… (choix de Davo : copie complète)** : fenêtre avec la liste des thèmes (thème
  de départ, celui ouvert proposé par défaut) et le nom du nouveau thème. Crée une **copie
  complète** du thème de départ, sans modification, dans `THEMES_DIR` : même appel serveur
  qu'« Enregistrer sous » (`POST /api/themes/:theme/copies` avec des modifications vides),
  donc aucun code serveur nouveau. Mêmes contrôles du nom et mêmes messages d'erreur
  qu'« Enregistrer sous ». Ensuite, la liste des thèmes est relue et le nouveau thème est
  ouvert (son skin par défaut). Avec des modifications en attente : confirmation
  « enregistrer / abandonner » d'abord (fenêtre Nouveau fermée avant, comme pour Ouvrir).
- **Ouvrir un thème…** : fenêtre avec les listes Thème et Skin actuelles (même module
  `themeSelectors.js`, mêmes règles : confirmation si modifications en attente, skin
  bloqué tant qu'un fond non enregistré est en attente). _Choix de conception :_ dans la
  fenêtre, changer de thème met seulement à jour la liste des skins ; rien n'est chargé
  avant le bouton **Ouvrir**. « Annuler » remet les valeurs d'avant. Au clic sur Ouvrir, la
  fenêtre se ferme **d'abord**, puis la confirmation « modifications non enregistrées »
  s'affiche si besoin (jamais deux fenêtres Bootstrap empilées). `themeSelectors.js` est
  adapté en ce sens (seule modification de fond d'un module existant).
- **Menu Thème : panneau à droite (choix de Davo).** Les trois entrées ouvrent un **panneau
  qui glisse depuis la droite** (offcanvas Bootstrap **sans voile**, `data-bs-backdrop="false"`,
  `data-bs-scroll="true"`) par-dessus la colonne des propriétés, avec un ✕ pour le fermer.
  L'aperçu reste visible et suit les modifications en direct (comme aujourd'hui) ; la
  teinte et la langue du jeu restent réglables. Un seul panneau à la fois : ouvrir une autre
  entrée du menu Thème remplace son contenu. « Importer une police… » ouvre sa fenêtre
  (modale) par-dessus ce panneau, qui reste ouvert.
- **Couleurs…** : panneau avec la palette de la teinte (actuel `#palette`), les couleurs
  propres au thème (`#theme-colors`) et l'éditeur des couleurs du thème (`#edit-colors`).
- **Polices du jeu…** : panneau avec la liste `fonts.ini` (`#edit-fonts`) et le bouton « Importer une
  police… ».
- **Police de tout le thème…** : panneau avec le formulaire actuel `#font-apply-form`.
- **Grille…** : voir § 7.
- Le menu flottant actuel (☰ en haut à gauche) disparaît : ses entrées vont dans Paramètres.

### 5.2 Barre d'outils fine

Teinte et Langue du jeu (listes actuelles `#color-select`, `#game-language-select`) :
réglages changés souvent pour comparer, ils restent toujours visibles. Ils changent sans
confirmation, comme aujourd'hui.

### 5.3 Colonne gauche : écrans

- Deux onglets en haut : **Écrans** et **Popups** (composant `tabs.js` existant).
- Écrans : Chargement, Menu principal, Options, Choix des chansons, Chant, Score.
- Popups : Fenêtre de recherche, Question (Quitter).
- Sous la liste des Popups : la case **« Afficher l'écran dessous »** (actuelle
  `#show-under`), visible seulement dans l'onglet Popups.
- Changer d'onglet Écrans/Popups ne change pas l'écran affiché ; seul un clic sur un écran
  le fait (avec la confirmation actuelle `confirmLeave`). L'écran actif est mis en
  évidence dans sa liste ; l'onglet ouvert au chargement est celui de l'écran actif.
- Rien d'autre dans cette colonne.

### 5.4 Centre : aperçu

- Fond de la zone : gris neutre ; l'aperçu (4:3) est centré.
- Clic sur l'aperçu là où il n'y a aucun élément → sélectionne l'élément **« Écran »**
  (fond de l'écran : image de fond, fond de la fenêtre, polices de cet écran — le
  « screen » actuel d'`editState`). Clic **hors** de l'aperçu (zone grise) → **aucune**
  sélection, panneau droit vide. Échap → aucune sélection.
- Survol, cadre de sélection et glisser : comme aujourd'hui, mais les cadres doivent suivre
  le zoom et le défilement.

### 5.5 Colonne droite : propriétés

- Rien de sélectionné : la colonne existe (même largeur) mais ne contient rien (ni titre,
  ni onglets). Pas d'état grisé.
- Un élément sélectionné (Écran, Texte, Bouton, Image fixe) : le panneau actuel
  (onglets Style | Texte | Organiser, groupes `data-for`) sans changement de contenu, sauf
  la liste « Élément » qui part dans la barre d'état.

### 5.6 Barre d'état

De gauche à droite :

1. **Élément [▾]** : la liste actuelle `#edit-element` (y compris l'entrée « Écran »),
   première entrée = « (aucun) ».
2. Nom de l'écran affiché.
3. Position de la souris sur l'aperçu, **en coordonnées du thème (800×600)**, vide quand
   la souris est hors de l'aperçu.
4. **⚠ n** : nombre d'avertissements, masqué s'il n'y en a aucun ; un clic ouvre la liste
   (fenêtre ou popover Bootstrap, au choix du développeur) — actuel `#warnings`.
5. Zoom : **[−] nn % [+] [Ajuster]**.

## 6. Zoom et vue

- **100 %** = 1024×768 pixels CSS (l'aperçu actuel, × 1,28 de l'écran USDX).
- **Ajuster** = la plus grande taille qui tient dans la zone centrale (comportement actuel).
  C'est le mode au démarrage. En mode Ajuster, le zoom suit la taille de la fenêtre ; dès
  qu'on choisit un pourcentage, il reste fixe.
- Paliers : 25, 50, 75, 100, 125, 150, 200, 300, 400 %. [−] / [+] passent au palier
  voisin ; **Ctrl + molette** idem, en gardant si possible le point sous la souris fixe ;
  **Ctrl + 0** = Ajuster. Le zoom du navigateur (Ctrl + molette par défaut) est empêché
  au-dessus de l'aperçu seulement.
- Au-delà de la zone : barres de défilement de la zone centrale.
- Rendu net : la taille en pixels du canvas = taille affichée × `devicePixelRatio` ; la
  scène est redessinée avec le facteur `PREVIEW_SCALE × zoom × devicePixelRatio`. Le
  redessin au zoom réutilise la scène déjà reçue (pas de nouvel appel serveur).
- Les conversions écran ↔ coordonnées USDX (`usdxPoint`, `placeBox`) restent fondées sur
  `getBoundingClientRect` / pourcentages : elles restent justes quel que soit le zoom.
- Le zoom choisi n'est pas mémorisé d'une session à l'autre (on repart en Ajuster).

## 7. Grille

- Unités : **coordonnées du thème (écran virtuel 800×600)**, celles écrites dans X / Y.
- Réglages (Paramètres → Grille…), mémorisés dans le navigateur (`localStorage`, comme la
  langue et le thème choisi) :

  | Réglage    | Défaut                      |
  | ---------- | --------------------------- |
  | Afficher   | oui                         |
  | Magnétique | oui                         |
  | Pas        | 10 (bornes : 2 à 100)       |
  | Couleur    | gris clair semi-transparent |

  Ligne renforcée toutes les 5 cases (comme draw.io) : choix du développeur, non réglable.
- Dessinée sur un second canvas transparent posé exactement sur l'aperçu, insensible aux
  clics (`pointer-events: none`), redessiné au zoom et au changement de réglage.
- Pendant le zoom très faible, si une case fait moins de ~4 pixels à l'écran, seules les
  lignes renforcées sont dessinées.

### Magnétisme

- S'applique au **glisser à la souris** seulement (pas aux champs X / Y saisis à la main).
- Pendant le glissement, la **nouvelle position X / Y de l'élément** (la valeur qui sera
  écrite) est arrondie au multiple du pas le plus proche. Pour un texte de bouton, X / Y
  sont relatifs au bouton : on arrondit la position **absolue** à l'écran, puis on
  reconvertit en relatif, pour que le texte s'aligne sur la grille visible.
- **Alt** maintenu pendant le glissement : magnétisme coupé pour ce geste.
- Magnétisme désactivé dans les réglages : comportement actuel (pas de 1).
- Fonction pure (ex. `snapPosition(value, step, enabled)`), testée.

## 8. Réglages mémorisés

Un petit module `settings.js` (lecture/écriture `localStorage` avec valeurs par défaut et
validation, fonctions pures testées) pour la grille. La langue d'interface et le dernier
thème choisi gardent leur mécanisme actuel.

## 9. Étapes (chacune livrable, lint + tests verts)

1. **Squelette** : grille CSS de la page (menus, barre d'outils, 3 colonnes, barre d'état) ;
   menus Fichier / Thème / Paramètres branchés sur les fonctions existantes ; contenus de
   l'ancienne colonne gauche et de l'ancienne barre déplacés dans les panneaux du menu Thème et la fenêtre « Ouvrir un thème » ; menu ☰
   supprimé.
2. **Colonne gauche** : onglets Écrans / Popups, case « écran dessous ».
3. **Panneau droit vide + barre d'état** : désélection (clic hors aperçu, Échap), liste
   « Élément » déplacée, position de la souris, avertissements.
4. **Zoom** : paliers, Ajuster, Ctrl + molette, défilement, rendu net, cadres alignés.
5. **Grille** : canvas superposé, fenêtre Paramètres → Grille, mémorisation, magnétisme.

Mettre à jour `PLAN.md` (nouvelle section « Disposition de l'interface ») et
`CARTOGRAPHIE.md` à la fin.

## 10. Laissé au développeur

- Noms exacts des nouveaux modules et des clés i18n (en suivant les conventions actuelles).
- Fenêtre ou popover pour la liste des avertissements.
- Détails visuels : couleurs de la grille, hauteur des barres, icônes des boutons de zoom.
- Largeurs des colonnes gauche et droite (fixes, proches des actuelles).
