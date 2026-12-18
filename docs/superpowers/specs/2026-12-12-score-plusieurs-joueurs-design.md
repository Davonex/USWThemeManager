# Écran Score à plusieurs joueurs — conception

## Pourquoi

L'écran Score de l'aperçu ne montre qu'un joueur. Un thème a pourtant 5 dispositions de cet
écran (1, 2, 3, 4 et 6 joueurs), qu'on ne peut voir aujourd'hui qu'en lançant une partie à
plusieurs. But : les voir et les régler dans l'outil.

## Ce qui est demandé (validé)

- Liste **Joueurs** sous « Note affichée », visible sur l'écran Score seulement : 1, 2, 3, 4
  ou 6 (choix d'USDX, `IPlayers`), 1 par défaut. Choix d'aperçu, jamais écrit dans le thème ;
  le changer garde les modifications en attente.
- Paramètre `players` de l'aperçu (GET et POST), comme `rating` ; valeur invalide ou absente
  = 1.
- Un seul écran : le mode deux écrans d'USDX (`Screens = 2`) n'est pas reproduit.
- Notes d'exemple : joueur 1 = note choisie, joueur k = note choisie − (k − 1), en repartant
  de 7 après 0 (ex. note 5 → 5, 4, 3, 2, 1, 0). Score, barres, texte et image de la note
  suivent la note de chaque joueur.
- Noms : « Joueur 1 » à « Joueur 6 ».

## Règles du jeu reproduites (UThemes.pas `ThemeScoreLoad`, UScreenScore.pas)

| Joueurs | Préfixe (`Score<préfixe>…`) | Numéros (places) |
| ------- | --------------------------- | ---------------- |
| 1       | aucun                       | 1                |
| 2       | aucun                       | 2, 3             |
| 3       | aucun                       | 4, 5, 6          |
| 4       | `FourP`                     | 1 à 4            |
| 6       | `SixP`                      | 1 à 6            |

- Sections par place `n` : `Score<p>Player<n>Static*`, `…Player<n>Text*`, `…Player<n>Avatar`,
  `Score<p>TextName<n>`, `TextScore`, `TextNotes`, `TextNotesScore`, `TextLineBonus`,
  `TextLineBonusScore`, `TextGoldenNotes`, `TextGoldenNotesScore`, `TextTotal`,
  `TextTotalScore`, `StaticBoxLightest/Light/Dark`, `StaticBackLevel`, `StaticLevelRound`,
  `StaticRatingPicture`. Les sections communes (`ScoreStatic*`, `ScoreText*`, artiste,
  titre) n'ont jamais de préfixe.
- Avatars : même numérotation que le reste (le calcul `ArrayStartModifier` d'USDX y
  revient pour un seul écran). Image : `NoAvatar_P<joueur>`.
- Couleurs des barres : celles du **joueur** (P`k`Dark / Light / Lightest), pas de sa place.
  Les images fixes gardent la couleur écrite dans leur section.
- Ordre de dessin : barres de tous les joueurs, images des notes, puis DrawFG : statiques
  communes, pour chaque place (statiques du joueur, cases), avatars, textes communs, artiste /
  titre, pour chaque place (textes du joueur, nom, note, scores).
- Section absente (ex. Modern à 6 joueurs : ni barres, ni cases, ni image ni texte de note) :
  rien n'est dessiné, comme dans le jeu.

## Approches

1. **Retenue** : une table des dispositions dans `scoreScreen.js` (préfixe + places) et la
   construction actuelle du joueur 1 généralisée à une place et un joueur. Tout reste dans le
   parser pur, testable.
2. Écarté : une scène par disposition écrite à la main (5 copies du même code).
3. Écarté : calculer les dispositions dans le navigateur (contraire au principe « le serveur
   résout, le navigateur dessine »).

## Hors périmètre

Mode deux écrans, boutons d'envoi du score (`ScoreButtonSend*`), navigation medley.

## Laissé au constructeur

Noms des fonctions, découpage interne de `scoreScreen.js`, place exacte de la liste dans le
HTML (même style que « Note affichée »).
