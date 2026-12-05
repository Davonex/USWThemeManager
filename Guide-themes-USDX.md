# Créer et modifier un thème UltraStar Deluxe à la main

Ce guide explique comment personnaliser un thème d'UltraStar Deluxe (USDX) en éditant
directement les fichiers `.ini` avec un éditeur de texte (Notepad, Notepad++, VS Code…).

Il couvre trois sujets :

1. [Ajouter / modifier les couleurs](#1-ajouter--modifier-les-couleurs)
2. [Ajouter / modifier les fonds (backgrounds)](#2-ajouter--modifier-les-fonds-backgrounds)
3. [Ajouter / modifier les boutons](#3-ajouter--modifier-les-boutons)

Les exemples utilisent un thème `NouvelAn` basé sur le thème `Modern` fourni avec le jeu.

---

## 0. Avant de commencer

### Où sont les thèmes

Les thèmes sont dans le dossier `themes` du jeu (par exemple
`C:\Program Files (x86)\UltraStar Deluxe\themes`) :

```text
themes\
├── Modern.ini            ← le THÈME : positions, tailles, couleurs, textes
├── Modern\               ← le dossier des SKINS du thème
│   ├── Blue.ini          ← un SKIN : la liste des images utilisées
│   ├── Winter.ini        ← un autre skin du même thème
│   ├── [bg-main]blue.jpg ← les images
│   └── …
├── NouvelAn.ini
└── NouvelAn\
    ├── 2026.ini
    ├── [bg-main]2026.jpg
    └── …
```

Retiens la différence entre les deux types de fichiers :

| Fichier | Rôle | Exemple |
|---|---|---|
| **Thème** (`NouvelAn.ini`) | **Où** et **comment** les éléments sont dessinés : position, taille, couleur, police, texte. | `X = 95`, `Color = ColorLight` |
| **Skin** (`NouvelAn\2026.ini`) | **Quelle image** correspond à chaque nom de texture. | `MainBG = [bg-main]2026.jpg` |

Le thème ne parle jamais de fichiers image directement : il utilise des **noms de textures**
(`Tex = MainBG`), que le skin traduit en fichiers.

### Règles de base

- **Fais une copie de sauvegarde** des fichiers avant de les modifier.
- Ne modifie pas `Modern.ini` ni `Deluxe.ini` : crée ton propre thème basé sur eux (voir
  ci-dessous). Une mise à jour du jeu peut écraser les thèmes fournis.
- Les lignes qui commencent par `;` ou `#` sont des commentaires.
- Les coordonnées sont toujours données pour un écran de **800 × 600**, quelle que soit la
  résolution réelle du jeu. `X = 0, Y = 0` est le coin en haut à gauche.
- Les **noms de textures** et de **couleurs** respectent les majuscules : `MainBG` et
  `mainbg` sont deux noms différents.
- Après une modification, **relance le jeu** pour voir le résultat (ou change de thème puis
  reviens au tien dans les options).

### Créer son propre thème à partir de Modern

Fichier `themes\NouvelAn.ini` :

```ini
[Theme]
Name = NouvelAn
Creator = Ton nom
US_Version = USD 110
BaseTheme = Modern
DefaultSkin = 2026
```

| Clé | Rôle |
|---|---|
| `Name` | Nom du thème affiché dans les options du jeu. |
| `US_Version` | Doit valoir `USD 110`, sinon le jeu ignore le thème. |
| `BaseTheme` | Thème de base : tout ce que tu n'écris pas est repris de ce thème. |
| `DefaultSkin` | Skin choisi par défaut (le `Name` de la section `[Skin]`, voir plus bas). |

Grâce à `BaseTheme = Modern`, ton fichier peut être **presque vide** : tu n'écris que ce qui
change. Si tu écris une section qui existe dans Modern, seules les clés que tu écris
remplacent celles de Modern ; les autres sont reprises de Modern.

**Attention : une clé laissée vide ne remplace rien.** Avec `Text =` (sans valeur), le jeu
reprend la valeur de Modern (ou de la section indiquée par `Inherits`). Pour « effacer »
quelque chose, il faut donc une vraie valeur (voir l'exemple 3.4).

Fichier `themes\NouvelAn\2026.ini` (le skin) :

```ini
[Skin]
Theme = NouvelAn
Name = 2026
Color = Brown

[Textures]
MainBG = [bg-main]2026.jpg
LoadingBG = [bg-load]2026.jpg
```

| Clé | Rôle |
|---|---|
| `Theme` | **Doit être exactement le `Name` du thème.** Un thème sans aucun skin rattaché est ignoré par le jeu. |
| `Name` | Nom du skin, affiché dans les options. |
| `Color` | Couleur proposée par défaut avec ce skin : `Blue`, `Green`, `Pink`, `Red`, `Violet`, `Orange`, `Yellow`, `Brown` ou `Black`. |

Dans `[Textures]`, chaque ligne associe un **nom de texture** à un **fichier**, relatif au
dossier du skin :

- `[bg-main]2026.jpg` : fichier dans le même dossier que le skin (`themes\NouvelAn\`) ;
- `../Modern/[main]button.png` : fichier d'un autre thème (ici celui de Modern), ce qui
  évite de recopier toutes les images.

> Pour un skin basé sur Modern, le plus simple est de **copier `Modern\Blue.ini`**, de
> remplacer `Theme`, `Name` et `Color` dans `[Skin]`, puis d'ajouter `../Modern/` devant les
> images que tu ne changes pas.

### Les éléments d'un écran

Chaque écran est décrit par des sections dont le nom commence par celui de l'écran :

| Préfixe | Écran |
|---|---|
| `Loading` | Chargement |
| `Main` | Menu principal |
| `Options` | Menu des options |
| `SongRoulette`, `SongChessboard`, `SongList` | Choix des chansons (selon l'affichage choisi dans les options) |
| `Sing` | Écran de chant |
| `Score` | Écran de score |
| `CheckPopup` | Fenêtre de question Oui / Non (dont « Quitter le jeu ? ») |
| `SongJumpto` | Fenêtre Recherche (touche J) |

On y trouve quatre types d'éléments, **dessinés dans cet ordre** (l'ordre des sections et la
clé `Z` ne changent rien) :

1. le **fond** : `[MainBackground]` ;
2. les **images fixes** (statiques) : `[MainStatic1]`, `[MainStatic2]`…
3. les **textes** : `[MainText1]`, `[MainText2]`…
4. les **boutons** : `[MainButtonSolo]`, `[MainButtonMulti]`…

Les sections numérotées doivent se suivre sans trou : si `[MainStatic7]` n'existe pas,
`[MainStatic8]` est ignorée.

### Réutiliser une section : `Inherits`

Une section peut reprendre les clés d'une autre avec `Inherits` :

```ini
[MainStatic7]
Inherits = DefaultBar1
Y = 400
```

`[MainStatic7]` reprend tout `[DefaultBar1]`, sauf `Y`. On peut enchaîner jusqu'à 10 niveaux.

### Désactiver une section

```ini
[MainStatic3]
Enabled = 0
```

La section est ignorée, mais la numérotation continue avec `[MainStatic4]`.

---

## 1. Ajouter / modifier les couleurs

### 1.1 Où se règle une couleur

Presque tous les éléments ont une clé `Color` qui donne un **nom de couleur** :

```ini
[MainText1]
Color = ColorLight
```

On peut aussi donner la couleur directement, avec des valeurs de **0 à 1** :

```ini
[MainText1]
ColR = 1
ColG = 0.8
ColB = 0.2
```

Si `Color` contient un nom qui existe, il est prioritaire sur `ColR` / `ColG` / `ColB`.

### 1.2 Les couleurs nommées

Elles viennent de trois sources :

| Couleurs | Origine | Modifiables dans le thème ? |
|---|---|---|
| `White`, `Black`, `GrayLight`, `LightBlue`… | Section `[Colors]` du thème | **Oui** |
| `ColorDark`, `ColorLight`, `ColorLightest` | Calculées par le jeu à partir de la **couleur choisie dans les options** (Bleu, Vert, Rose…) | **Non** : une ligne `ColorDark = …` dans `[Colors]` est sans effet |
| `P1Dark`, `P1Light`, `P1Lightest` … `P6…` | Couleur de chaque joueur (options du jeu) | Non |

C'est pour ça que les thèmes de base changent de couleur quand on change la couleur dans les
options : leurs boutons utilisent `ColorDark` / `ColorLight`.

### 1.3 Ajouter tes propres couleurs

Les couleurs de `[Colors]` s'écrivent en **R G B de 0 à 255** :

```ini
[Colors]
White = 255 255 255
Black = 0 0 0
NA_Fonce = 40 30 10
NA_Principal = 212 175 55
NA_Clair = 250 235 180
```

Puis utilise-les dans les éléments :

```ini
[MainButtonSolo]
Color = NA_Principal
DColor = NA_Fonce
```

**Point important :** la section `[Colors]` **n'est pas fusionnée** avec celle du thème de
base. Dès que ton thème a sa propre section `[Colors]`, le jeu **n'utilise plus du tout
celle de Modern**. Il faut donc **recopier dans ta section toutes les couleurs de Modern**
utilisées par ton thème (`White`, `WhiteGray`, `LightBlue`…), puis ajouter les tiennes.
Le plus simple : copier toute la section `[Colors]` de `Modern.ini` et ajouter tes lignes à
la fin.

Conseil : préfixe tes couleurs (`NA_…`) pour les repérer facilement.

### 1.4 Remplacer la couleur du jeu par les tiennes

Pour qu'un thème garde **ses** couleurs quelle que soit l'option choisie dans le jeu,
remplace `ColorDark`, `ColorLight` et `ColorLightest` par tes couleurs dans les sections
concernées :

| Dans Modern | Dans ton thème |
|---|---|
| `Color = ColorDark` | `Color = NA_Fonce` |
| `Color = ColorLight` | `Color = NA_Principal` |
| `Color = ColorLightest` | `Color = NA_Clair` |

Il faut le faire dans chaque section qui les utilise (recherche « ColorLight » dans
`Modern.ini` pour les trouver), en recopiant la section dans ton thème avec seulement la
ligne `Color` (ou `DColor`) changée.

### 1.5 Comment la couleur s'applique à une image : `Type`

Pour une image (statique, bouton), la clé `Type` décide de l'effet de `Color` :

| `Type` | Effet de la couleur | Usage |
|---|---|---|
| `Plain` | Aucun : l'image est affichée telle quelle, sans transparence. | Photos de fond |
| `Transparent` | L'image est **multipliée** par la couleur et garde sa transparence. Avec `White`, l'image est inchangée. | Icônes, images PNG |
| `Colorized` | La **teinte** de l'image est remplacée par celle de la couleur, en gardant ses ombres et lumières. Les parties grises ou blanches restent grises. | Boutons et barres dessinés en niveaux de couleur |

---

## 2. Ajouter / modifier les fonds (backgrounds)

### 2.1 Fond d'un écran

Le fond se règle en deux endroits.

**Dans le thème**, la section `[<Écran>Background]` donne le **nom de texture** :

```ini
[MainBackground]
Tex = MainBG
```

**Dans le skin**, la section `[Textures]` donne le **fichier** :

```ini
[Textures]
MainBG = [bg-main]2026.jpg
```

Le plus souvent, il suffit donc de **changer la ligne du skin** : Modern utilise déjà les noms
ci-dessous.

| Écran | Section du thème | Nom de texture (Modern) |
|---|---|---|
| Chargement | `[LoadingBackground]` | `LoadingBG` |
| Menu principal | `[MainBackground]` | `MainBG` |
| Options | `[OptionsBackground]` | `OptionsBG` |
| Choix des chansons | `[SongRouletteBackground]` … | `SongBG` |
| Score | `[ScoreBackground]` | `ScoreScreenBG` |

Exemple : un fond de fête pour le menu principal et le chargement, les autres écrans gardant
celui de Modern :

```ini
[Textures]
LoadingBG      = [bg-load]2026.jpg
MainBG         = [bg-main]2026.jpg
SongBG         = ../Modern/[bg-main]blue.jpg
OptionsBG      = ../Modern/[bg-main]blue.jpg
ScoreScreenBG  = ../Modern/[bg-main]blue.jpg
```

Conseils pour les images de fond :

- format **4/3**, idéalement **800 × 600** ou plus (1024 × 768, 1600 × 1200) : l'image est
  étirée sur tout l'écran ;
- garde la convention de nom `[bg-main]…`, `[bg-load]…` : elle permet de les retrouver
  facilement ;
- pense que les menus et textes viendront par-dessus : évite les zones trop chargées.

### 2.2 Teinter ou assombrir un fond

Dans la section du fond, `ColR` / `ColG` / `ColB` (0 à 1) multiplient l'image et `Alpha`
règle son opacité :

```ini
[MainBackground]
Tex = MainBG
ColR = 0.8
ColG = 0.8
ColB = 1
```

Remarque : dans les sections de fond, `Color = …` et `Type = …` sont **ignorés** par le jeu.

### 2.3 Fond des fenêtres (popups)

Les fenêtres ont deux parties :

1. un **voile** sur l'écran du dessous, section `[…Background]` (couleur et transparence) ;
2. l'**image de la fenêtre** elle-même, qui est le premier statique de la fenêtre.

```ini
[CheckPopupBackground]
Type = Fade
ColR = 0
ColG = 0
ColB = 0
Alpha = 0.4

[CheckPopupStatic1]
Tex = interface_dialog_background
X = 200
Y = 150
W = 400
H = 200
Color = White
Type = Transparent
```

Pour changer l'image de la fenêtre, change la ligne du skin :

```ini
[Textures]
interface_dialog_background = [popup]fenetre.png
```

Attention, plusieurs fenêtres partagent la même image :

| Nom de texture | Fenêtres qui l'utilisent (Modern) |
|---|---|
| `interface_dialog_background` | Question Oui / Non (« Quitter le jeu ? »), Erreur, Nouvel utilisateur, Téléchargement des scores |
| `interface_dialog_backgroundtop2` | Recherche (touche J) |
| `interface_dialog_backgroundtop` | Menu des chansons (touche M) |
| `interface_dialog_background2` | Envoi du score |

Si tu veux une image **seulement pour une fenêtre**, invente un nouveau nom de texture
dans le skin et utilise-le dans le statique de cette fenêtre :

```ini
; skin
[Textures]
NA_FenetreQuitter = [popup]quitter.png

; thème
[CheckPopupStatic1]
Tex = NA_FenetreQuitter
```

Utilise un **PNG avec transparence** pour avoir des coins arrondis ou une ombre.

---

## 3. Ajouter / modifier les boutons

### 3.1 Les clés d'un bouton

```ini
[OptionsButtonGame]
X = 95
Y = 165
W = 150
H = 50
Tex = Button
Type = Transparent
Color = ColorLight
DColor = ColorDark
Texts = 1
Fade = 1
FadeText = 1
SelectH = 100
FadeTex = ButtonFade
FadeTexPos = 0

[OptionsButtonGameText1]
Inherits = DefaultButtonFadeText
Text = SING_OPTIONS_GAME
```

| Clé | Rôle |
|---|---|
| `X`, `Y`, `W`, `H` | Position et taille du bouton. |
| `Tex` | Nom de texture de l'image du bouton (défini dans le skin). |
| `Type` | Effet de la couleur sur l'image (voir 1.5). |
| `Color` / `DColor` | Couleur quand le bouton est **sélectionné** / **non sélectionné**. |
| `Int` / `DInt` | Intensité (0 à 1) quand il est sélectionné / non sélectionné. `DInt = 0.6` assombrit les boutons non sélectionnés. |
| `SelectW`, `SelectH` | Taille quand le bouton est sélectionné (par défaut : `W`, `H`). |
| `Fade` | `1` : le bouton s'agrandit avec une image de dégradé quand il est sélectionné. |
| `FadeTex`, `FadeTexPos` | Image du dégradé et sa position : `0` au-dessus, `1` à gauche, `2` en dessous, `3` à droite. |
| `FadeText` | `1` : le texte se déplace avec l'agrandissement. |
| `Reflection`, `ReflectionSpacing` | Reflet sous le bouton, et son écart. |
| `Visible` | `0` pour cacher le bouton. |
| `Texts` | Nombre de textes du bouton : sections `[…Text1]`, `[…Text2]`… |

### 3.2 Les textes d'un bouton

```ini
[OptionsButtonGameText1]
X = 75
Y = 10
Font = 0
Style = 0
Size = 30
Align = 1
Color = White
Text = SING_OPTIONS_GAME
```

| Clé | Rôle |
|---|---|
| `X`, `Y` | Position **par rapport au coin du bouton**. |
| `Text` | Texte affiché. Une clé en majuscules (`SING_OPTIONS_GAME`) est traduite avec les fichiers `languages\*.ini` du jeu ; sinon le texte est affiché tel quel. |
| `Font` | Police : numéro dans l'ordre du fichier `fonts\fonts.ini` du jeu (0 = la première). |
| `Style` | `0` normal, `1` gras, `2` contour, `3` gras haute résolution. |
| `Size` | Taille du texte. |
| `Align` | `0` à gauche, `1` centré, `2` à droite (par rapport à `X`). |
| `W`, `H` | Facultatifs : au-delà de la largeur `W`, le texte passe à la ligne ; s'il dépasse la hauteur `H`, sa taille diminue. |

Ces clés sont les mêmes pour tous les textes (`[MainText1]`, etc.), avec `X`, `Y` donnés
par rapport à l'écran.

### 3.3 Les boutons de chaque écran

| Écran | Boutons |
|---|---|
| Menu principal | `MainButtonSolo`, `MainButtonMulti`, `MainButtonJukebox`, `MainButtonStats`, `MainButtonEditor`, `MainButtonOptions`, `MainButtonAbout`, `MainButtonExit` |
| Options | `OptionsButtonGame`, `OptionsButtonGraphics`, `OptionsButtonSound`, `OptionsButtonInput`, `OptionsButtonLyrics`, `OptionsButtonThemes`, `OptionsButtonRecord`, `OptionsButtonAdvanced`, `OptionsButtonNetwork`, `OptionsButtonWebcam`, `OptionsButtonJukebox`, `OptionsButtonExit` |
| Fenêtre de question | `CheckPopupButton1` (Oui), `CheckPopupButton2` (Non) |

Ces boutons sont imposés par le jeu : on ne peut ni en ajouter ni en supprimer, seulement
les déplacer, les modifier ou les cacher (`Visible = 0`).

Particularités :

- **Options** : si un bouton n'a **aucun texte** (`Texts = 0`), le jeu ajoute lui-même son
  libellé (« Jeu », « Graphisme »…), à 14 / 20 du coin, taille 30, en blanc.
- **Fenêtre de question** : le jeu remplace toujours le premier texte des boutons par
  « Oui » / « Non » dans la langue du jeu.

### 3.4 Remplacer un bouton par une image (icône)

Exemple : une icône pour le bouton « Jeu » des options.

**1. L'image**, dans le dossier du skin : `themes\NouvelAn\[options]jeu.png` (PNG avec
transparence, aux proportions du bouton).

**2. Le nom de texture**, dans le skin (`NouvelAn\2026.ini`) :

```ini
[Textures]
NA_OptionsJeu = [options]jeu.png
```

**3. Le bouton**, dans le thème (`NouvelAn.ini`), uniquement les clés qui changent :

```ini
[OptionsButtonGame]
Tex = NA_OptionsJeu
Type = Transparent
Color = White
DColor = White
DInt = 0.6
Fade = 0
SelectH = 50

[OptionsButtonGameText1]
X = -2000
```

Pourquoi ces lignes :

- `Type = Transparent` + `Color = White` : l'image garde ses couleurs et sa transparence ;
- `DInt = 0.6` : les boutons non sélectionnés sont assombris, on voit lequel est choisi ;
- `Fade = 0` et `SelectH = 50` (= `H`) : le bouton ne s'agrandit plus avec un dégradé, ce
  qui déformerait l'image ;
- `X = -2000` : envoie le libellé hors de l'écran, donc il n'est plus visible. On ne peut pas
  simplement vider le texte : `Text =` sans valeur reprend celui de Modern (voir 0).
  **Ne mets pas non plus `Texts = 0`** dans les Options : le jeu rajouterait son propre
  libellé (voir 3.3). Pour garder le libellé sous l'icône, change seulement son `Y`.

Répète l'opération pour chaque bouton (`OptionsButtonGraphics`, `OptionsButtonSound`…).

### 3.5 Ajouter une image ou un texte fixe

Les boutons sont imposés, mais tu peux **ajouter** autant d'images et de textes que tu veux
sur un écran, en continuant la numérotation :

```ini
; Modern va jusqu'à [MainStatic6] et [MainText4] : on ajoute les suivants
[MainStatic7]
Tex = NA_Logo
X = 600
Y = 20
W = 180
H = 90
Color = White
Type = Transparent

[MainText5]
X = 400
Y = 560
Size = 20
Align = 1
Color = NA_Clair
Text = Bonne année 2027 !
```

N'oublie pas de déclarer `NA_Logo` dans la section `[Textures]` du skin.

---

## 4. Problèmes fréquents

| Symptôme | Cause probable |
|---|---|
| Le thème n'apparaît pas dans les options | `US_Version` différent de `USD 110`, ou aucun skin avec `Theme =` égal au `Name` du thème. |
| Une image n'apparaît pas | Nom de texture absent du skin, faute de majuscules dans le nom, ou fichier introuvable (vérifie le chemin `../Modern/…`). |
| Le texte s'affiche en majuscules, comme `SING_MON_TEXTE` | La clé n'existe pas dans les fichiers de langue : écris directement le texte voulu. |
| Ma couleur est noire ou ignorée | Le nom n'existe pas dans `[Colors]` (attention aux majuscules), ou tu as essayé de redéfinir `ColorDark` / `ColorLight`. |
| Toutes les couleurs de Modern ont disparu | Ton thème a une section `[Colors]` : recopie-y toutes les couleurs de Modern (voir 1.3). |
| Une section ajoutée n'a pas d'effet | Trou dans la numérotation (`Static5` sans `Static4`), ou `Enabled = 0`. |
| Une valeur vide (`Text =`) n'a pas d'effet | Une clé vide est ignorée : la valeur de Modern ou d'`Inherits` est reprise. Donne une vraie valeur. |
| Les accents s'affichent mal | Enregistre le fichier en **UTF-8**. |
