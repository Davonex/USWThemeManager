// @ts-check
/**
 * Écran de chant (UScreenSingView.Draw), un joueur, avec une ligne d'exemple en cours :
 * 1. fond ; 2. statiques et textes (DrawFG) ; 3. barre de progression (DrawInfoLyricBar) ;
 * 4. paroles puis notes (UDraw.SingDraw) ; 5. score et barre de note (TSingScores.Draw).
 * Joueur 1 en bleu (couleur par défaut du jeu), difficulté moyenne.
 * @module parsers/screens/singScreen
 */
import { staticPrimitives, textPrimitives } from '../drawList.js';
import { numberedSections, readStatic, readText } from '../menuElements.js';
import { readInheritedInteger } from '../sectionResolver.js';

/** Couleur du joueur 1 par défaut (GetPlayerColor(1) : bleu). */
const PLAYER_COLOR = /** @type {[number, number, number]} */ ([5 / 255, 153 / 255, 204 / 255]);
/** Paroles : mot chanté (couleur du joueur), ligne en cours (blanc), ligne suivante (gris). */
const LYRIC_SUNG = PLAYER_COLOR;
const LYRIC_CURRENT = /** @type {[number, number, number]} */ ([1, 1, 1]);
const LYRIC_NEXT = /** @type {[number, number, number]} */ ([0.6, 0.6, 0.6]);
/** Style des paroles par défaut (Ini.LyricsStyle = 2 : contour). */
const LYRIC_STYLE = 2;

/** Zone des notes (UDraw.SingDraw, 1 joueur). */
const NOTES_LEFT = 20 + 20;
const NOTES_RIGHT = 780 - 20;
const NOTES_BOTTOM = 430; // Skin_P2_NotesB
const LINES_TOP = NOTES_BOTTOM - 105;
const LINE_SPACING = 15;
/** Difficulté moyenne : demi-hauteur et largeur des bouts de note. */
const NOTE_H = 8;
const NOTE_W = 4;

/**
 * Ligne d'exemple (paroles inventées) : début et durée en temps, hauteur relative.
 * Les 3 premières syllabes sont chantées.
 */
export const SAMPLE_LINE = Object.freeze([
  { start: 0, duration: 3, tone: 2, text: 'La ' },
  { start: 4, duration: 3, tone: 4, text: 'la ' },
  { start: 8, duration: 4, tone: 5, text: 'la, ' },
  { start: 13, duration: 3, tone: 7, text: 'chan' },
  { start: 16, duration: 2, tone: 6, text: 'te a' },
  { start: 19, duration: 3, tone: 4, text: 'vec ' },
  { start: 23, duration: 7, tone: 2, text: 'moi' },
]);
const SUNG_NOTES = 3;
export const SAMPLE_NEXT_LINE = 'Sous les étoiles ce soir';
const SAMPLE_PLAYER = 'Joueur 1';
const SAMPLE_SCORE = '02350';
const SAMPLE_TIME = '01:23';
/** Avancement dans la chanson et note de la ligne (barre de note) pour l'exemple. */
const SAMPLE_PROGRESS = 0.35;
const SAMPLE_RATING = 0.65;

/**
 * Image d'un morceau de note (texture du skin teintée à la couleur du joueur).
 * @param {string} texture
 * @param {{ x: number, y: number, w: number, h: number }} box
 * @param {number} [alpha]
 * @returns {import('../drawList.js').Primitive}
 */
const notePart = (texture, box, alpha = 1) => ({
  kind: 'image',
  texture,
  type: 'colorized',
  ...box,
  color: PLAYER_COLOR,
  alpha,
  crop: [0, 0, 1, 1],
  reflection: null,
});

/**
 * Note en trois morceaux (gauche, milieu étiré, droite), comme SingDrawLine.
 * @param {string} prefix  « NotePlain », « NoteBG » ou « Gray ».
 * @param {number} left  Bord gauche du morceau gauche.
 * @param {number} midRight  Fin du morceau du milieu.
 * @param {number} endW  Largeur des bouts.
 * @param {number} top
 * @param {number} height
 * @param {number} [alpha]
 */
function threeParts(prefix, left, midRight, endW, top, height, alpha = 1) {
  const midLeft = left + endW;
  const right = Math.max(midRight, midLeft);
  return [
    notePart(`${prefix}Left`, { x: left, y: top, w: endW, h: height }, alpha),
    notePart(`${prefix}Mid`, { x: midLeft, y: top, w: right - midLeft, h: height }, alpha),
    notePart(`${prefix}Right`, { x: right, y: top, w: endW, h: height }, alpha),
  ];
}

/**
 * Lignes de portée, halo, notes à chanter et notes chantées (UDraw.SingDraw, 1 joueur).
 * @returns {import('../drawList.js').Primitive[]}
 */
function notePrimitives() {
  const first = SAMPLE_LINE[0].start;
  const last = SAMPLE_LINE[SAMPLE_LINE.length - 1];
  const scale = (NOTES_RIGHT - NOTES_LEFT) / (last.start + last.duration - first);
  const toneY = (/** @type {number} */ tone) => NOTES_BOTTOM - (tone * LINE_SPACING) / 2;
  /** @type {import('../drawList.js').Primitive[]} */
  const lines = Array.from({ length: 10 }, (_, index) => ({
    kind: 'rect',
    x: 20,
    y: LINES_TOP + index * LINE_SPACING - 0.5,
    w: 760,
    h: 1,
    color: [0.5, 0.5, 0.5],
    alpha: 0.4,
  }));
  const glow = SAMPLE_LINE.flatMap((note) => {
    const w = NOTE_W * 2 + 2;
    const h = NOTE_H * 1.5 + 3.5;
    const right = (note.start - first) * scale + NOTES_LEFT + 0.5 + 4;
    const midRight = (note.start + note.duration - first) * scale + NOTES_LEFT - 0.5 - 4;
    // Le halo pulse avec la musique : valeur moyenne.
    return threeParts('NoteBG', right - w, midRight, w, toneY(note.tone) - h, 2 * h, 0.6);
  });
  const plain = SAMPLE_LINE.flatMap((note) => {
    const left = (note.start - first) * scale + NOTES_LEFT + 0.5;
    const midRight = (note.start + note.duration - first) * scale + NOTES_LEFT - NOTE_W - 0.5;
    return threeParts('NotePlain', left, midRight, NOTE_W, toneY(note.tone) - NOTE_H, 2 * NOTE_H);
  });
  const sung = SAMPLE_LINE.slice(0, SUNG_NOTES).flatMap((note) => {
    const left = (note.start - first) * scale + NOTES_LEFT + 0.5;
    const midRight = (note.start + note.duration - first) * scale + NOTES_LEFT - NOTE_W - 0.5;
    return threeParts('Gray', left, midRight, NOTE_W, toneY(note.tone) - NOTE_H, 2 * NOTE_H);
  });
  return [...lines, ...glow, ...plain, ...sung];
}

/**
 * Deux lignes de paroles centrées dans leurs barres ([SingLyricsUpperBar] / [LowerBar]).
 * La taille vaut 90 % de la hauteur de la barre, réduite si la ligne est trop large.
 * @param {import('../menuElements.js').ThemeContext} context
 * @returns {import('../drawList.js').Primitive[]}
 */
function lyricPrimitives(context) {
  /** @param {string} name @param {number} y @param {number} h */
  const bar = (name, y, h) => {
    const list = context.resolver.sectionList(name);
    return {
      x: readInheritedInteger(list, 'X', 80),
      y: readInheritedInteger(list, 'Y', y),
      w: readInheritedInteger(list, 'W', 640),
      h: readInheritedInteger(list, 'H', h),
    };
  };
  return sampleLyricPrimitives(
    bar('SingLyricsUpperBar', 493, 41),
    bar('SingLyricsLowerBar', 535, 41),
  );
}

/**
 * Paroles d'exemple dans deux barres : ligne en cours en haut (chanté / à chanter), ligne
 * suivante en bas. Aussi utilisées par le Jukebox (barres fixées par le code du jeu).
 * @param {{ x: number, y: number, w: number, h: number }} upper
 * @param {{ x: number, y: number, w: number, h: number }} lower
 * @returns {import('../drawList.js').Primitive[]}
 */
export function sampleLyricPrimitives(upper, lower) {
  const lyric = (
    /** @type {typeof upper} */ area,
    /** @type {{ text: string, color: [number, number, number] }[]} */ parts,
  ) => ({
    kind: /** @type {const} */ ('lyric'),
    ...area,
    // Taille demandée : 90 % de la hauteur de la barre du haut (les deux barres sont égales).
    size: upper.h * 0.9,
    font: 0,
    style: LYRIC_STYLE,
    parts,
  });
  return [
    lyric(upper, [
      {
        text: SAMPLE_LINE.slice(0, SUNG_NOTES)
          .map((n) => n.text)
          .join(''),
        color: LYRIC_SUNG,
      },
      {
        text: SAMPLE_LINE.slice(SUNG_NOTES)
          .map((n) => n.text)
          .join(''),
        color: LYRIC_CURRENT,
      },
    ]),
    lyric(lower, [{ text: SAMPLE_NEXT_LINE, color: LYRIC_NEXT }]),
  ];
}

/**
 * Barre de progression ([SingTimeProgress]) : une case par ligne de la chanson (couleur du
 * joueur, 60 %), puis l'avancement (couleur de la section).
 * @param {import('../menuElements.js').ThemeContext} context
 * @returns {import('../drawList.js').Primitive[]}
 */
function progressPrimitives(context) {
  const list = context.resolver.sectionList('SingTimeProgress');
  const area = {
    x: readInheritedInteger(list, 'X', 0),
    y: readInheritedInteger(list, 'Y', 0),
    w: readInheritedInteger(list, 'W', 0),
    h: readInheritedInteger(list, 'H', 0),
  };
  if (area.w <= 0 || area.h <= 0) return [];
  // Couleur de la section (Color nommée, sinon ColR/ColG/ColB).
  const { color } = readStatic(context, 'SingTimeProgress');
  /** @type {import('../drawList.js').Primitive[]} */
  const sentences = Array.from({ length: 16 }, (_, index) => ({
    kind: 'rect',
    x: area.x + ((index + 0.3) / 16) * area.w,
    y: area.y,
    w: (0.6 / 16) * area.w,
    h: area.h,
    color: PLAYER_COLOR,
    alpha: 0.6,
  }));
  return [
    ...sentences,
    {
      kind: 'rect',
      ...area,
      w: area.w * SAMPLE_PROGRESS,
      color,
      alpha: 1,
    },
  ];
}

/**
 * Score et barre de note du joueur 1 ([SingP1Static2], [SingP1TextScore], [SingP1SingBar]).
 * @param {import('../menuElements.js').ThemeContext} context
 * @returns {import('../drawList.js').Primitive[]}
 */
function scorePrimitives(context) {
  const background = readStatic(context, 'SingP1Static2');
  const score = readText(context, 'SingP1TextScore', SAMPLE_SCORE);
  const barList = context.resolver.sectionList('SingP1SingBar');
  const bar = {
    x: readInheritedInteger(barList, 'X', 0),
    y: readInheritedInteger(barList, 'Y', 0),
    w: readInheritedInteger(barList, 'W', 0),
    h: readInheritedInteger(barList, 'H', 0),
  };
  /** @param {string} texture @param {number} w @param {[number, number, number]} color @param {number} alpha */
  const barPart = (texture, w, color, alpha) => ({
    kind: /** @type {const} */ ('image'),
    texture,
    type: /** @type {const} */ ('plain'),
    ...bar,
    w,
    color,
    alpha,
    crop: /** @type {[number, number, number, number]} */ ([0, 0, 1, 1]),
    reflection: null,
  });
  // Couleur de la barre selon la note : vert au-delà de 0,77, jaune-vert entre 0,57 et 0,77.
  const ratingColor = /** @type {[number, number, number]} */ (
    SAMPLE_RATING > 0.77 ? [0, 1, 0] : [1 - (SAMPLE_RATING - 0.57) * 5, 1, 0]
  );
  return [
    // Fond du score : texture ScoreBG teintée à la couleur du joueur (position du thème).
    ...staticPrimitives({
      ...background,
      section: '',
      texture: 'ScoreBG',
      type: 'colorized',
      color: PLAYER_COLOR,
    }),
    // Score : toujours blanc, sans reflet (TSingScores.DrawScore).
    ...textPrimitives({
      ...score,
      color: [1, 1, 1],
      colorName: '',
      align: 0,
      reflection: false,
      w: 0,
      h: 0,
    }),
    ...(bar.w > 0
      ? [
          barPart('SingBarBack', bar.w, [1, 1, 1], 0.8),
          barPart('SingBarBar', bar.w * SAMPLE_RATING, ratingColor, 1),
          barPart('SingBarFront', bar.w, [1, 1, 1], 0.6),
        ]
      : []),
  ];
}

/**
 * @param {import('../menuElements.js').ThemeContext} context
 * @returns {import('../drawList.js').Primitive[]}
 */
export function buildSingScene(context) {
  const avatarFrame = readStatic(context, 'SingP1Static');
  const avatar = readStatic(context, 'SingP1Avatar');
  return [
    // DrawFG : statiques (thème, barre des paroles, barre du temps, cadre de l'avatar teinté à
    // la couleur du joueur, avatar par défaut), puis textes.
    ...numberedSections(context.resolver, 'SingStatic').flatMap((name) =>
      staticPrimitives(readStatic(context, name)),
    ),
    ...staticPrimitives(readStatic(context, 'SingLyricsBar')),
    ...staticPrimitives(readStatic(context, 'SingTimeBar')),
    ...staticPrimitives({ ...avatarFrame, section: '', color: PLAYER_COLOR }),
    ...(avatar.w > 0
      ? staticPrimitives({
          ...avatar,
          section: '',
          texture: 'NoAvatar_P1',
          type: 'transparent',
          color: [1, 1, 1],
        })
      : []),
    ...numberedSections(context.resolver, 'SingText').flatMap((name) =>
      textPrimitives(readText(context, name)),
    ),
    ...textPrimitives(readText(context, 'SingTimeLabelText')),
    ...textPrimitives(readText(context, 'SingTimeText', SAMPLE_TIME)),
    ...textPrimitives(readText(context, 'SingP1Text', SAMPLE_PLAYER)),
    ...progressPrimitives(context),
    ...lyricPrimitives(context),
    ...notePrimitives(),
    ...scorePrimitives(context),
  ];
}
