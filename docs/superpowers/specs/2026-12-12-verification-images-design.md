# Vérifier les images du thème — conception courte

## Pourquoi

« Fichier → Tester dans le jeu… » liste les images `../…` introuvables, sans dire si c'est
grave. Exemple réel (Champagne) : `[color]hue.png`, `[icon]search.png`, `[icon]songmenu.png`,
`[jukebox]song.png`, `[menu]popUpBG.png` sont déclarées dans le skin (`Hue`, `MainSearch`,
`IconSongMenu`, `JukeboxSong`, `PopUpBG`) mais **rien ne les utilise** : ni le thème, ni
Modern, ni le code d'USDX (restes d'un ancien skin). Davo veut **savoir si c'est grave**, pas
corriger depuis la liste.

## Objectifs

- Un verdict par image manquante :
  - **À corriger** : utilisée par un élément (section du thème) ou chargée par le code du jeu ;
    on affiche l'**écran** et l'**élément** (section) qui l'utilisent.
  - **Sans effet** : déclarée dans le skin, mais rien ne la demande.
- Valable pour **tous les écrans d'USDX**, y compris ceux que l'outil ne dessine pas.
- Deux endroits : **menu Thème → « Vérifier les images… »** (liste complète, tous les skins du
  thème) et le **compte rendu de « Tester dans le jeu »** (verdict à côté de chaque image
  introuvable).

## Non-objectifs

- Pas de correction depuis la liste (ni remplacement, ni suppression de lignes du skin).
- Pas de lien vers l'élément dans l'aperçu.
- Pas de contrôle des dimensions ou du format des images.

## Approches considérées

- **A. Analyse commune (choisie)** : un parser pur fait le lien image → clé du skin → sections
  du thème → écran ; utilisé par le menu et par « Tester dans le jeu ». Une seule règle, testée,
  indépendante des écrans dessinés.
- B. Compte rendu de « Tester dans le jeu » seulement : rien dans le menu, images `../…`
  seulement.
- C. Dessiner tous les écrans et collecter leurs avertissements : écartée, l'outil ne dessine
  que 11 écrans / popups sur plus de 40 ; une image du Jukebox passerait pour « sans effet ».

## Règles retenues

1. **Images d'un skin** : chaque entrée de `[Textures]` (clé = nom de texture, valeur =
   fichier). Manquante = fichier introuvable par `themeLibrary.locateTexture` (THEMES_DIR puis
   USDX_DIR). Noms de texture comparés **en respectant la casse**, comme
   `TSkin.GetTextureFileName` (USkins.pas) et `textureFile()` de l'outil.
2. **Utilisation par le thème** : toute clé de section dont le nom contient `tex` (casse
   ignorée : `Tex`, `TexSBG`, `FadeTex`, `DTex`, `FirstTexture`…) et dont la valeur est le nom
   de la texture. Sections lues dans le thème **et** son BaseTheme (une section du thème
   masque celle de même nom de la base, comme `sectionResolver`).
3. **Utilisation par le code du jeu** : liste fixe relevée dans les sources d'USDX
   (2026-12-12), chaque nom rattaché à un écran :
   - `UGraphic.pas` : NotePerfectStar, NoteStar, Ball, LyricHelpBar, Select_ArrowLeft,
     Select_ArrowRight, Cursor, Cursor_Pressed, TimeBar, JukeboxTimeBar, SingBarBack,
     SingBarBar, SingBarFront, LineBonusBack, Rating_0 à Rating_7, GrayLeft/Mid/Right,
     NotePlainLeft/Mid/Right, NoteBGLeft/Mid/Right (et leurs variantes `…Rap`), ScoreBG ;
   - `UScreenScore.pas` : ScoreLevel_Dark, _Light, _Lightest et leurs variantes `_Round` ;
   - `UScreenSong.pas` / `UScreenJukebox.pas` : SongCover ;
   - `UScreenName.pas` : NoAvatar_P1 à NoAvatar_P6 ;
   - `UScreenPopup.pas` : ProgressBar ; `UScreenOptionsJukebox.pas` : Picker.
4. **Écran** : déduit du nom de la section par le **préfixe le plus long** du tableau du
   PLAN § 8 septies (`SongJumpto` avant `Song`, `OptionsSub` avant `Options`, `ScoreFourP` →
   Score…). Section `Default…` : « commun » + les écrans des sections qui en héritent
   (`Inherits`). Préfixe inconnu : « autre » avec le nom de la section.
   Exception (relecture finale) : `[EditSubBackgroundImage]` n'est pas un usage, le jeu
   remplace son image par le fond de la chanson (UScreenEditSub.OnShow).
5. **Demandée mais non déclarée** (mon choix, gratuit avec la même analyse) : une texture
   demandée par une section mais absente du `[Textures]` du skin est aussi **À corriger**.
6. Un skin illisible produit un avertissement (règle 2 de CLAUDE.md), jamais d'erreur 500.

## Découpage (indicatif, au constructeur)

- `src/parsers/textureUsage.js` (pur, testé) : usages des textures dans le thème + base,
  liste du code du jeu, table des préfixes → écran.
- Service (themeLibrary ou nouveau `imageCheck.js`) : lit les skins, cherche les fichiers,
  applique les verdicts.
- `GET /api/themes/:theme/image-check` → `{ data: { skins: [{ skin, images: [{ texture,
  file, verdict, uses: [{ screen, section }] }] }] } }`, triées : À corriger puis Sans effet.
- `gameDeploy.js` : chaque image introuvable renvoyée avec son verdict et ses écrans.
- Interface : entrée de menu Thème, fenêtre Bootstrap (groupes par verdict, écran +
  section), compte rendu de « Tester dans le jeu » enrichi ; textes en `en` / `fr`.

## Laissé au constructeur

- Nom exact des écrans affichés (clés i18n), présentation de la fenêtre.
- Où placer la table des préfixes (réutiliser ce qui existe dans `screenBackground.js` si
  possible).
