// @ts-check
/**
 * Écrans du Tournoi (UScreenPartyTournamentPlayer / Options / Rounds / Win.pas), à
 * l'ouverture, dans l'ordre de TMenu.DrawFG (images fixes, textes, boutons, listes).
 * Noms par défaut traduits par le jeu : « Joueur <n> » (OPTION_VALUE_PLAYER).
 * @module parsers/screens/tournamentScreens
 */
import { gamePlayerColor } from '../colorTable.js';
import { buttonPrimitives, staticPrimitives, textPrimitives } from '../drawList.js';
import { readButton, readStatic, readText } from '../menuElements.js';
import { basicElements, namedButton, slidePrimitives } from './partyScreens.js';

/** @typedef {import('../menuElements.js').ThemeContext} ThemeContext */
/** @typedef {import('../drawList.js').Primitive} Primitive */
/** @typedef {import('../drawList.js').RectPrimitive} RectPrimitive */

/**
 * Nom par défaut d'un joueur, traduit (IPlayerTranslated).
 * @param {ThemeContext} context
 * @param {number} player  1 à 16.
 */
const playerName = (context, player) => `${context.translate('OPTION_VALUE_PLAYER')} ${player}`;

/** Joueurs à l'ouverture de l'écran Joueurs (liste « 2 » à « 16 », premier choix). */
const TOURNAMENT_PLAYERS = 2;
const PLAYER_CHOICES = 15;

/**
 * @param {ThemeContext} context
 * @returns {Primitive[]}
 */
export function buildTournamentPlayerScene(context) {
  const { statics, texts } = basicElements(context, 'PartyTournamentPlayer');
  return [
    ...statics,
    ...texts,
    ...Array.from({ length: TOURNAMENT_PLAYERS }, (_, index) => index + 1).flatMap((player) =>
      namedButton(context, `PartyTournamentPlayerPlayer${player}Name`, playerName(context, player)),
    ),
    ...slidePrimitives(context, 'PartyTournamentPlayerSelectPlayers', {
      option: String(TOURNAMENT_PLAYERS),
      count: PLAYER_CHOICES,
      isSelected: true,
    }),
  ];
}

/**
 * Options : pour 2 joueurs, seule la liste de la finale est visible (« 1 » manche gagnante,
 * choix 1, 3, 5) ; les autres n'apparaissent qu'au-delà de 2, 4, 8 joueurs.
 * @param {ThemeContext} context
 * @returns {Primitive[]}
 */
export function buildTournamentOptionsScene(context) {
  const { statics, texts } = basicElements(context, 'PartyTournamentOptions');
  return [
    ...statics,
    ...texts,
    ...slidePrimitives(context, 'PartyTournamentOptionsSelectRoundsFinal', {
      option: '1',
      count: 3,
      isSelected: true,
    }),
  ];
}

/** Exemple du tableau : 8 joueurs (l'ouverture en a 2 ; 8 montre un vrai tableau). */
const ROUNDS_PLAYERS = 8;
/**
 * Boutons visibles selon le nombre de joueurs, dans l'ordre de OnShow (2 joueurs : 0 et 8 ;
 * 3 : 4 ; 4 : 12…). Index du bouton = bloc × 8 + rang.
 */
const SEAT_ORDER = Object.freeze([0, 8, 4, 12, 3, 11, 7, 15, 1, 9, 5, 13, 2, 10, 6, 14]);
/** Duel à l'ouverture pour 8 joueurs (après PartyTournament.Clear : phase 1, boutons 0 et 3). */
const NEXT_DUEL = Object.freeze({ phase: 1, player1: 0, player2: 3 });
/** Traits du tableau (DrawGrid) : épaisseur, longueur, blanc à 40 %. */
const LINE = Object.freeze({ h: 5, w: 50, alpha: 0.4 });

/**
 * @param {ThemeContext} context
 * @returns {Primitive[]}
 */
export function buildTournamentRoundsScene(context) {
  const { statics, texts } = basicElements(context, 'PartyTournamentRounds');
  const sections = Array.from(
    { length: 16 },
    (_, index) => `PartyTournamentRoundsTextNameBlock${index < 8 ? 1 : 2}Player${(index % 8) + 1}`,
  );
  const buttons = sections.map((section) => readButton(context, section));
  const visible = new Set(SEAT_ORDER.slice(0, ROUNDS_PLAYERS));
  // Noms dans l'ordre des boutons visibles (le jeu les mélange au départ du tournoi).
  /** @type {Map<number, number>} */
  const playerOf = new Map();
  for (const index of [...visible].sort((a, b) => a - b)) playerOf.set(index, playerOf.size + 1);

  const p1 = { light: gamePlayerColor(1, true), dark: gamePlayerColor(1) };
  const p2 = { light: gamePlayerColor(2, true), dark: gamePlayerColor(2) };
  const marker = readText(context, 'PartyTournamentRoundsNextPlayers');
  /**
   * Marqueur « P1 » / « P2 » à côté d'un bouton (positions de Create ; à droite du bouton
   * dans le bloc 1, à gauche et aligné à droite dans le bloc 2). Texte du jeu : seule la
   * section modèle est dans le thème, pas modifiable ici.
   * @param {number} index
   * @param {string} text
   */
  const mark = (index, text) => {
    const button = buttons[index];
    const x = index < 8 ? marker.x + button.x + button.w : button.x - marker.x;
    return textPrimitives({
      ...marker,
      section: null,
      text,
      x,
      y: marker.y + button.y,
      ...(index < 8 ? {} : { align: 2 }),
    });
  };

  // Thème sans ces boutons : ni tableau ni marqueurs (rien de calculé à partir de rien).
  const hasBracket = context.resolver.sectionList(sections[0]).length > 0;
  return [
    ...(hasBracket ? gridPrimitives(buttons, p1.dark, p2.light) : []),
    ...statics,
    ...texts,
    ...(hasBracket ? mark(NEXT_DUEL.player1, 'P1') : []),
    ...(hasBracket ? mark(NEXT_DUEL.player2, 'P2') : []),
    ...buttons.flatMap((button, index) => {
      if (!visible.has(index)) return [];
      const text = playerName(context, /** @type {number} */ (playerOf.get(index)));
      const named = {
        ...button,
        texts: button.texts.map((entry, rank) => (rank === 0 ? { ...entry, text } : entry)),
      };
      // Duel en cours : SetSelect(true) du joueur 1 (couleurs du joueur 1), le joueur 2
      // aux couleurs du joueur 2, au repos.
      if (index === NEXT_DUEL.player1) {
        return buttonPrimitives({ ...named, color: p1.dark, dColor: p1.light, int: 1 }, true);
      }
      if (index === NEXT_DUEL.player2) {
        return buttonPrimitives({ ...named, color: p2.dark, dColor: p2.light, dInt: 1 }, false);
      }
      return buttonPrimitives(named, false);
    }),
  ];
}

/**
 * Tableau du tournoi (DrawGridBlock1, DrawGridBlock2, puis les traits du duel pour les
 * phases 0 à 1), d'après la position des 16 boutons, visibles ou non, comme le jeu.
 * Bloc 2 : la hauteur prise pour centrer est celle du bouton de même rang du bloc 1 (code
 * du jeu).
 * @param {import('../menuElements.js').ThemeButton[]} buttons
 * @param {[number, number, number]} player1Color  Joueur 1, sélectionné : couleur foncée.
 * @param {[number, number, number]} player2Color  Joueur 2, au repos : couleur claire.
 * @returns {RectPrimitive[]}
 */
function gridPrimitives(buttons, player1Color, player2Color) {
  const { h, w } = LINE;
  /** @type {RectPrimitive[]} */
  const rects = [];
  /** @type {(x: number, y: number, width: number, height: number) => void} */
  const white = (x, y, width, height) => {
    rects.push({ kind: 'rect', x, y, w: width, h: height, color: [1, 1, 1], alpha: LINE.alpha });
  };
  const mid = (/** @type {number} */ a, /** @type {number} */ b) => (a + b) / 2;
  const left = buttons.slice(0, 8);
  const right = buttons.slice(8);
  const s = left.map((b) => b.y + (b.h - h) / 2);
  const t = right.map((b, i) => b.y + (left[i].h - h) / 2);
  const edge = left.map((b) => b.x + b.w);
  const [q1, q2, q3, q4] = [mid(s[0], s[1]), mid(s[2], s[3]), mid(s[4], s[5]), mid(s[6], s[7])];
  const [r1, r2, r3, r4] = [mid(t[0], t[1]), mid(t[2], t[3]), mid(t[4], t[5]), mid(t[6], t[7])];

  // Bloc 1 (gauche).
  for (const [i, x] of edge.entries()) white(x, s[i], w, h);
  for (const [b, i] of [
    [2, 0],
    [4, 2],
    [6, 4],
    [7, 6],
  ]) {
    white(edge[b] + w, s[i], h, s[i + 1] - s[i] + h);
  }
  for (const y of [q1, q2, q3, q4]) white(edge[7] + 55, y, 45, h);
  white(edge[7] + 100, q1, h, q2 - q1 + h);
  white(edge[7] + 100, q3, h, q4 - q3 + h);
  const [y1, y2] = [mid(q1, q2), mid(q3, q4)];
  for (const y of [y1, y2]) white(edge[7] + 105, y, 45, h);
  white(edge[7] + 150, y1, h, y2 - y1 + h);
  white(edge[7] + 155, mid(y1, y2), 45, h);

  // Bloc 2 (droite), symétrique.
  for (const [i, b] of right.entries()) white(b.x - w, t[i], w, h);
  for (const [b, i] of [
    [2, 0],
    [4, 2],
    [6, 4],
    [7, 6],
  ]) {
    white(right[b].x - 55, t[i], h, t[i + 1] - t[i] + h);
  }
  const x15 = right[7].x;
  for (const y of [r1, r2, r3, r4]) white(x15 - 100, y, 45, h);
  white(x15 - 105, r1, h, r2 - r1 + h);
  white(x15 - 105, r3, h, r4 - r3 + h);
  const [z1, z2] = [mid(r1, r2), mid(r3, r4)];
  for (const y of [z1, z2]) white(x15 - 150, y, 45, h);
  white(x15 - 155, z1, h, z2 - z1 + h);
  white(x15 - 200, mid(z1, z2), 45, h);

  // Traits du duel (joueurs aux boutons 0 et 3), phases 0 puis 1.
  /** @type {(x: number, y: number, width: number, height: number, color: [number, number, number]) => void} */
  const colored = (x, y, width, height, color) => {
    rects.push({ kind: 'rect', x, y, w: width, h: height, color, alpha: 1 });
  };
  const half0 = (s[1] - s[0] + h) / 2;
  const half1 = (s[3] - s[2] + h) / 2;
  const halfQ = (q2 - q1 + h) / 2;
  colored(edge[0], s[0], w, h, player1Color);
  colored(edge[2] + w, s[0], h, half0, player1Color);
  colored(edge[3], s[3], w, h, player2Color);
  colored(edge[4] + w, s[2] + half1, h, half1, player2Color);
  colored(edge[7] + w, q1, w, h, player1Color);
  colored(edge[7] + 100, q1, h, halfQ, player1Color);
  colored(edge[7] + w, q2, w, h, player2Color);
  colored(edge[7] + 100, q1 + halfQ, h, halfQ, player2Color);
  return rects;
}

/**
 * Vainqueur d'une manche : les deux joueurs du duel, 1 à 0 (exemple : l'écran ne s'ouvre
 * qu'après une manche chantée), fonds aux couleurs des joueurs (Ini.SingColor : bleu, jaune).
 * @param {ThemeContext} context
 * @returns {Primitive[]}
 */
export function buildTournamentWinScene(context) {
  const { statics, texts } = basicElements(context, 'PartyTournamentWin');
  /** Couleur de chaque joueur (DefaultPlayerColors : 1 bleu, 4 jaune). */
  const colors = [gamePlayerColor(1), gamePlayerColor(4)];
  const text = (/** @type {string} */ section, /** @type {string} */ value) =>
    textPrimitives(readText(context, section, value));
  return [
    ...statics,
    ...[1, 2].flatMap((player) => {
      const section = `PartyTournamentWinStaticBGPlayer${player}`;
      if (context.resolver.sectionList(section).length === 0) return [];
      return staticPrimitives({ ...readStatic(context, section), color: colors[player - 1] });
    }),
    ...texts,
    ...text('PartyTournamentWinTextScorePlayer1', '1'),
    ...text('PartyTournamentWinTextScorePlayer2', '0'),
    ...text('PartyTournamentWinTextNamePlayer1', playerName(context, 1)),
    ...text('PartyTournamentWinTextNamePlayer2', playerName(context, 2)),
  ];
}
