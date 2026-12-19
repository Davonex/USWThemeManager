# Nom des images importées d'après l'élément — conception courte

## Pourquoi

Une image de bouton importée prend aujourd'hui le nom du fichier choisi
(`[options]Designer-shadow.png`) : dans le dossier du skin, on ne sait plus à quel élément elle
sert. Davo veut un nom tiré de l'élément : `OptionsButtonGameImg = [options]ButtonGameImg.png`.

## Objectifs

- Import d'une image de **bouton, image fixe, liste de choix ou image de la note** : le champ
  « Nom » est pré-rempli avec le **nom de la texture sans le préfixe de section de l'écran** ;
  il reste modifiable ; choisir un fichier ne le change plus.
- Nom déjà pris avec un **contenu différent** : l'ancien fichier est copié dans
  `BACKUP_DIR/<date>/<dossier du skin>/`, puis **remplacé** ; la note sous le bouton le dit.
  Même contenu : réutilisé, comme aujourd'hui.
- La fenêtre d'import prévient du remplacement ; l'aperçu recharge l'image même si son nom n'a
  pas changé.

## Non-objectifs

- Fonds d'écran : nom du fichier choisi et refus d'un nom déjà pris, inchangés.
- Pas de nettoyage des anciens fichiers, pas de renommage des images déjà importées
  (ex. `[button]Designer-shadow.png`, d'une version antérieure de l'outil).

## Approches considérées (nom déjà pris)

- **Remplacer l'ancien fichier, après sauvegarde (choisie par Davo)** : dossier propre ; le
  remplacement est immédiat, avant « Enregistrer », et « Abandonner les modifications » ne
  ramène pas l'ancienne image (elle est dans les sauvegardes).
- Numéroter automatiquement (`-2`, `-3`…) : rien n'écrasé, mais des fichiers s'accumulent.
- Garder le refus : renommage à la main à chaque fois.

## Règles

1. Texture de l'élément : `ownTexture(kind, section)` (`<Section>Img`, `<Section>SBGImg` pour
   une liste de choix) ; image de la note : sa texture `Rating_<n>`.
2. Préfixe retiré : le plus long des préfixes de section de l'écran affiché qui commence la
   texture (casse ignorée) — `Loading`, `Main`, `Options`, `SongRoulette`, `Sing`, `Score`,
   `CheckPopup`, `SongJumpto`, `ErrorPopup`, `PausePopUp`, `SongMenu` ; sinon rien n'est
   retiré. Puis mêmes nettoyages que `suggestBackgroundName` (caractères, 40 au plus).
3. Thème à plusieurs skins (relecture finale, choix de Davo) : les skins partagent le dossier
   du thème, donc le nom du skin est ajouté (`ButtonGameImg-flower`) ; un seul skin : rien.
4. Remplacement : seulement pour `importButtonImage` (boutons, images fixes, listes, note) ;
   écriture atomique ; sauvegarde datée avant.

## Laissé au constructeur

- Texte exact des messages (en / fr), emplacement du tableau des préfixes côté navigateur.
