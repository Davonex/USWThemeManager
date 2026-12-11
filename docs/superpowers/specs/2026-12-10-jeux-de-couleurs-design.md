# Jeux de couleurs — conception

Date : 2026-12-10. Suite de l'interface « à la draw.io » (PR #1, branche `feat/interface-drawio`).

## 1. Intention

Le panneau **Thème → Couleurs** doit permettre de travailler les couleurs d'un thème comme
un tout :

- **voir** le jeu de couleurs du thème, une seule fois (aujourd'hui les couleurs propres au
  thème s'affichent deux fois quand la teinte du skin n'est pas utilisée) ;
- **changer** tout le jeu d'un coup en reprenant celui d'un autre thème ou d'un jeu enregistré ;
- **modifier** les couleurs du thème ouvert ;
- **créer** un jeu de couleurs réutilisable d'un thème à l'autre.

Ce sont des réglages globaux : une modification de couleurs se **valide (Appliquer) ou
s'annule** explicitement, puis s'enregistre avec le reste par Fichier → Enregistrer.

## 2. Ce qu'est un jeu de couleurs

- USDX ne connaît que la section `[Colors]` d'un thème (`Nom = R V B`, 0 à 255) : celle du
  thème **seule**, ou celle du thème de base si le thème n'en a pas (pas de mélange des deux,
  `LoadColors` d'UThemes.pas) ; plus la teinte du skin (ColorDark, ColorLight… calculées par
  le jeu). C'est pourquoi un thème comme NouvelAn recopie toutes les couleurs de Modern dans
  sa propre section `[Colors]`. Les éléments désignent leur couleur **par son nom** (`Color = NA_Principal`).
- **Jeu de couleurs** = liste `nom → R V B`. Il vient :
  - de la **bibliothèque** de l'outil (choix de Davo : option B) ;
  - ou d'un **thème** : sa **signature de couleurs** = ce qu'il change par rapport à son
    thème de base (choix de Davo : option 3) : les couleurs de son `[Colors]` dont le nom
    n'existe pas dans le `[Colors]` du thème de base (ex. NA_…), **plus** celles qui y
    existent avec une **autre valeur** (ex. `White` modifié). Un thème sans thème de base
    (Modern) : toutes ses couleurs. Un thème sans section `[Colors]` : aucune.
  - Options écartées : toute la section `[Colors]` (appliquer NouvelAn remettrait aussi
    toutes les couleurs de Modern) ; seulement les noms absents du thème de base (un `White`
    modifié serait perdu).
- Les couleurs **calculées par le jeu** (palette de la teinte, couleurs des joueurs P1…P6)
  n'entrent jamais dans un jeu : elles dépendent du skin, pas du thème.

## 3. Bibliothèque (approche A, choisie)

- Un fichier par jeu : `<Nom>.ini` avec une section `[Colors]` au format USDX, UTF-8.
  Lisible et modifiable dans un éditeur ; une section `[Colors]` d'un thème peut y être
  collée telle quelle.
- Dossier : `COLOR_SETS_DIR` dans `.env` (optionnel), sinon `color-sets/` dans le dossier
  de l'outil, ignoré par git (même principe que `BACKUP_DIR` / `backups/`). Ajouté à
  `.env.example`. Jamais dans `USDX_DIR` ni `THEMES_DIR`.
- Nom d'un jeu : mêmes règles qu'un nom de thème pour « Enregistrer sous » (pas de
  séparateur de chemin, longueur limitée) ; chemin vérifié par `resolveInside`.
- Écriture atomique. Avant de **remplacer** ou **supprimer** un jeu, copie datée dans
  `BACKUP_DIR` (comme pour les thèmes).
- Fichier illisible ou ligne invalide : **avertissement**, la ligne (ou le jeu) est ignorée,
  jamais d'erreur serveur (règle 2 de CLAUDE.md).

Approches écartées : un seul fichier JSON (moins lisible, pas le format USDX) ;
`localStorage` (perdu avec le navigateur, pas partageable).

## 4. Appliquer un jeu : par nom (option 1, choisie)

- Une couleur du jeu qui existe dans le thème **prend la valeur du jeu** ; une couleur du jeu
  absente du thème est **ajoutée** à son `[Colors]` ; les autres couleurs du thème **ne
  bougent pas**.
- Avant de reprendre un jeu, le panneau montre **ce qui va changer** : pour chaque couleur
  modifiée, ancienne pastille → nouvelle pastille, et « nouvelle » pour une couleur ajoutée ;
  les couleurs identiques ne sont pas listées. Si rien ne change : message « Aucune
  différence ».
- Écarté pour l'instant : remplacement complet de `[Colors]`, correspondance manuelle des
  noms (« Gold → NA_Principal »), candidate pour plus tard.

## 5. Panneau Thème → Couleurs

```
┌ Couleurs ─────────────────────────── ✕ ┐
│ Partir de… [ ▾ Bibliothèque / Thèmes ] │
│   NA_Principal  ■ → ■                  │  ← différences du jeu choisi
│   NA_Bleu       (nouvelle) ■           │
│   [ Reprendre ces couleurs ]           │
│ ────────────────────────────────────── │
│ Teinte du skin (lecture seule)         │  ← seulement si le thème l'utilise
│   ColorDark ■  ColorLight ■  …         │
│ Couleurs du thème                      │
│   ■ NA_Fonce      15 25 60             │  ← modifiables
│   ■ NA_Principal 212 175 55            │
│   ▸ Autres couleurs (26)               │
│ [ Enregistrer comme jeu… ] [Supprimer] │
│ ────────────────────────────────────── │
│            [ Annuler ] [ Appliquer ]   │
└────────────────────────────────────────┘
```

- **Affichage unique** : le bloc du haut ne montre plus que la palette de la **teinte**, en
  lecture seule, et seulement quand le thème l'utilise. Les couleurs du thème n'apparaissent
  que dans l'éditeur : d'abord sa signature de couleurs (§ 2), puis les autres, repliées.
  _Choix de Claude_ : le groupe du haut suit la même définition que le jeu enregistré
  (aujourd'hui : noms absents du thème de base seulement), pour que ce qu'on voit en haut
  soit ce qu'« Enregistrer comme jeu » enregistre.
- **Partir de…** : liste groupée « Bibliothèque » (jeux enregistrés) puis « Thèmes » (les
  autres thèmes trouvés, le thème ouvert exclu). Choisir une source affiche les
  différences ; « Reprendre ces couleurs » les met dans l'éditeur.
- **Modifier** : comme aujourd'hui, une pastille par couleur ; l'aperçu suit en direct.
- **Enregistrer comme jeu…** : petite fenêtre « Nom du jeu » ; enregistre la signature de
  couleurs du thème (§ 2), calculée avec les modifications en cours du panneau (un `White`
  changé dans le brouillon en fait partie). Nom déjà pris :
  « Remplacer le jeu existant ? ». C'est aussi la façon de **créer** un jeu (pas de jeu vide)
  et de **modifier** un jeu de la bibliothèque (le reprendre, changer, réenregistrer sous
  le même nom).
- **Supprimer** : actif quand la source choisie est un jeu de la bibliothèque ; demande
  confirmation.

### Appliquer / Annuler (option 1, choisie)

- Les changements de couleurs faits dans le panneau forment un **brouillon** ; l'aperçu le
  montre en direct.
- **Appliquer** : le brouillon rejoint les modifications en attente (Enregistrer s'active) ;
  le fichier du thème n'est écrit que par Fichier → Enregistrer (Ctrl+S), comme le reste.
- **Annuler** : les couleurs redeviennent celles de l'ouverture du panneau. Seules les
  couleurs sont concernées : les autres modifications en attente (textes, boutons…) restent.
- Fermer le panneau (✕, Échap, autre entrée du menu Thème) avec un brouillon non appliqué :
  fenêtre « Appliquer / Annuler les changements de couleurs ».
- Changer de thème (Ouvrir, Nouveau, Relire les thèmes) ou Enregistrer avec un brouillon non
  appliqué : la même question vient d'abord, puis le comportement habituel.
- Changer d'écran, de teinte ou de langue du jeu : le brouillon est gardé.
- Enregistrer la bibliothèque (Enregistrer comme jeu, Supprimer) écrit tout de suite dans
  `COLOR_SETS_DIR` : ce n'est pas une modification du thème.
- Thème du jeu (non modifiable) : Appliquer fonctionne, l'enregistrement passe par
  « Enregistrer sous », comme aujourd'hui.

## 6. Serveur

- Lire les couleurs propres d'un thème : `GET /api/themes/:theme/colors` → `{ colors }`.
- Bibliothèque : `GET /api/color-sets` (`{ sets: [{ name, colors }], warnings }`),
  `PUT /api/color-sets/:name` (`{ colors }`, crée ou remplace), `DELETE /api/color-sets/:name`.
- Parser pur du fichier de jeu (lecture / écriture `[Colors]`), service d'accès disque,
  contrôleur, routes : selon l'architecture de CLAUDE.md. Validation des couleurs : la même
  que pour les modifications de `[Colors]` (`themeEdits.js`).
- Les couleurs ajoutées à un thème passent par les modifications existantes
  (`{ Colors: { Nom: "R V B" } }`), déjà acceptées par l'écriture du thème.

## 7. Contraintes

- Aucune nouvelle dépendance ; pas de framework ; CSP stricte ; textes en `en` et `fr`.
- Tests : parser du fichier de jeu, calcul des différences (fonction pure côté navigateur),
  service sur dossier temporaire (`mkdtemp`), API (noms refusés, chemin hors dossier,
  fichier invalide → avertissement).
- Travail sur une nouvelle branche `feat/jeux-de-couleurs` partant de `feat/interface-drawio`
  (la PR #1 reste telle quelle).

## 8. Hors périmètre

- Remplacement complet de `[Colors]` et correspondance manuelle des noms.
- Renommer un jeu (le réenregistrer sous un autre nom puis supprimer l'ancien suffit).
- Ajouter à la main une couleur d'un nouveau nom (elle arrive par un jeu).
- Modifier la palette de la teinte (calculée par le jeu).

## 9. Laissé au constructeur

Présentation exacte des différences et des boutons, clés i18n, découpage des fichiers
navigateur (ex. un module `colorSets.js` à côté de `themePanel.js`).

Décisions du constructeur (relecture de la conception) :

- Nom de couleur invalide (ex. accentué) ou couleur calculée (ColorLight…) dans un jeu ou un
  thème source : ignoré avec un avertissement.
- Noms de couleurs comparés sans tenir compte de la casse, comme l'écriture INI.
- `COLOR_SETS_DIR` lu et vérifié comme `BACKUP_DIR` (`src/config/`).
- Le brouillon vit dans le navigateur et s'ajoute aux modifications en attente pour l'aperçu.
