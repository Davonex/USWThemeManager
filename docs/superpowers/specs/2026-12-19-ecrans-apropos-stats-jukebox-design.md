# Écrans À propos, Statistiques et Jukebox — conception

Date : 2026-12-19. Demande de Davo : « faire un update du plan et ajouter les écrans À propos,
Jukebox, Stat ». Option retenue pour le Jukebox : **A** (choix de la playlist + lecture avec la
liste ouverte).

## Intention

Avoir dans l'outil les écrans de thème qu'on voit dans le jeu, pour régler un thème (NouvelAn)
sans relancer USDX à chaque essai. Comme pour les écrans précédents : reproduction fidèle du
code d'USDX, éléments du thème sélectionnables et modifiables, rien n'est écrit sans
« Enregistrer ».

- **Objectifs** : 5 nouveaux écrans (À propos, Statistiques accueil, Statistiques détail,
  Jukebox choix de la playlist, Jukebox lecture), mise à jour de PLAN.md.
- **Hors périmètre** (option A) : menu de la chanson du Jukebox (`JukeboxSongMenu…`), panneau
  d'options du Jukebox (`JukeboxSongOptions…`), bloc « chanson en cours »
  (`JukeboxStaticActualSong…`, `JukeboxTextActualSong…`, visible seulement liste fermée),
  crédits de l'écran À propos (texte anglais écrit dans le code, pas dans le thème).
- **Anti-objectifs** : lire la base de scores du jeu (`Ultrastar.db`) ou les chansons réelles ;
  écrire quoi que ce soit dans USDX_DIR ; inventer des sections de thème que le jeu ne lit pas.

## Approches

1. **Un constructeur de scène par écran, données d'exemple fixes** (retenue) : comme Fête,
   Tournoi et Score. Simple, testable, cohérent avec l'existant.
2. Lire les vraies statistiques et la vraie liste de chansons du jeu : rejetée (accès à la base
   SQLite, nouvelle dépendance, aperçu qui change d'une machine à l'autre).
3. Jukebox complet (option B : menu de la chanson et options) : rejetée par Davo pour cette fois.

## Référence USDX (relevée dans le code, branche master)

### À propos — `UScreenAbout.pas`

- Sections : `AboutMain` (Basic : Background, Static*, Text*, ButtonCollection*),
  `AboutMainButtonCredits`, `AboutMainButtonExit`, `AboutMainTextOverview`.
- Create : `AddText(TextOverview)` **avant** `LoadFromTheme` (donc avant les textes numérotés),
  puis boutons Crédits et Retour ; `Interaction := 0` → **Crédits sélectionné**.
- OnShow : texte de présentation = `ABOUT_OVERVIEW` traduit.
- Dessin : `TMenu.Draw` habituel (ordre de `TMenu.DrawFG`).

### Statistiques, accueil — `UScreenStatMain.pas`

- Sections : `StatMain` (Basic), `StatMainButtonScores`, `…Singers`, `…Songs`, `…Bands`,
  `…Exit`, `StatMainTextOverview`.
- Create : texte de présentation d'abord, `LoadFromTheme`, puis les 5 boutons. Bouton sans
  texte dans le thème : `AddButtonText(14, 20, …)` avec `STAT_DESC_SCORES`, `…_SINGERS`,
  `…_SONGS`, `…_BANDS`, et pour Retour `SING_OPTIONS_EXIT` (même règle que la Recherche :
  à la première modification, l'outil écrit ce texte dans le thème). `Interaction := 0` →
  **Scores sélectionné**.
- Texte de présentation = `INTRO + '\n \n' + SONG + '\n \n' + PLAYER` :
  - `STAT_OVERVIEW_INTRO` : `[US_VERSION, jour, mois, année]` (date de remise à zéro) ;
  - `STAT_OVERVIEW_SONG` : `[nb chansons, nb chantées, nb jamais chantées, nb avec vidéo,
    artiste le plus chanté, titre le plus chanté]` ;
  - `STAT_OVERVIEW_PLAYER` : `[nb joueurs, meilleur joueur, son score moyen, auteur du
    meilleur score, meilleur score]`.
    Formats Delphi (`%0:s`, `%1:.2d`, `%2:d`…).

### Statistiques, détail — `UScreenStatDetail.pas`

- Sections : `StatDetail` (Basic), `StatDetailButtonNext`, `…Prev`, `…Reverse`, `…Exit`,
  `StatDetailTextDescription`, `StatDetailTextPage`, `StatDetailTextList<n>` (n = 1, 2… tant
  que la section existe ; Modern en a 10).
- Create : lignes de la liste d'abord, puis Description, Page, `LoadFromTheme`, puis les
  4 boutons ; bouton sans texte : `STAT_NEXT`, `STAT_PREV`, `STAT_REVERSE`, et pour Retour
  **`SING_OPTIONS_NETWORK_DESC`** (le jeu prend la description « Réseau » : on reproduit).
  `Interaction := 0` → **Page suivante sélectionné**.
- 4 types (`Ord(Typ)`) : 0 meilleurs scores, 1 meilleurs chanteurs, 2 chansons favorites,
  3 artistes favoris. Titre : `STAT_DESC_<TYPE>` (non inversé).
- Lignes (`STAT_FORMAT_<TYPE>`) :
  - Scores : `[chanteur, score, niveau (SING_EASY / _MEDIUM / _HARD), artiste, titre, date]`,
    la date formatée par `STAT_FORMAT_DATE` ;
  - Chanteurs : `[nom, score moyen]` ; Chansons : `[artiste, titre, nb fois]` ;
    Artistes : `[artiste, nb fois]`.
- Page : `STAT_PAGE` `[page, nb pages, entrées sur cette page, total]`.
- Liste vide (0 section `TextList`) : le jeu divise par zéro. L'outil ne dessine aucune ligne
  et ajoute un avertissement.

### Jukebox, choix de la playlist — `UScreenJukeboxPlaylist.pas`

- Sections : `JukeboxPlaylist` (Basic), `JukeboxPlaylistSelectPlayList`,
  `JukeboxPlaylistSelectPlayList2` (listes de choix, `ShowArrows` imposé à vrai par le code).
- Valeurs : liste 1 = `PARTY_PLAYLIST_ALL` (choix 0 sur 4), liste 2 = « --- ».
  `Interaction := 0` → **liste 1 sélectionnée**.

### Jukebox, lecture — `UScreenJukebox.pas`, `UDraw.pas`

- `Draw` n'appelle pas `TMenu.Draw` : seuls les éléments ci-dessous sont dessinés, dans cet
  ordre. Les sections Basic `JukeboxStatic<n>` / `JukeboxText<n>` sont chargées mais **jamais
  dessinées**.
  1. Fond de la chanson (image ou vidéo) : dans l'aperçu, pas de chanson → noir. Correction
     après revue : UThemes.pas ne charge pas `[JukeboxBackground]` (pas de ThemeLoadBasic pour
     Jukebox), ce fond n'est donc ni dessiné ni proposé.
  2. Paroles (`SingDrawJukebox`) : barres fixes du code, **pas dans le thème** : haute
     X 40, Y 490, W 720, H 52 ; basse X 40, Y 540, W 720, H 52. Paroles d'exemple, non
     modifiables.
  3. Liste (`DrawPlaylist`, visible à l'ouverture) : `JukeboxTimeBackground`,
     `JukeboxTimeProgress` (rectangle de couleur), `JukeboxSongListBackground`, pochette
     (`JukeboxSongCover`, position seulement, image `SongCover` du skin, alpha 0,7), texte du
     temps (section commentée dans le jeu : non dessiné), `JukeboxSongListUp` / `…Down`,
     `JukeboxListText`, `JukeboxCountText` (« 1/<nb> »), boutons `JukeboxFind`, `JukeboxSort`,
     `JukeboxRepeat`, `JukeboxRandom`, `JukeboxLyric`, `JukeboxSongListClose`,
     `JukeboxOptions`, `JukeboxSongListFixPin`, `JukeboxPlayPause`, puis les **10 lignes**
     `JukeboxSongDescription` (Y = Y + H × i). Ligne : Text1 = « Artiste - Titre », Text2
     vide ; ligne de la chanson en cours non sélectionnée : textes à la couleur `Color` de
     `JukeboxSongDescription`, sinon blancs.
  4. Barre de progression (`SingDrawJukeboxTimeBar`) : par-dessus `JukeboxTimeProgress`,
     largeur × avancement, couleur de `JukeboxSongMenuTimeProgress`.
- Bouton Tri : Text1 = libellé du tri imposé par le code (`OPTION_VALUE_ARTIST` pour le tri
  par artiste). Recherche : Text1 vide (champ de saisie), Text2 = `JUKEBOX_FIND` du thème.
- État d'ouverture : `Interaction := 0`, `ActualInteraction := 0` → 1ʳᵉ ligne sélectionnée et
  chanson en cours (donc textes blancs).

## Ce que montre l'outil

### Onglets

- **Écrans** : « À propos » après Options, puis intertitre « Statistiques » avec « Accueil »
  et « Détail ».
- Nouveau groupe **Jukebox** (4ᵉ onglet de gauche, après Fête) : « Choix de la playlist »,
  « Lecture ». Barre d'état : « Jukebox : Lecture », « Statistiques : Détail »
  (mécanisme `GROUP_TITLE_KEYS` déjà en place).

### Données d'exemple (fixes, jamais écrites)

- Accueil : 1 250 chansons, 412 chantées, 838 jamais chantées, 300 avec vidéo ; chanson la plus
  chantée « Queen - Bohemian Rhapsody » ; 6 joueurs ; meilleur joueur « Anna » (moyenne 7 420),
  meilleur score « Marc » (9 870) ; remise à zéro le 01/01/2026 ; `US_VERSION` comme ailleurs
  (sans numéro).
- Détail : 27 entrées par type, page 1 sur 3, 10 entrées affichées ; noms, chansons et
  scores d'exemple décroissants ; niveau Moyen ; dates en 2026.
- **Liste « Type »** sous les écrans (Statistiques : Détail seulement, comme « Note affichée ») :
  Meilleurs scores (défaut), Meilleurs chanteurs, Chansons favorites, Artistes favoris ;
  paramètre d'aperçu `stat` (0 à 3, valeur invalide = 0), jamais écrit.
- Jukebox : 25 chansons d'exemple (« 1/25 »), tri par artiste, avancement 40 %, paroles
  d'exemple (celles de l'écran Chant).

### Sauts de ligne `\n`

USDX coupe un texte sur la suite littérale `\n` (TText.SetText), même sans largeur `W`. Les
textes de statistiques en dépendent. L'outil fait de même pour tous les textes (rendu et
mesure de la zone cliquable) : nouveau comportement commun, testé.

### Formats Delphi

Petite fonction pure `formatDelphi(format, args)` : `%<n>:s`, `%<n>:d`, `%<n>:.<w>d`
(zéros à gauche), `%s` / `%d` sans index (rang suivant). Argument manquant : le format est
laissé tel quel (le jeu journalise une erreur et n'affiche rien de neuf).

### Modification

- Tous les éléments venant du thème sont sélectionnables, comme sur les autres écrans :
  boutons, images fixes, textes, listes de choix.
- Les 10 lignes du Jukebox appartiennent à une seule section : un clic sur n'importe quelle
  ligne sélectionne `JukeboxSongDescription` ; la position modifiée est celle de la
  1ʳᵉ ligne (les autres suivent).
- `JukeboxSongCover` (position seulement) : onglet Organiser seulement (X, Y, W, H).
- `JukeboxTimeProgress` (rectangle de couleur) : couleur et position.
- Non modifiables ici : paroles (pas dans le thème), lignes de statistiques et texte de
  présentation pour leur **contenu** (imposé par le jeu ; police, taille, couleur et position
  restent modifiables).

### Images importées

Préfixes `[about]`, `[stat]` (celui de Modern : `[stat]mainBG1.png`), `[jukebox]` ; fonds `[bg-about]`, `[bg-stat]`, `[bg-jukebox]`.

### PLAN.md

- § 8 septies : ✓ pour À propos, Statistiques ; ligne Jukebox scindée en « Jukebox : choix de
  la playlist » ✓, « Jukebox : lecture (liste ouverte) » ✓, « Jukebox : menu de la chanson,
  options » —.
- Nouveau § 8 decies qui décrit ces écrans et leurs choix ; compteur de tests à jour.

## Laissé à l'implémenteur

- Le comportement exact du rectangle `JukeboxTimeProgress` (couleur pleine ou non sous la
  barre d'avancement) : à vérifier dans `UMenuStatic` / `AddStaticColorRectangle`.
- Tri : vérifié, `Ini.Sorting` vaut Artiste par défaut (UIni.pas, `Ord(sArtist)`) : lignes « Artiste - Titre », bouton `OPTION_VALUE_ARTIST`.
- ~~Le fond par défaut quand `[JukeboxBackground]` manque~~ : sans objet, le jeu ne lit pas cette section.
- Les noms d'exemple et les textes de paroles.
