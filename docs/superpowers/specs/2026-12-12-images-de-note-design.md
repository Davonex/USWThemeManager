# Images de note de l'écran Score — conception courte

## Pourquoi

USDX affiche en fin de chanson une image selon la note obtenue : 8 niveaux, de « Fausse
note » à « UltraStar », lus dans le skin (`[Textures]`, clés `Rating_0` à `Rating_7`,
`UGraphic.pas`). Davo a créé ses 8 images (`[score]rating_N.png` dans le dossier du skin),
mais le skin Champagne pointe encore vers celles de Modern (`../Modern/[score]rating_N.png`).
L'outil ne montre qu'une image (score d'exemple fixe = niveau 5) et elle n'est pas
sélectionnable : impossible de voir ou de changer les 7 autres.

## Objectifs

- Choisir la **note affichée** dans l'aperçu Score (8 niveaux) : score d'exemple, barres,
  texte de la note et image suivent.
- **Cliquer l'image de la note** → panneau « Image de la note », onglet Style : liste des
  images PNG (comme les boutons) et « Importer une image… » (préfixe `[score]`). Le choix
  est écrit dans `Rating_<n>` du skin pour la note affichée.

Non-objectifs : position et taille de l'image (`ScoreStaticRatingPicture1`) ; plusieurs
joueurs ; changer les 8 images d'un coup (approche 2 écartée).

## Approches

1. **Note choisie, puis clic sur l'image** — retenue par Davo : chaque image se voit en
   place, à sa taille, avec son texte.
2. Bloc « Images de note » avec les 8 lignes dans le panneau de l'écran — plus rapide pour
   tout remplacer, mais sans voir l'image en place.

## Ce qui est décidé

- **Note affichée** : choix d'aperçu, jamais écrit dans le thème (comme « Afficher l'écran
  dessous »). Liste sous les onglets d'écrans, visible seulement sur l'écran Score
  (proposition de Claude). Libellés : textes du jeu (`SING_SCORE_…`, langue des textes du
  jeu). Par défaut : niveau 5, l'aperçu actuel ne change pas. Mémorisée pendant la session.
- **Serveur** : paramètre `rating` (0 à 7) de l'aperçu, ignoré hors Score ; une valeur
  absente ou invalide donne 5. Un score d'exemple par niveau (total dans les bornes de
  `ratingFor`), réparti notes / phrases / notes en or comme aujourd'hui ; le niveau 5 garde
  le score actuel (6230 / 1580 / 650).
- **Image sélectionnable** : la primitive de l'image porte un identifiant d'élément
  (ex. section `ScoreStaticRatingPicture1`, type « note ») ; seul l'onglet Style est actif.
- **Écriture** : `session.setBackground('Rating_<n>', fichier)` — même circuit que les fonds
  (modification du skin, Enregistrer / Abandonner, skin bloqué tant que non enregistré).
  Import : route existante des images de bouton, écran `score` → `[score]<nom>.png`.
- Textes d'interface en `en` / `fr`, tests des parsers et de la session.

## Ajout (12/12) : position et taille

Demandé par Davo après la première version. USDX (`TScreenScore.DrawRating`) : image
toujours carrée, de côté `W`, centrée sur (`X + W/2`, `Y + H/2`) de
`[ScoreStaticRatingPicture1]` ; `H` ne fait que placer le centre (0 : image cachée).

- Onglet **Organiser** actif pour l'image de la note : **X, Y** et un seul champ **Taille**
  qui écrit `W` et `H` avec la même valeur (zone carrée, image centrée). Pas de champ H ni
  de « Conserver les proportions ».
- **Glisser** l'image la déplace (X / Y écrits au relâchement, grille magnétique), comme une
  image fixe.
- Écriture dans le thème par le circuit des images fixes (`pinned-edit`, section recopiée
  du thème de base si besoin). Les valeurs montrées sont celles du thème (pas la zone
  dessinée, décalée quand `H` ≠ `W`).
- Le cadre éventuel (image fixe séparée, ex. `glass_box`) ne suit pas : à régler à part.

## Laissé au développeur

Scores d'exemple exacts de chaque niveau, nom de la clé de locale, emplacement exact de la
liste « Note » dans la colonne de gauche.
