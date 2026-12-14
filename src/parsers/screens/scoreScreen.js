// @ts-check
/**
 * Écran de score (UScreenScore.Draw), à la fin de l'animation, pour 1, 2, 3, 4 ou 6 joueurs
 * sur un seul écran : 1. fond ; 2. barres de chaque joueur (bonus or, bonus de phrase, puis
 * notes : dessinées à l'envers) ; 3. image de la note de chaque joueur ; 4. statiques puis
 * textes (DrawFG). Les sections d'un joueur dépendent du nombre de joueurs (scoreLayout :
 * UThemes.ThemeScoreLoad et UScreenScore.MapPlayersToPosition).
 * @module parsers/screens/scoreScreen
 */
import { staticPrimitives, textPrimitives } from '../drawList.js';
import { numberedSections, readStatic, readText } from '../menuElements.js';
import { readInherited } from '../sectionResolver.js';

/** Score maximal d'une chanson (MAX_SONG_SCORE). */
const MAX_SONG_SCORE = 10000;

/**
 * Paliers des notes (TScreenScore.ShowRating) : total maximal et texte du jeu. L'index est
 * aussi celui de l'image `Rating_<index>` du skin.
 */
export const RATING_LEVELS = /** @type {readonly (readonly [number, string])[]} */ (
  Object.freeze([
    [2009, 'SING_SCORE_TONE_DEAF'],
    [4009, 'SING_SCORE_AMATEUR'],
    [5009, 'SING_SCORE_WANNABE'],
    [6009, 'SING_SCORE_HOPEFUL'],
    [7509, 'SING_SCORE_RISING_STAR'],
    [8509, 'SING_SCORE_LEAD_SINGER'],
    [9009, 'SING_SCORE_SUPERSTAR'],
    [MAX_SONG_SCORE, 'SING_SCORE_ULTRASTAR'],
  ])
);

/** Nombres de joueurs proposés par USDX (IPlayers, UIni.pas). */
export const PLAYER_COUNTS = /** @type {readonly number[]} */ (Object.freeze([1, 2, 3, 4, 6]));

/**
 * Nombre de joueurs demandé par l'aperçu : un de PLAYER_COUNTS (nombre ou chaîne de chiffres),
 * sinon 1.
 * @param {unknown} value
 * @returns {number}
 */
export function playerCount(value) {
  const number =
    typeof value === 'number'
      ? value
      : typeof value === 'string' && /^\d$/.test(value)
        ? +value
        : NaN;
  return PLAYER_COUNTS.includes(number) ? number : 1;
}

/**
 * Sections d'un nombre de joueurs : préfixe après « Score » et numéros des places, une par
 * joueur dans l'ordre. 4 et 6 joueurs ont leurs propres sections (ScoreFourP…, ScoreSixP…) ;
 * 1, 2 et 3 joueurs se partagent les numéros 1, 2–3 et 4–6 des sections sans préfixe.
 * @param {number} players  Un de PLAYER_COUNTS.
 * @returns {{ prefix: string, places: number[] }}
 */
export function scoreLayout(players) {
  const range = (/** @type {number} */ from, /** @type {number} */ count) =>
    Array.from({ length: count }, (_, index) => from + index);
  if (players === 4) return { prefix: 'FourP', places: range(1, 4) };
  if (players === 6) return { prefix: 'SixP', places: range(1, 6) };
  const first = players === 2 ? 2 : players === 3 ? 4 : 1;
  return { prefix: '', places: range(first, players) };
}

/**
 * Note d'exemple de chaque joueur : la note choisie pour le premier, puis une de moins pour
 * chaque joueur suivant (après la plus basse, on repart de la plus haute).
 * @param {number} rating  0 à 7.
 * @param {number} players
 * @returns {number[]}
 */
export function playerRatings(rating, players) {
  const count = RATING_LEVELS.length;
  return Array.from({ length: players }, (_, index) => (rating - index + count) % count);
}

/** Note montrée quand l'aperçu n'en demande pas (« Chanteur vedette »). */
export const DEFAULT_RATING = 5;

/** Scores d'exemple (notes, bonus de phrase, notes en or). Total 8460 : « Chanteur vedette ». */
export const SAMPLE_SCORES = Object.freeze({ notes: 6230, line: 1580, golden: 650 });

/** Total d'exemple de chaque note, dans les paliers de RATING_LEVELS. */
const SAMPLE_TOTALS = Object.freeze([1500, 3500, 4500, 5500, 7000, 8460, 8800, 9600]);

/**
 * Note demandée par l'aperçu : entier de 0 à 7 (nombre ou chaîne de chiffres), sinon la note
 * par défaut.
 * @param {unknown} value
 * @returns {number}
 */
export function ratingIndex(value) {
  const number =
    typeof value === 'number'
      ? value
      : typeof value === 'string' && /^\d$/.test(value)
        ? +value
        : NaN;
  return Number.isInteger(number) && number >= 0 && number < RATING_LEVELS.length
    ? number
    : DEFAULT_RATING;
}

/**
 * Scores d'exemple d'une note : même répartition que SAMPLE_SCORES (phrases et notes en or
 * arrondies à 10, le reste en notes).
 * @param {number} rating  0 à 7.
 * @returns {{ notes: number, line: number, golden: number }}
 */
export function sampleScores(rating) {
  const total = SAMPLE_TOTALS[rating];
  const sampleTotal = SAMPLE_SCORES.notes + SAMPLE_SCORES.line + SAMPLE_SCORES.golden;
  const share = (/** @type {number} */ score) =>
    Math.round(((score / sampleTotal) * total) / 10) * 10;
  const line = share(SAMPLE_SCORES.line);
  const golden = share(SAMPLE_SCORES.golden);
  return { notes: total - line - golden, line, golden };
}
const SAMPLE_ARTIST_TITLE = "Indochine - L'aventurier";
/** Nom d'exemple d'un joueur (1 à 6). */
const samplePlayer = (/** @type {number} */ player) => `Joueur ${player}`;

/**
 * Note obtenue (TScreenScore.ShowRating) : texte du jeu et image Rating_<n>.
 * @param {number} total
 */
export function ratingFor(total) {
  const index = Math.max(
    0,
    RATING_LEVELS.findIndex(([max]) => total <= max),
  );
  return { index, text: RATING_LEVELS[index][1] };
}

/**
 * Barres de score : niveau étiré + arrondi au-dessus, teintés aux couleurs du joueur
 * (P<n>Dark notes, P<n>Light phrases, P<n>Lightest notes en or), empilés de bas en haut dans
 * la zone de [Score…StaticBackLevel<place>].
 * @param {import('../menuElements.js').ThemeContext} context
 * @param {{ notes: number, line: number, golden: number }} scores
 * @param {string} backSection   Zone des barres (StaticBackLevel de la place).
 * @param {string} roundSection  Hauteur de l'arrondi (StaticLevelRound de la place).
 * @param {number} player        1 à 6 : couleurs du joueur, pas de sa place.
 * @returns {import('../drawList.js').Primitive[]}
 */
function barPrimitives(context, scores, backSection, roundSection, player) {
  if (context.resolver.sectionList(backSection).length === 0) return [];
  const back = readStatic(context, backSection);
  const roundH = readStatic(context, roundSection).h;
  if (back.w <= 0 || back.h <= 0) return [];
  const color = (/** @type {string} */ name) => {
    const rgb = context.colors.get(name);
    return /** @type {[number, number, number]} */ (rgb ? [rgb.r, rgb.g, rgb.b] : [1, 1, 1]);
  };
  const bottom = back.y + back.h;
  const height = (/** @type {number} */ score) => (score / MAX_SONG_SCORE) * back.h;
  const scoreH = height(scores.notes);
  const lineH = height(scores.line);
  const bars = [
    {
      texture: 'ScoreLevel_Lightest',
      color: `P${player}Lightest`,
      start: bottom - scoreH - lineH,
      h: height(scores.golden),
    },
    { texture: 'ScoreLevel_Light', color: `P${player}Light`, start: bottom - scoreH, h: lineH },
    { texture: 'ScoreLevel_Dark', color: `P${player}Dark`, start: bottom, h: scoreH },
  ];
  /** @param {string} texture @param {number} y @param {number} h @param {[number, number, number]} rgb */
  const image = (texture, y, h, rgb) => ({
    kind: /** @type {const} */ ('image'),
    texture,
    type: /** @type {const} */ ('colorized'),
    x: back.x,
    y,
    w: back.w,
    h,
    color: rgb,
    alpha: 1,
    crop: /** @type {[number, number, number, number]} */ ([0, 0, 1, 1]),
    reflection: null,
  });
  return bars.flatMap((bar) => [
    image(bar.texture, bar.start - bar.h, bar.h, color(bar.color)),
    image(`${bar.texture}_Round`, bar.start - roundH - bar.h, roundH, color(bar.color)),
  ]);
}

/**
 * Image de la note d'un joueur, centrée dans sa zone, à sa taille finale (largeur de la zone).
 * Sélectionnable : l'éditeur change l'image Rating_<n> du skin (type « rating »), et X, Y, W,
 * H de la zone : l'éditable garde les valeurs du thème, pas le carré dessiné.
 * @param {import('../menuElements.js').ThemeContext} context
 * @param {string} section  StaticRatingPicture de la place.
 * @param {number} rating   0 à 7.
 * @returns {import('../drawList.js').Primitive[]}
 */
function ratingPicturePrimitives(context, section, rating) {
  if (context.resolver.sectionList(section).length === 0) return [];
  const picture = readStatic(context, section);
  if (picture.w <= 0 || picture.h <= 0) return [];
  return staticPrimitives({
    ...picture,
    section,
    texture: `Rating_${rating}`,
    type: 'transparent',
    x: picture.x + picture.w / 2 - picture.w / 2,
    y: picture.y + picture.h / 2 - picture.w / 2,
    h: picture.w,
    color: [1, 1, 1],
    alpha: 1,
    reflection: false,
  }).map((primitive) =>
    primitive.kind === 'image' && primitive.editable
      ? {
          ...primitive,
          editable: {
            ...primitive.editable,
            kind: /** @type {const} */ ('rating'),
            x: picture.x,
            y: picture.y,
            w: picture.w,
            h: picture.h,
          },
        }
      : primitive,
  );
}

/**
 * Avatar d'un joueur : image fournie par le jeu (ici celle « sans avatar » du skin,
 * NoAvatar_P<joueur>) ; sélectionnable pour X, Y, W, H et Alpha seulement (type « avatar »).
 * @param {import('../menuElements.js').ThemeContext} context
 * @param {string} section  Player<place>Avatar.
 * @param {number} player   1 à 6.
 * @param {[number, number, number]} [color]  Teinte de l'image (Noms des joueurs : couleur
 *   du joueur ; Score : blanc).
 * @returns {import('../drawList.js').Primitive[]}
 */
export function avatarPrimitives(context, section, player, color = [1, 1, 1]) {
  if (context.resolver.sectionList(section).length === 0) return [];
  const avatar = readStatic(context, section);
  if (avatar.w <= 0) return [];
  return staticPrimitives({
    ...avatar,
    section,
    texture: `NoAvatar_P${player}`,
    type: 'transparent',
    color,
  }).map((primitive) =>
    primitive.kind === 'image' && primitive.editable
      ? { ...primitive, editable: { ...primitive.editable, kind: /** @type {const} */ ('avatar') } }
      : primitive,
  );
}

/**
 * @param {import('../menuElements.js').ThemeContext} context
 * @returns {import('../drawList.js').Primitive[]}
 */
export function buildScoreScene(context) {
  const players = playerCount(context.players);
  const { prefix, places } = scoreLayout(players);
  const ratings = playerRatings(ratingIndex(context.rating), players);
  /** Joueurs (1 à 6) avec leur place, leurs scores et leur note. */
  const seats = places.map((place, index) => {
    const scores = sampleScores(ratings[index]);
    const total = scores.notes + scores.line + scores.golden;
    return { player: index + 1, place, scores, total, rating: ratingFor(total) };
  });
  /** Nom d'une section d'une place : Score<préfixe><nom><place>. */
  const at = (/** @type {string} */ name, /** @type {number} */ place) =>
    `Score${prefix}${name}${place}`;
  /** @param {string} sectionPrefix */
  const statics = (sectionPrefix) =>
    numberedSections(context.resolver, sectionPrefix).flatMap((name) =>
      staticPrimitives(readStatic(context, name)),
    );
  /** @param {string} sectionPrefix */
  const texts = (sectionPrefix) =>
    numberedSections(context.resolver, sectionPrefix).flatMap((name) =>
      textPrimitives(readText(context, name)),
    );
  /** @param {string} name @param {string} [value] */
  const text = (name, value) =>
    context.resolver.sectionList(name).length > 0
      ? textPrimitives(readText(context, name, value))
      : [];
  /** @param {string} name */
  const optionalStatic = (name) =>
    readInherited(context.resolver.sectionList(name), 'Tex')
      ? staticPrimitives(readStatic(context, name))
      : [];

  return [
    ...seats.flatMap(({ place, scores, player }) =>
      barPrimitives(
        context,
        scores,
        at('StaticBackLevel', place),
        at('StaticLevelRound', place),
        player,
      ),
    ),
    ...seats.flatMap(({ place, rating }) =>
      ratingPicturePrimitives(context, at('StaticRatingPicture', place), rating.index),
    ),
    // DrawFG : statiques (thème, puis par joueur : les siennes et ses cases), avatars, textes.
    ...statics('ScoreStatic'),
    ...seats.flatMap(({ place }) => [
      ...statics(`Score${prefix}Player${place}Static`),
      ...optionalStatic(at('StaticBoxLightest', place)),
      ...optionalStatic(at('StaticBoxLight', place)),
      ...optionalStatic(at('StaticBoxDark', place)),
    ]),
    ...seats.flatMap(({ place, player }) =>
      avatarPrimitives(context, `Score${prefix}Player${place}Avatar`, player),
    ),
    ...texts('ScoreText'),
    ...text('ScoreTextArtist', 'Indochine'),
    ...text('ScoreTextTitle', "L'aventurier"),
    ...text('ScoreTextArtistTitle', SAMPLE_ARTIST_TITLE),
    ...seats.flatMap(({ place, player, scores, total, rating }) => [
      ...texts(`Score${prefix}Player${place}Text`),
      ...text(at('TextName', place), samplePlayer(player)),
      ...text(at('TextScore', place), context.translate(rating.text)),
      ...text(at('TextNotes', place)),
      ...text(at('TextNotesScore', place), String(scores.notes)),
      ...text(at('TextLineBonus', place)),
      ...text(at('TextLineBonusScore', place), String(scores.line)),
      ...text(at('TextGoldenNotes', place)),
      ...text(at('TextGoldenNotesScore', place), String(scores.golden)),
      ...text(at('TextTotal', place)),
      ...text(at('TextTotalScore', place), String(total)),
    ]),
  ];
}
