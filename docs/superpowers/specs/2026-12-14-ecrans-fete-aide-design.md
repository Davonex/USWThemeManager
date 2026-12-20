# Écrans Noms des joueurs, mode Fête et Tournoi, popup Aide — conception

Date : 2026-12-14. Demande de Davo : ajouter à l'outil l'écran **Noms des joueurs**, un onglet
**Fête** (Options de la fête, Joueurs / équipes, Manches, et les 4 écrans du Tournoi) et le
popup **Aide** (F1 / Tab, volumes).

## Pourquoi

Finir de couvrir le mode Fête d'un thème : voir et modifier ces écrans dans l'outil, au lieu
de les régler au jugé puis de vérifier dans le jeu (« Tester dans le jeu »).

## Objectifs

- 8 écrans de plus, dessinés **comme à leur ouverture dans le jeu** (état du code d'USDX),
  à partir des sections du thème (et de son BaseTheme), avec les mêmes règles que les écrans
  existants : ordre de dessin de `TMenu.DrawFG`, héritage `Inherits`, teinte, langue du jeu.
- Tout ce qui vient du thème est **modifiable** comme ailleurs : fond, images fixes, textes,
  boutons, listes de choix (panneau à droite, glisser, flèches, import d'image).
- L'outil « Vérifier les images » et « Tester dans le jeu » n'ont rien à changer (ils
  connaissent déjà ces préfixes de sections : `name`, `party`, `partyTournament`,
  `popupHelp` dans `textureUsage.js`).

## Hors objectifs

- Animations (défilement des avatars, clignotement du curseur de saisie), saisie de texte.
- Vrais avatars des joueurs, vrais modes des plugins, vraie partie en cours : remplacés par
  des exemples fixes (ci-dessous).
- Fenêtre « Joker » du mode Fête, écrans Fête Nouvelle manche / Score / Vainqueur (non
  demandés).
- Plusieurs états d'aperçu au choix (sauf la liste **Joueurs** réutilisée pour Noms des
  joueurs, voir plus bas).

## Approches considérées

1. **Un module de scène par écran** dans `src/parsers/screens/` (comme `optionsScreen.js`),
   bâti sur `menuElements.js` / `drawList.js` (lecture et dessin des Static, Text, Button,
   SelectSlide déjà faits). **Choisi** : c'est la règle du projet, chaque écran reste court
   et testable seul.
2. Un écran « générique » qui dessinerait toutes les sections d'un préfixe sans le code du
   jeu : rejeté, le résultat serait faux (éléments cachés par le code, textes imposés,
   listes remplies par le jeu).
3. Popup Aide réduit aux barres de volume : rejeté par Davo, qui a choisi la
   **reproduction fidèle** (cadre, titre, texte d'aide, tableau des touches, barres).

## Disposition dans l'interface

- Colonne de gauche : 3ᵉ onglet de groupe **Fête**, à côté d'Écrans et Popups, avec
  Options de la fête, Joueurs / équipes, Manches, puis un sous-groupe Tournoi : Joueurs,
  Options, Manches, Vainqueur (même présentation que les sous-onglets du menu de la chanson).
- **Noms des joueurs** : dans Écrans, après Menu principal (ordre du jeu).
- **Aide** : dans Popups, par-dessus le menu principal (case « Afficher l'écran dessous »,
  comme Quitter et Erreur).

Identifiants d'écran (`ScreenId`) : `name`, `partyOptions`, `partyPlayer`, `partyRounds`,
`tournamentPlayer`, `tournamentOptions`, `tournamentRounds`, `tournamentWin`, `help`.

Préfixes des fichiers importés : fonds `bg-name`, `bg-party` (les 3 écrans Fête),
`bg-tournament` (les 4 du Tournoi) ; images d'éléments `[name]`, `[party]`, `[tournament]`,
`[popup-help]`. Préfixes de section retirés du nom proposé : `Name`, `PartyOptions`,
`PartyPlayer`, `PartyRounds`, `PartyTournamentPlayer`, `PartyTournamentOptions`,
`PartyTournamentRounds`, `PartyTournamentWin`, `HelpPopup`.

## État dessiné, écran par écran

Sources : `UScreenName.pas`, `UScreenParty*.pas`, `UScreenPartyTournament*.pas`,
`UScreenPopup.pas` (TScreenPopupHelp), `UThemes.pas`, `UIni.pas`, `UHelp.pas`. Chaque
écran : `ThemeLoadBasic` (fond, `…Static<n>`, `…Text<n>`), puis ses éléments propres.
Couleurs des joueurs et équipes : `GetPlayerColor` / `GetPlayerLightColor` (table de 16
couleurs d'UThemes), réglages par défaut d'UIni.

### Noms des joueurs (`Name…`)

- Boutons `NamePlayerButtonName` (nom du joueur 1, « Player1 », sans curseur clignotant),
  `NamePlayerButtonAvatar` ; listes `NameSelectPlayerCount` (sélectionnée), `…PlayerColor`,
  `…PlayerLevel` (une seule valeur, flèches) ; emplacements `NamePlayerSelectStatic<n>`,
  `…Text` (nom), `…Avatar` (image « sans avatar » du skin, teintée de la couleur du joueur)
  visibles pour les n premiers joueurs ; `NamePlayerSelectCurrent` sur le joueur 1.
- Nombre de joueurs : liste **Joueurs** existante (1, 2, 3, 4, 6 ; 1 par défaut, comme
  `Ini.Players`), affichée aussi pour cet écran.
- Carrousel d'avatars (`NamePlayerAvatar`, `NamePlayerScrollAvatar` Count / Distance) :
  géométrie de `SetAvatarScroll`, avec l'image « sans avatar » à chaque place (choix de
  l'outil : les vrais avatars sont des fichiers du joueur, pas du thème).

### Options de la fête (`PartyOptions…`)

Listes Mode (sélectionnée, « Classique »), Niveau (« Facile » : le jeu remet toujours la
1ʳᵉ valeur), Playlist (« Toutes les chansons »), Playlist 2 (« --- »).

### Joueurs / équipes (`PartyPlayer…`)

2 équipes d'un joueur : liste Équipes (« 2 », sélectionnée), boutons `Team1Name`,
`Player1Name`, liste `SelectPlayers1` (« 1 »), `Team2Name`, `Player5Name`, `SelectPlayers2`.
Reste caché. Noms « Team1 », « Team2 », « Player1 », « Player5 » (UIni), couleurs des
équipes 1 et 2.

### Manches (`PartyRounds…`)

Liste Nombre de manches (« 7 », sélectionnée) et 7 listes `PartyRoundsSelectRound1…7`,
libellées « Manche %d » (`PARTY_SELECTMODE`), chacune montrant le premier mode de la liste du
jeu, le mode hasard (`MODE_RANDOM_NAME`).

### Tournoi — Joueurs, Options, Manches, Vainqueur

- **Joueurs** : liste Nombre de joueurs (« 2 », sélectionnée), boutons `Player1Name` et
  `Player2Name` (« Joueur 1 », « Joueur 2 » : le jeu traduit les noms par défaut).
- **Options** : seule la liste `SelectRoundsFinal` (« 1 ») est visible pour 2 joueurs.
- **Manches** : exemple à **8 joueurs** (plus parlant que les 2 de l'ouverture) ; boutons
  visibles, duel suivant (marqueurs P1 / P2, bouton sélectionné) et traits du tableau
  (`DrawGrid`) reproduits d'après `OnShow` / `DrawGrid` pour 8 joueurs, noms « Joueur 1 »
  à « Joueur 8 ». Le tracé exact est à relire dans le code au moment de l'implémentation.
- **Vainqueur** : deux noms d'exemple, scores « 1 » et « 0 », fonds `StaticBGPlayer1/2`
  aux couleurs des joueurs 1 et 2.

### Aide (`HelpPopup…`)

- Le jeu ne dessine pas `ThemeLoadBasic` de ce popup (pas de fond ni de Static du thème) et
  ne montre jamais `HelpPopupButton1` : l'outil fait de même.
- Cadre, titre, texte et tableau dessinés comme `TScreenPopupHelp.Draw` (positions fixes,
  tailles 36 / 24 / 20, traits, fond gris 0,2 à 80 %), avec l'aide du **menu principal**
  (`[ID_001]`) : langue du jeu choisie, sinon anglais (comme `UHelp`) ; noms de touches
  par `[Keymap]`. Partie visible seulement (pas de défilement).
- 4 barres de volume `HelpPopupSelectVolAudio / Vocals / Sfx / Preview` (100, 100, 100, 30)
  : seuls éléments modifiables ; une barre de largeur 0 n'est pas dessinée.

## Avertissements

Section absente : rien n'est dessiné (comme le jeu) ; mêmes avertissements qu'ailleurs pour
une image ou une couleur introuvable.

## Livraison

4 étapes, chacune avec ses tests, lint et tests verts, vérifiée dans l'aperçu :

1. Noms des joueurs.
2. Onglet Fête : Options, Joueurs / équipes, Manches.
3. Tournoi : Joueurs, Options, Manches, Vainqueur.
4. Popup Aide.

PLAN.md (§ 8 septies, tableau des écrans) mis à jour à chaque étape.

## Laissé au constructeur

- Texte exact des onglets (en / fr), découpage interne des modules (ex. table commune des
  couleurs de joueurs si elle n'existe pas déjà), fixtures de test (extraits de Modern).
- Détail du tracé du tableau du Tournoi à 8 joueurs et de la mise en page du texte d'aide,
  relus dans le code d'USDX.
- Modern.ini contient deux fois les 4 sections `[HelpPopupSelectVol…]` (la seconde avec
  `STDColor` en plus). La lecture les fusionne déjà comme le jeu (`iniFile.js` : clés
  ajoutées à la première section, la première clé gagne) ; vérifier qu'une modification
  écrit bien dans la copie qui compte (relevé à la relecture de la conception).
