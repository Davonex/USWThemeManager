// @ts-check
/**
 * Écrans du mode Fête, à l'ouverture (UScreenPartyOptions.pas, UScreenPartyPlayer.pas,
 * UScreenPartyRounds.pas), dans l'ordre de TMenu.DrawFG : images fixes, textes, boutons,
 * listes de choix. La première liste est sélectionnée (Interaction 0).
 * @module parsers/screens/partyScreens
 */
import { gamePlayerColor } from '../colorTable.js';
import {
  buttonPrimitives,
  selectSlidePrimitives,
  staticPrimitives,
  textPrimitives,
} from '../drawList.js';
import {
  numberedSections,
  readButton,
  readSelectSlide,
  readStatic,
  readText,
} from '../menuElements.js';

/** @typedef {import('../menuElements.js').ThemeContext} ThemeContext */
/** @typedef {import('../drawList.js').Primitive} Primitive */
/** @typedef {[number, number, number]} Rgb01 */

/**
 * Images fixes `<prefix>Static<n>` puis textes `<prefix>Text<n>` (ThemeLoadBasic).
 * @param {ThemeContext} context
 * @param {string} prefix
 * @returns {{ statics: Primitive[], texts: Primitive[] }}
 */
export function basicElements(context, prefix) {
  return {
    statics: numberedSections(context.resolver, `${prefix}Static`).flatMap((name) =>
      staticPrimitives(readStatic(context, name)),
    ),
    texts: numberedSections(context.resolver, `${prefix}Text`).flatMap((name) =>
      textPrimitives(readText(context, name)),
    ),
  };
}

/**
 * Liste de choix montrant un choix ; rien si la section est absente.
 * @param {ThemeContext} context
 * @param {string} section
 * @param {object} state
 * @param {string} state.option  Choix affiché.
 * @param {number} [state.index]  Rang du choix (flèches), 0 par défaut.
 * @param {number} [state.count]  Nombre de choix, 1 par défaut.
 * @param {boolean} [state.isSelected]
 * @param {string} [state.caption]  Libellé imposé par le jeu.
 * @param {{ light: Rgb01, dark: Rgb01 }} [state.colors]  Couleurs imposées (liste et fond des
 *   choix), comme TeamColorButton.
 * @returns {Primitive[]}
 */
export function slidePrimitives(context, section, state) {
  if (context.resolver.sectionList(section).length === 0) return [];
  const { option, index = 0, count = 1, isSelected = false, caption, colors } = state;
  const read = readSelectSlide(context, section);
  const pair = colors ? { color: colors.light, dColor: colors.dark, int: 1, dInt: 1 } : null;
  return selectSlidePrimitives(
    {
      ...read,
      caption: caption ?? read.caption,
      colors: pair ? { ...read.colors, main: pair, sbg: pair } : read.colors,
    },
    { isSelected, option, hasPrevious: index > 0, hasNext: index < count - 1 },
  );
}

/**
 * Bouton avec le texte imposé par le jeu (premier texte) ; `colors` : couleurs imposées.
 * @param {ThemeContext} context
 * @param {string} section
 * @param {string} text
 * @param {{ light: Rgb01, dark: Rgb01 }} [colors]
 * @param {boolean} [isSelected]
 * @returns {Primitive[]}
 */
export function namedButton(context, section, text, colors, isSelected = false) {
  if (context.resolver.sectionList(section).length === 0) return [];
  const button = readButton(context, section);
  return buttonPrimitives(
    {
      ...button,
      ...(colors ? { color: colors.light, dColor: colors.dark, int: 1, dInt: 1 } : {}),
      texts: button.texts.map((entry, index) => (index === 0 ? { ...entry, text } : entry)),
    },
    isSelected,
  );
}

/**
 * Couleurs d'une équipe ou d'un joueur (GetPlayerLightColor / GetPlayerColor).
 * @param {number} index  1 à 16.
 */
export const playerColors = (index) => ({
  light: gamePlayerColor(index, true),
  dark: gamePlayerColor(index),
});

/** Listes de l'écran Options de la fête : choix affiché (1er) et nombre de choix. */
const PARTY_OPTIONS = Object.freeze([
  // Mode : Theme.IMode (Classique, Classique libre, Tournoi).
  { section: 'PartyOptionsSelectMode', option: 'PARTY_MODE_CLASSIC', count: 3 },
  // Niveau : le jeu remet toujours Facile à l'ouverture (Level jamais changé).
  { section: 'PartyOptionsSelectLevel', option: 'SING_EASY', count: 3 },
  { section: 'PartyOptionsSelectPlayList', option: 'PARTY_PLAYLIST_ALL', count: 3 },
  // Playlist 2 : « --- » pour « toutes les chansons » (texte non traduit).
  { section: 'PartyOptionsSelectPlayList2', option: '', text: '---', count: 1 },
]);

/**
 * @param {ThemeContext} context
 * @returns {Primitive[]}
 */
export function buildPartyOptionsScene(context) {
  const { statics, texts } = basicElements(context, 'PartyOptions');
  return [
    ...statics,
    ...texts,
    ...PARTY_OPTIONS.flatMap(({ section, option, text, count }, index) =>
      slidePrimitives(context, section, {
        option: text ?? context.translate(option),
        count,
        isSelected: index === 0,
      }),
    ),
  ];
}

/** Équipes à l'ouverture (CountTeams 0 = 2 équipes) et nombre de choix de la liste (2, 3). */
const PARTY_TEAMS = 2;
const TEAM_CHOICES = 2;
/** Joueurs par équipe à l'ouverture (CountPlayer 0 = 1) et nombre de choix (1 à 4). */
const PLAYERS_PER_TEAM = 1;
const PLAYER_CHOICES = 4;

/**
 * Joueurs / équipes : 2 équipes d'un joueur, noms par défaut d'UIni (« Team<n> »,
 * « Player<n> »), couleurs d'équipe Ini.TeamColor (1, 2, 3).
 * @param {ThemeContext} context
 * @returns {Primitive[]}
 */
export function buildPartyPlayerScene(context) {
  const { statics, texts } = basicElements(context, 'PartyPlayer');
  const teams = Array.from({ length: PARTY_TEAMS }, (_, index) => index + 1);
  // Boutons dans l'ordre du jeu : équipe, puis ses 4 joueurs (Player1-4, 5-8, 9-12).
  const buttons = teams.flatMap((team) => {
    const colors = playerColors(team);
    const firstPlayer = (team - 1) * 4 + 1;
    return [
      ...namedButton(context, `PartyPlayerTeam${team}Name`, `Team${team}`, colors),
      ...Array.from({ length: PLAYERS_PER_TEAM }, (_, index) => firstPlayer + index).flatMap(
        (player) =>
          namedButton(context, `PartyPlayerPlayer${player}Name`, `Player${player}`, colors),
      ),
    ];
  });
  return [
    ...statics,
    ...texts,
    ...buttons,
    ...slidePrimitives(context, 'PartyPlayerSelectTeams', {
      option: String(PARTY_TEAMS),
      count: TEAM_CHOICES,
      isSelected: true,
    }),
    // Liste du nombre de joueurs de chaque équipe, aux couleurs de l'équipe.
    ...teams.flatMap((team) =>
      slidePrimitives(context, `PartyPlayerSelectPlayers${team}`, {
        option: String(PLAYERS_PER_TEAM),
        count: PLAYER_CHOICES,
        colors: playerColors(team),
      }),
    ),
  ];
}

/** Nombre de manches à l'ouverture (RoundCount 5 → « 7 ») ; choix de 2 à 99. */
const ROUND_COUNT = 7;
const ROUND_COUNT_INDEX = 5;
const ROUND_COUNT_CHOICES = 98;

/**
 * Manches : 7 listes « Manche <n> » (PARTY_SELECTMODE), chacune sur le premier mode de la
 * liste du jeu, le mode hasard (MODE_RANDOM_NAME). Les vrais modes viennent des plugins.
 * @param {ThemeContext} context
 * @returns {Primitive[]}
 */
export function buildPartyRoundsScene(context) {
  const { statics, texts } = basicElements(context, 'PartyRounds');
  const label = context.translate('PARTY_SELECTMODE');
  const mode = context.translate('MODE_RANDOM_NAME');
  return [
    ...statics,
    ...texts,
    ...slidePrimitives(context, 'PartyRoundsSelectRoundCount', {
      option: String(ROUND_COUNT),
      index: ROUND_COUNT_INDEX,
      count: ROUND_COUNT_CHOICES,
      isSelected: true,
    }),
    ...Array.from({ length: ROUND_COUNT }, (_, index) => index + 1).flatMap((round) =>
      slidePrimitives(context, `PartyRoundsSelectRound${round}`, {
        option: mode,
        count: 2,
        caption: label.replace('%d', String(round)),
      }),
    ),
  ];
}
