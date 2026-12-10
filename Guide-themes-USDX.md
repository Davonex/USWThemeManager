# Créer et modifier un thème UltraStar Deluxe à la main

Ce guide explique comment personnaliser un thème d'UltraStar Deluxe (USDX) en éditant
directement les fichiers `.ini` avec un éditeur de texte (Notepad, Notepad++, VS Code…).

Il couvre :

1. [Ajouter / modifier les couleurs](#1-ajouter--modifier-les-couleurs)
2. [Ajouter / modifier les fonds (backgrounds)](#2-ajouter--modifier-les-fonds-backgrounds)
3. [Ajouter / modifier les boutons](#3-ajouter--modifier-les-boutons)
4. [Positionner les éléments](#4-positionner-les-éléments)
5. [Les textures : du thème au fichier image](#5-les-textures--du-thème-au-fichier-image)
6. [Les polices](#6-les-polices)
7. [Faire tout ça avec USWThemeManager](#7-faire-tout-ça-avec-uswthememanager)
8. [Problèmes fréquents](#8-problèmes-fréquents)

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

| Fichier                        | Rôle                                                                                         | Exemple                        |
| ------------------------------ | -------------------------------------------------------------------------------------------- | ------------------------------ |
| **Thème** (`NouvelAn.ini`)     | **Où** et **comment** les éléments sont dessinés : position, taille, couleur, police, texte. | `X = 95`, `Color = ColorLight` |
| **Skin** (`NouvelAn\2026.ini`) | **Quelle image** correspond à chaque nom de texture.                                         | `MainBG = [bg-main]2026.jpg`   |

Le thème ne parle jamais de fichiers image directement : il utilise des **noms de textures**
(`Tex = MainBG`), que le skin traduit en fichiers (voir [5](#5-les-textures--du-thème-au-fichier-image)).

### Règles de base

- **Fais une copie de sauvegarde** des fichiers avant de les modifier.
- Ne modifie pas `Modern.ini` ni `Deluxe.ini` : crée ton propre thème basé sur eux (voir
  ci-dessous). Une mise à jour du jeu peut écraser les thèmes fournis.
- Les lignes qui commencent par `;` sont des commentaires. **Un commentaire doit être sur sa
  propre ligne** : le jeu ne coupe pas la fin d'une ligne. `X = 95 ; position` donnerait la
  valeur « 95 ; position », qui n'est pas un nombre.
- Les coordonnées sont toujours données pour un écran de **800 × 600**, quelle que soit la
  résolution réelle du jeu. `X = 0, Y = 0` est le coin en haut à gauche (voir
  [4](#4-positionner-les-éléments)).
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

| Clé           | Rôle                                                                          |
| ------------- | ----------------------------------------------------------------------------- |
| `Name`        | Nom du thème affiché dans les options du jeu.                                 |
| `US_Version`  | Doit valoir `USD 110`, sinon le jeu ignore le thème.                          |
| `BaseTheme`   | Thème de base : toute **section** que tu n'écris pas est reprise de ce thème. |
| `DefaultSkin` | Skin choisi par défaut (le `Name` de la section `[Skin]`, voir plus bas).     |

Grâce à `BaseTheme = Modern`, ton fichier peut être **presque vide** : tu n'écris que les
sections qui changent.

**Attention : une section se remplace en entier, elle ne se complète pas.** Dès que ton
thème contient `[OptionsButtonGame]`, le jeu ne lit plus du tout `[OptionsButtonGame]` de
Modern. Si tu n'y écris que `Tex = …`, le bouton perd sa position et sa taille de Modern
(`X`, `Y`, `W`, `H` valent 0). Pour modifier une section de Modern :

1. **copie la section entière** depuis `Modern.ini` dans ton thème ;
2. change seulement les lignes voulues.

Il en va de même pour `[Colors]` (voir 1.3).

**Une clé laissée vide compte comme absente.** Avec `Text =` (sans valeur), le jeu cherche la
clé dans la section indiquée par `Inherits` (voir plus bas), puis prend la valeur par défaut
(pour `Text` : aucun texte). Il ne va **pas** la chercher dans Modern.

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

| Clé     | Rôle                                                                                                                                                                                |
| ------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Theme` | **Doit être exactement le `Name` du thème.** Un skin rattaché à un autre nom n'apparaît pas avec ton thème, et un thème sans aucun skin rattaché est ignoré par le jeu.             |
| `Name`  | Nom du skin, affiché dans les options ; c'est lui que `DefaultSkin` désigne. Deux skins du même thème ne doivent pas avoir le même `Name`.                                          |
| `Color` | Couleur proposée par défaut avec ce skin : `Blue`, `Green`, `Pink`, `Red`, `Violet`, `Orange`, `Yellow`, `Brown` ou `Black`. Tout autre mot (par exemple `Champagne`) donne `Blue`. |

> Pour un skin basé sur Modern, le plus simple est de **copier `Modern\Blue.ini`**, de
> remplacer `Theme`, `Name` et `Color` dans `[Skin]`, puis d'ajouter `../Modern/` devant les
> images que tu ne changes pas.

### Les éléments d'un écran

Chaque écran est décrit par des sections dont le nom commence par celui de l'écran :

| Préfixe                                      | Écran                                                                           |
| -------------------------------------------- | ------------------------------------------------------------------------------- |
| `Loading`                                    | Chargement                                                                      |
| `Main`                                       | Menu principal                                                                  |
| `Options`                                    | Menu des options                                                                |
| `SongRoulette`, `SongChessboard`, `SongList` | Choix des chansons (selon l'affichage choisi dans les options)                  |
| `Sing`                                       | Écran de chant                                                                  |
| `Score`                                      | Écran de score                                                                  |
| `CheckPopup`                                 | Fenêtre de question Oui / Non (dont « Quitter le jeu ? »)                       |
| `SongJumpto`                                 | Fenêtre Recherche (touche J)                                                    |
| `Default`                                    | Pas un écran : **modèles** réutilisés par les autres sections (voir `Inherits`) |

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

L'héritage marche dans les deux sens :

- **avantage** : changer `[DefaultBar1]` change toutes les sections qui en héritent, sur tous
  les écrans ;
- **piège** : changer une section change aussi celles qui en héritent sans le savoir. Dans
  Modern, `[OptionsButtonGraphics]`, `[OptionsButtonSound]`… héritent de
  `[OptionsButtonGame]` : changer l'image ou le `Y` du bouton « Jeu » change aussi les autres
  (voir 4.3).

Une section qui définit elle-même une clé n'est pas touchée par le modèle pour cette clé :
`[MainStatic5]` qui fixe `X = 542` ne bouge pas si on change le `X` du modèle.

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

| Couleurs                                    | Origine                                                                                      | Modifiables dans le thème ?                                        |
| ------------------------------------------- | -------------------------------------------------------------------------------------------- | ------------------------------------------------------------------ |
| `White`, `Black`, `GrayLight`, `LightBlue`… | Section `[Colors]` du thème                                                                  | **Oui**                                                            |
| `ColorDark`, `ColorLight`, `ColorLightest`  | Calculées par le jeu à partir de la **couleur choisie dans les options** (Bleu, Vert, Rose…) | **Non** : une ligne `ColorDark = …` dans `[Colors]` est sans effet |
| `P1Dark`, `P1Light`, `P1Lightest` … `P6…`   | Couleur de chaque joueur (options du jeu)                                                    | Non                                                                |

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

**Point important :** comme toute section, `[Colors]` **n'est pas fusionnée** avec celle du
thème de base. Dès que ton thème a sa propre section `[Colors]`, le jeu **n'utilise plus du
tout celle de Modern**. Il faut donc **recopier dans ta section toutes les couleurs de
Modern** utilisées par ton thème (`White`, `WhiteGray`, `LightBlue`…), puis ajouter les
tiennes. Le plus simple : copier toute la section `[Colors]` de `Modern.ini` et ajouter tes
lignes à la fin.

Conseil : préfixe tes couleurs (`NA_…`) pour les repérer facilement.

### 1.4 Remplacer la couleur du jeu par les tiennes

Pour qu'un thème garde **ses** couleurs quelle que soit l'option choisie dans le jeu,
remplace `ColorDark`, `ColorLight` et `ColorLightest` par tes couleurs dans les sections
concernées :

| Dans Modern             | Dans ton thème         |
| ----------------------- | ---------------------- |
| `Color = ColorDark`     | `Color = NA_Fonce`     |
| `Color = ColorLight`    | `Color = NA_Principal` |
| `Color = ColorLightest` | `Color = NA_Clair`     |

Il faut le faire dans chaque section qui les utilise (recherche « ColorLight » dans
`Modern.ini` pour les trouver), en recopiant la section **entière** dans ton thème avec
seulement la ligne `Color` (ou `DColor`) changée. Pense aux modèles `[Default…]` : changer la
couleur d'un modèle suffit pour toutes les sections qui en héritent.

### 1.5 Comment la couleur s'applique à une image : `Type`

Pour une image (statique, bouton), la clé `Type` décide de l'effet de `Color` :

| `Type`        | Effet de la couleur                                                                                                                               | Usage                                            |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------ |
| `Plain`       | Aucun : l'image est affichée telle quelle, sans transparence.                                                                                     | Photos de fond                                   |
| `Transparent` | L'image est **multipliée** par la couleur et garde sa transparence. Avec `White`, l'image est inchangée.                                          | Icônes, images PNG                               |
| `Colorized`   | La **teinte** de l'image est remplacée par celle de la couleur, en gardant ses ombres et lumières. Les parties grises ou blanches restent grises. | Boutons et barres dessinés en niveaux de couleur |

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

| Écran              | Section du thème             | Nom de texture (Modern) |
| ------------------ | ---------------------------- | ----------------------- |
| Chargement         | `[LoadingBackground]`        | `LoadingBG`             |
| Menu principal     | `[MainBackground]`           | `MainBG`                |
| Options            | `[OptionsBackground]`        | `OptionsBG`             |
| Choix des chansons | `[SongRouletteBackground]` … | `SongBG`                |
| Score              | `[ScoreBackground]`          | `ScoreScreenBG`         |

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

| Nom de texture                    | Fenêtres qui l'utilisent (Modern)                                                                |
| --------------------------------- | ------------------------------------------------------------------------------------------------ |
| `interface_dialog_background`     | Question Oui / Non (« Quitter le jeu ? »), Erreur, Nouvel utilisateur, Téléchargement des scores |
| `interface_dialog_backgroundtop2` | Recherche (touche J)                                                                             |
| `interface_dialog_backgroundtop`  | Menu des chansons (touche M)                                                                     |
| `interface_dialog_background2`    | Envoi du score                                                                                   |

Si tu veux une image **seulement pour une fenêtre**, invente un nouveau nom de texture
(voir 5.3).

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

| Clé                               | Rôle                                                                                                                                             |
| --------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| `X`, `Y`                          | Position du coin en haut à gauche du bouton (voir 4).                                                                                            |
| `W`, `H`                          | Taille du bouton (non sélectionné).                                                                                                              |
| `Tex`                             | Nom de texture de l'image du bouton, défini dans le skin (voir 5).                                                                               |
| `Type`                            | Effet de la couleur sur l'image (voir 1.5).                                                                                                      |
| `Color` / `DColor`                | Couleur quand le bouton est **sélectionné** / **non sélectionné**.                                                                               |
| `Int` / `DInt`                    | Intensité (0 à 1) quand il est sélectionné / non sélectionné. `DInt = 0.6` assombrit les boutons non sélectionnés.                               |
| `SelectW`, `SelectH`              | Taille quand le bouton est sélectionné (par défaut : `W`, `H`).                                                                                  |
| `Fade`                            | `1` : effet de sélection ; avec `FadeTex`, un dégradé apparaît à côté du bouton, sans `FadeTex` le bouton grandit jusqu'à `SelectW` × `SelectH`. |
| `FadeTex`, `FadeTexPos`           | Image du dégradé et sa position : `0` au-dessus, `1` à gauche, `2` en dessous, `3` à droite.                                                     |
| `FadeText`                        | `1` : le texte se déplace avec l'agrandissement.                                                                                                 |
| `Reflection`, `ReflectionSpacing` | Reflet sous le bouton, et son écart.                                                                                                             |
| `Visible`                         | `0` pour cacher le bouton.                                                                                                                       |
| `Texts`                           | Nombre de textes du bouton : sections `[…Text1]`, `[…Text2]`…                                                                                    |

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

| Clé      | Rôle                                                                                                                                                      |
| -------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `X`, `Y` | Position **par rapport au coin du bouton** (voir 4.2).                                                                                                    |
| `Text`   | Texte affiché. Une clé en majuscules (`SING_OPTIONS_GAME`) est traduite avec les fichiers `languages\*.ini` du jeu ; sinon le texte est affiché tel quel. |
| `Font`   | Police : numéro dans l'ordre du fichier `fonts.ini` (voir 6).                                                                                             |
| `Style`  | `0` normal, `1` gras, `2` contour, `3` gras haute résolution.                                                                                             |
| `Size`   | Taille du texte.                                                                                                                                          |
| `Align`  | `0` à gauche, `1` centré, `2` à droite (par rapport à `X`).                                                                                               |
| `W`, `H` | Facultatifs : au-delà de la largeur `W`, le texte passe à la ligne ; s'il dépasse la hauteur `H`, sa taille diminue.                                      |

Ces clés sont les mêmes pour tous les textes (`[MainText1]`, etc.), avec `X`, `Y` donnés
par rapport à l'écran.

### 3.3 Les boutons de chaque écran

| Écran               | Boutons                                                                                                                                                                                                                                                                            |
| ------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Menu principal      | `MainButtonSolo`, `MainButtonMulti`, `MainButtonJukebox`, `MainButtonStats`, `MainButtonEditor`, `MainButtonOptions`, `MainButtonAbout`, `MainButtonExit`                                                                                                                          |
| Options             | `OptionsButtonGame`, `OptionsButtonGraphics`, `OptionsButtonSound`, `OptionsButtonInput`, `OptionsButtonLyrics`, `OptionsButtonThemes`, `OptionsButtonRecord`, `OptionsButtonAdvanced`, `OptionsButtonNetwork`, `OptionsButtonWebcam`, `OptionsButtonJukebox`, `OptionsButtonExit` |
| Fenêtre de question | `CheckPopupButton1` (Oui), `CheckPopupButton2` (Non)                                                                                                                                                                                                                               |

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

**2. Un nom de texture propre à ce bouton**, dans le skin (`NouvelAn\2026.ini`) :

```ini
[Textures]
OptionsButtonGameImg = [options]jeu.png
```

Ne change pas la ligne `Button = …` du skin : cette image sert à **tous** les boutons de
menu (voir 5.3).

**3. Le bouton**, dans le thème (`NouvelAn.ini`). Copie la section entière de Modern
(voir 0), puis change ces lignes :

```ini
[OptionsButtonGame]
X = 95
Y = 165
W = 100
H = 100
Tex = OptionsButtonGameImg
Type = Transparent
Color = White
DColor = Gray
Texts = 1
Fade = 0
SelectW = 110
SelectH = 110

[OptionsButtonGameText1]
Inherits = DefaultButtonFadeText
Text =
```

Pourquoi ces lignes :

- `Type = Transparent` + `Color = White` : l'image garde ses couleurs et sa transparence ;
- `DColor = Gray` : les boutons non sélectionnés sont assombris, on voit lequel est choisi
  (`DInt = 0.6` fait le même effet en gardant `DColor = White`) ;
- `W` = `H` (et `SelectW` = `SelectH`) : garde les proportions de l'image, sinon elle est
  déformée ;
- `Fade = 0` : pas de dégradé de sélection, le bouton passe simplement de 100 à 110 ;
- `Text =` vide : aucun libellé. Cela marche parce que la section dont elle hérite
  (`DefaultButtonFadeText`) n'a pas de `Text`. **Ne mets pas `Texts = 0`** dans les Options :
  le jeu rajouterait son propre libellé (voir 3.3). Pour garder le libellé sous l'icône,
  garde le `Text` et change seulement son `Y` (par exemple `Y = 105`).

**4. Les autres boutons.** Dans Modern, `[OptionsButtonGraphics]`, `[OptionsButtonSound]`…
héritent de `[OptionsButtonGame]` : sans précaution, ils prendraient aussi la nouvelle image,
la nouvelle taille et la nouvelle couleur. Pour chacun d'eux, copie sa section et écris-y
les valeurs qu'il avait avant (`Tex = Button`, `W = 150`, `H = 50`, `Color = ColorLight`…),
ou donne-lui sa propre image de la même façon (`OptionsButtonGraphicsImg`…).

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

## 4. Positionner les éléments

### 4.1 Le repère de l'écran

Toutes les positions sont en pixels d'un écran **800 × 600**, quelle que soit la résolution
du jeu (tout est mis à l'échelle) :

```text
(0,0) ─────────────── X ──────────────► (800,0)
  │
  Y        un élément en X = 95, Y = 165
  │        a son coin en haut à gauche ici
  ▼
(0,600)                                 (800,600)
```

| Élément               | `X`, `Y` désignent                                                                                           | Taille                                                     |
| --------------------- | ------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------- |
| Image fixe (`Static`) | le coin en haut à gauche                                                                                     | `W` × `H`                                                  |
| Bouton                | le coin en haut à gauche                                                                                     | `W` × `H` (`SelectW` × `SelectH` quand il est sélectionné) |
| Texte                 | le point d'ancrage, selon `Align` : bord gauche (0), centre (1) ou bord droit (2) ; `Y` est le haut du texte | hauteur `Size`                                             |
| Texte d'un bouton     | pareil, mais **par rapport au coin du bouton**                                                               |                                                            |

Les valeurs négatives ou supérieures à 800 / 600 sont permises : l'élément sort de l'écran
(c'est une façon de le cacher).

### 4.2 Déplacer un bouton avec son texte

Les textes d'un bouton se placent par rapport au coin du bouton : il suffit de changer `X` et
`Y` du bouton, ses textes suivent.

```ini
[OptionsButtonGame]
X = 95
Y = 300
```

Pour déplacer seulement le libellé (par exemple le mettre sous une icône de 100 × 100) :

```ini
[OptionsButtonGameText1]
Inherits = DefaultButtonFadeText
Text = SING_OPTIONS_GAME
X = 50
Y = 105
```

Avec `Fade = 1` et `FadeText = 1`, le texte se déplace aussi pendant l'agrandissement du
bouton sélectionné.

### 4.3 Attention à l'héritage

Dans Modern, les boutons des Options héritent tous de `[OptionsButtonGame]`, et seuls certains
redéfinissent `X` ou `Y` :

```ini
[OptionsButtonGraphics]
Inherits = OptionsButtonGame
X = 250
```

`[OptionsButtonGraphics]` ne définit pas `Y` : il prend celui de `[OptionsButtonGame]`. Si tu
changes `Y = 300` dans `[OptionsButtonGame]`, **toute la première ligne descend**. Pour ne
déplacer que le bouton « Jeu », ajoute `Y = 165` (l'ancienne valeur) dans les sections qui
en héritent.

Le jeu choisit le bouton suivant (flèches du clavier) selon la **position à l'écran**, pas
l'ordre du fichier : une grille propre garde une navigation logique.

### 4.4 La barre du bas : des modèles communs

La barre en bas des écrans n'est pas un élément unique. Chaque écran a ses propres sections,
qui reprennent presque tout de modèles communs :

| Modèle                  | Rôle                                                  | Exemple d'utilisation                              |
| ----------------------- | ----------------------------------------------------- | -------------------------------------------------- |
| `[DefaultBar1]`         | bandeau gauche (`Y = 545`, `H = 30`, image `Leiste1`) | `[MainStatic2]` (menu principal)                   |
| `[DefaultBar2]`         | bandeau droit (image `Leiste2`)                       | `[MainStatic3]` (menu principal)                   |
| `[DefaultTextWhereAmI]` | nom de l'écran dans le bandeau                        | `[OptionsText3]` (Options)                         |
| `[DefaultLegendStatic]` | icônes des touches (flèches, Entrée, Échap…)          | `[MainStatic4]`, `[MainStatic5]`… (menu principal) |
| `[DefaultLegendText]`   | textes des touches (« Naviguer », « Choisir »…)       | `[MainText2]`, `[MainText3]`… (menu principal)     |

- Pour changer la barre **sur tous les écrans** : modifie le modèle (copie-le d'abord dans ton
  thème s'il n'y est pas).
- Pour la changer **sur un seul écran** : modifie la section de cet écran (`[MainStatic2]`…).

Dans Modern, environ 180 sections héritent de ces modèles.

---

## 5. Les textures : du thème au fichier image

### 5.1 Le chemin complet d'une image

Une image passe toujours par trois étapes :

```text
Thème NouvelAn.ini            Skin NouvelAn\2026.ini                   Fichier
[OptionsButtonGame]           [Textures]
Tex = OptionsButtonGameImg ──► OptionsButtonGameImg = [options]jeu.png ──► themes\NouvelAn\[options]jeu.png
```

1. le **thème** donne un **nom de texture** (`Tex = …`) ;
2. le **skin** associe ce nom à un **fichier** dans `[Textures]` ;
3. le **fichier** est cherché à partir du dossier du skin.

Si l'une des étapes manque (nom absent du skin, faute de majuscule, fichier introuvable),
l'image n'est simplement pas dessinée.

### 5.2 Où mettre les fichiers

| Valeur dans le skin          | Fichier utilisé                                                             |
| ---------------------------- | --------------------------------------------------------------------------- |
| `[options]jeu.png`           | `themes\NouvelAn\[options]jeu.png` (dossier du skin)                        |
| `../Modern/[main]button.png` | `themes\Modern\[main]button.png` (image d'un autre thème, sans la recopier) |

Formats : **PNG** pour tout ce qui a de la transparence (icônes, boutons, cadres), **JPG** pour
les photos de fond. Les préfixes entre crochets (`[bg-main]`, `[options]`, `[button]`…) ne sont
qu'une convention de rangement : le jeu ne les interprète pas.

### 5.3 Textures partagées et textures propres

Un même nom de texture peut servir à plusieurs éléments. Dans Modern, `Button` est l'image de
**tous** les boutons de menu, `Leiste1` celle de tous les bandeaux gauches.

| Tu veux changer…                                 | Fais ceci                                                                       |
| ------------------------------------------------ | ------------------------------------------------------------------------------- |
| l'image de **tous** les éléments qui l'utilisent | change la ligne du skin : `Button = [main]monbouton.png`                        |
| l'image d'**un seul** élément                    | invente un **nouveau nom** dans le skin et donne-le à cet élément dans le thème |

Exemple d'image propre à un élément :

```ini
; skin
[Textures]
OptionsButtonGameImg = [options]jeu.png

; thème
[OptionsButtonGame]
Tex = OptionsButtonGameImg
```

Convention utilisée par USWThemeManager : `<NomDeLaSection>Img` (`OptionsButtonGameImg`,
`MainStatic2Img`…). Le nom est libre, il doit seulement être identique dans les deux fichiers.

### 5.4 Les textures d'une image fixe

Les images fixes (`Static`) ont les mêmes clés d'image que les boutons :

```ini
[MainStatic2]
Inherits = DefaultBar1
Tex = MainStatic2Img
Type = Transparent
Color = White
X = 0
Y = 545
W = 250
H = 30
```

Clés supplémentaires : `Alpha` (opacité de 0 à 1), `TexX1`, `TexY1`, `TexX2`, `TexY2` (pour
n'afficher qu'une partie de l'image, de 0 à 1), `Reflection` (reflet).

---

## 6. Les polices

### 6.1 Le fichier fonts.ini

La clé `Font` d'un texte est un **numéro** : l'ordre des sections `[Font_…]` dans le fichier
`fonts.ini` (0 = la première). Le jeu cherche ce fichier :

1. dans `%APPDATA%\ultrastardx\fonts\` s'il existe ;
2. sinon dans le dossier `fonts` du jeu.

```ini
[Font_NotoSans]
Name=Noto Sans
RegularFile=NotoSans/GoNotoKurrent-Regular.ttf
BoldFile=NotoSans/GoNotoKurrent-Bold.ttf
OutlineFile=NotoSans/GoNotoKurrent-Bold.ttf
OutlineOutline=0.06

[Font_HenryPenny]
Name=HenryPenny
RegularFile=HenryPenny/HenryPenny-Regular.ttf
```

Avec ces lignes, `Font = 1` désigne Henry Penny. `Name` est le nom affiché dans les options
du jeu ; les chemins des fichiers partent du dossier de `fonts.ini`. **Ajoute toujours une
nouvelle police à la fin** : insérer une section au milieu décale les numéros de toutes les
suivantes, dans tous les thèmes.

La clé `Style` d'un texte choisit la variante de la police : `0` normal (`RegularFile`),
`1` gras (`BoldFile`), `2` contour (`OutlineFile`, épaisseur `OutlineOutline`), `3` gras haute
résolution (`BoldHighResFile`). Si la police n'a qu'un fichier, les styles gras et contour
risquent de mal s'afficher.

### 6.2 Changer la police de tout un thème

Il n'existe pas de « police du thème » : chaque texte a sa propre clé `Font` (0 si elle est
absente). Pour tout passer dans une autre police, il faut écrire `Font = N` dans chaque section
de texte. Le plus efficace est de l'écrire dans les **modèles** (`[DefaultButtonText]`,
`[DefaultLegendText]`…), que beaucoup de textes reprennent par `Inherits`.

### 6.3 La police des paroles

Elle ne dépend **pas** du thème. Elle se règle dans le jeu (Options › Paroles › Police) ou
dans `config.ini` (`%APPDATA%\ultrastardx\config.ini`) :

```ini
[Lyrics]
LyricsFont=DejaVu Sans
LyricsStyle=Outline
```

Ici on donne le **nom** de la police (sa valeur `Name` dans `fonts.ini`), pas son numéro.
Le Jukebox a son propre réglage (`LyricsFont` de la section `[Jukebox]`).

---

## 7. Faire tout ça avec USWThemeManager

USWThemeManager affiche l'aperçu des écrans d'un thème et permet de le modifier sans ouvrir
les fichiers. Il applique les règles de ce guide à ta place.

### 7.1 Le mode édition

Bouton **Éditer** en haut à droite. Les changements restent en attente (aperçu mis à jour)
jusqu'à **Enregistrer**, qui fait d'abord une sauvegarde des fichiers. **Quitter** annule
tout. Seuls les thèmes du dossier de travail peuvent être enregistrés ; pour un thème du
jeu, utilise **Enregistrer sous…**.

- Quand l'outil modifie une section qui vient de Modern, il **recopie la section entière**
  dans ton thème avant de la changer (voir 0).
- Les commentaires de tes fichiers sont conservés.
- Si le fichier a été modifié ailleurs entre-temps, l'enregistrement est refusé : clique sur
  ↻ pour recharger.

### 7.2 Sélectionner et déplacer

- **Cliquer** sur un texte, un bouton ou une image fixe de l'aperçu le sélectionne (cadre
  jaune). La liste **Élément** donne la même chose : « (bouton) … », « (image) … » ou le nom
  du texte.
- **Faire glisser** l'élément déjà sélectionné le déplace : `X` et `Y` sont écrits au
  relâchement. Les champs **Position** permettent un réglage au pixel près.

### 7.3 Les groupes du panneau de droite

| Groupe                      | Contenu                                                                                                                           |
| --------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| **Fond**                    | Image de fond de l'écran (et de la fenêtre pour les popups).                                                                      |
| **Bouton** / **Image fixe** | Image, affichage (`Type`), couleurs `Color` / `DColor`, position, taille, taille agrandie, effet de sélection, afficher le texte. |
| **Caractère**               | Police, style, taille et couleur du texte sélectionné.                                                                            |
| **Position**                | `X`, `Y` et alignement du texte sélectionné.                                                                                      |
| **Polices de cet écran**    | Polices utilisées par l'écran affiché.                                                                                            |

Dans les listes de couleurs, les **couleurs propres au thème** (`NA_…`) viennent en premier ;
« Autres couleurs… » affiche les autres.

### 7.4 Ce que l'outil écrit pour un bouton ou une image

- **Image** : un nom de texture propre (`<Section>Img`) dans le thème et son fichier dans
  `[Textures]` du skin (voir 5.3). La liste propose les PNG du dossier du skin, puis ceux des
  autres thèmes.
- **Ces réglages ne concernent que l'élément choisi** : les sections qui en héritaient
  reçoivent leur valeur actuelle (le piège de 4.3 est évité automatiquement).
- **Masquer le texte d'un bouton** écrit `Text =` vide (pas `Texts = 0`, voir 3.3) ; le
  réafficher remet la valeur du thème enregistré ou de Modern.

### 7.5 Le panneau de gauche

- **Polices du jeu** : la liste de `fonts.ini` dans l'ordre (le numéro est la valeur de
  `Font`), et **Importer une police…** pour ajouter un fichier TTF à la fin de `fonts.ini`
  (sauvegarde faite avant).
- **Police de tout le thème** : passe tous les textes (ou seulement ceux d'une police donnée)
  à une autre police, en écrivant `Font` dans le moins de sections possible (les modèles
  partagés en priorité).
- **Couleurs du thème** : modifier les couleurs de `[Colors]`.

---

## 8. Problèmes fréquents

| Symptôme                                                 | Cause probable                                                                                                                          |
| -------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| Le thème n'apparaît pas dans les options                 | `US_Version` différent de `USD 110`, ou aucun skin avec `Theme =` égal au `Name` du thème.                                              |
| Mon skin n'est pas proposé                               | Son `Theme =` ne correspond pas au `Name` du thème (skin copié d'un autre thème), ou un autre skin du même thème a déjà le même `Name`. |
| La couleur par défaut du skin est toujours bleue         | `Color =` du skin n'est pas l'une des 9 couleurs du jeu (voir 0).                                                                       |
| Un élément a disparu ou s'est mis en haut à gauche       | Section recopiée partiellement depuis Modern : il manque `X`, `Y`, `W`, `H` (voir 0, une section se remplace en entier).                |
| En modifiant un bouton, d'autres ont changé aussi        | Ils héritent de lui par `Inherits` (voir 4.3) : redonne-leur leurs propres valeurs.                                                     |
| Une image n'apparaît pas                                 | Nom de texture absent du skin, faute de majuscules dans le nom, ou fichier introuvable (vérifie le chemin `../Modern/…`). Voir 5.1.     |
| Toutes les images d'un type ont changé                   | Tu as modifié une texture partagée (`Button`, `Leiste1`…) : utilise un nom propre à l'élément (voir 5.3).                               |
| Une valeur est ignorée ou devient 0                      | Commentaire en fin de ligne (`X = 95 ; …`) : mets le commentaire sur sa propre ligne.                                                   |
| Le texte s'affiche en majuscules, comme `SING_MON_TEXTE` | La clé n'existe pas dans les fichiers de langue : écris directement le texte voulu.                                                     |
| Ma couleur est noire ou ignorée                          | Le nom n'existe pas dans `[Colors]` (attention aux majuscules), ou tu as essayé de redéfinir `ColorDark` / `ColorLight`.                |
| Toutes les couleurs de Modern ont disparu                | Ton thème a une section `[Colors]` : recopie-y toutes les couleurs de Modern (voir 1.3).                                                |
| Une section ajoutée n'a pas d'effet                      | Trou dans la numérotation (`Static5` sans `Static4`), ou `Enabled = 0`.                                                                 |
| `Text =` vide n'efface pas le texte                      | Une section dont elle hérite (`Inherits`) définit un `Text` : il est repris. Envoie le texte hors de l'écran (`X = -2000`).             |
| Les textes ont changé de police dans tous les thèmes     | Une police a été insérée au milieu de `fonts.ini` : les numéros ont été décalés (voir 6.1).                                             |
| La police des paroles ne change pas                      | Elle se règle dans les options du jeu, pas dans le thème (voir 6.3).                                                                    |
| Les accents s'affichent mal                              | Enregistre le fichier en **UTF-8**.                                                                                                     |
