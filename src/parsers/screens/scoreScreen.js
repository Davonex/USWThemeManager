// @ts-check
/**
 * Écran de score (UScreenScore.Draw), un joueur, à la fin de l'animation :
 * 1. fond ; 2. barres (bonus or, bonus de phrase, puis notes : dessinées à l'envers) ;
 * 3. image de la note obtenue ; 4. statiques puis textes (DrawFG).
 * Les sections du joueur seul portent le numéro 1 (MapPlayersToPosition).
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

/** Zone de l'image de la note (un joueur). */
const RATING_PICTURE_SECTION = 'ScoreStaticRatingPicture1';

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
const SAMPLE_PLAYER = 'Joueur 1';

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
 * (P1Dark notes, P1Light phrases, P1Lightest notes en or), empilés de bas en haut dans la
 * zone de [ScoreStaticBackLevel1].
 * @param {import('../menuElements.js').ThemeContext} context
 * @param {{ notes: number, line: number, golden: number }} scores
 * @returns {import('../drawList.js').Primitive[]}
 */
function barPrimitives(context, scores) {
  const back = readStatic(context, 'ScoreStaticBackLevel1');
  const roundH = readStatic(context, 'ScoreStaticLevelRound1').h;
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
      color: 'P1Lightest',
      start: bottom - scoreH - lineH,
      h: height(scores.golden),
    },
    { texture: 'ScoreLevel_Light', color: 'P1Light', start: bottom - scoreH, h: lineH },
    { texture: 'ScoreLevel_Dark', color: 'P1Dark', start: bottom, h: scoreH },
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
 * @param {import('../menuElements.js').ThemeContext} context
 * @returns {import('../drawList.js').Primitive[]}
 */
export function buildScoreScene(context) {
  const scores = sampleScores(ratingIndex(context.rating));
  const total = scores.notes + scores.line + scores.golden;
  const rating = ratingFor(total);
  const picture = readStatic(context, RATING_PICTURE_SECTION);
  const avatar = readStatic(context, 'ScorePlayer1Avatar');
  /** @param {string} prefix */
  const statics = (prefix) =>
    numberedSections(context.resolver, prefix).flatMap((name) =>
      staticPrimitives(readStatic(context, name)),
    );
  /** @param {string} prefix */
  const texts = (prefix) =>
    numberedSections(context.resolver, prefix).flatMap((name) =>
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
    ...barPrimitives(context, scores),
    // Image de la note, centrée dans sa zone, à sa taille finale (largeur de la zone).
    // Sélectionnable : l'éditeur change l'image Rating_<n> du skin (type « rating »), et X, Y,
    // W, H de la zone : l'éditable garde les valeurs du thème, pas le carré dessiné.
    ...(picture.w > 0 && picture.h > 0
      ? staticPrimitives({
          ...picture,
          section: RATING_PICTURE_SECTION,
          texture: `Rating_${rating.index}`,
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
        )
      : []),
    // DrawFG : statiques (thème, joueur 1, cases des scores, avatar), puis textes.
    ...statics('ScoreStatic'),
    ...statics('ScorePlayer1Static'),
    ...optionalStatic('ScoreStaticBoxLightest1'),
    ...optionalStatic('ScoreStaticBoxLight1'),
    ...optionalStatic('ScoreStaticBoxDark1'),
    // Avatar : image du joueur fournie par le jeu (ici celle « sans avatar » du skin) ;
    // sélectionnable pour X, Y, W, H et Alpha seulement (type « avatar »).
    ...(avatar.w > 0
      ? staticPrimitives({
          ...avatar,
          section: 'ScorePlayer1Avatar',
          texture: 'NoAvatar_P1',
          type: 'transparent',
          color: [1, 1, 1],
        }).map((primitive) =>
          primitive.kind === 'image' && primitive.editable
            ? {
                ...primitive,
                editable: { ...primitive.editable, kind: /** @type {const} */ ('avatar') },
              }
            : primitive,
        )
      : []),
    ...texts('ScoreText'),
    ...text('ScoreTextArtist', 'Indochine'),
    ...text('ScoreTextTitle', "L'aventurier"),
    ...text('ScoreTextArtistTitle', SAMPLE_ARTIST_TITLE),
    ...texts('ScorePlayer1Text'),
    ...text('ScoreTextName1', SAMPLE_PLAYER),
    ...text('ScoreTextScore1', context.translate(rating.text)),
    ...text('ScoreTextNotes1'),
    ...text('ScoreTextNotesScore1', String(scores.notes)),
    ...text('ScoreTextLineBonus1'),
    ...text('ScoreTextLineBonusScore1', String(scores.line)),
    ...text('ScoreTextGoldenNotes1'),
    ...text('ScoreTextGoldenNotesScore1', String(scores.golden)),
    ...text('ScoreTextTotal1'),
    ...text('ScoreTextTotalScore1', String(total)),
  ];
}
