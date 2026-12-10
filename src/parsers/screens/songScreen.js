// @ts-check
/**
 * Choix des chansons (UScreenSong.pas), affichage « Roulette » (réglage par défaut du jeu),
 * avec une chanson d'exemple sélectionnée. Ordre de dessin de TScreenSong.Draw :
 * fond, pochettes (boutons, dans l'ordre des chansons), statiques, textes.
 * Les sections du thème sont préfixées par le mode : « SongRoulette… ».
 * @module parsers/screens/songScreen
 */
import { buttonPrimitives, staticPrimitives, textPrimitives } from '../drawList.js';
import { numberedSections, readStatic, readText } from '../menuElements.js';
import { readInherited, readInheritedBoolean, readInheritedInteger } from '../sectionResolver.js';

/** Préfixe des sections pour l'affichage Roulette. */
export const SONG_PREFIX = 'SongRoulette';

/**
 * Chanson d'exemple. Pas de pochette : le jeu prend alors la texture « SongCover » du skin.
 * Vidéo et medley présents, pour montrer leurs icônes.
 */
export const SAMPLE_SONG = Object.freeze({
  artist: 'Indochine',
  title: "L'aventurier",
  year: '1982',
  number: '42/250',
  hasVideo: true,
  hasMedley: true,
});

/** Pochettes visibles autour de la chanson sélectionnée (SetRouletteScroll : |Pos| < 2,5). */
const ROULETTE_POSITIONS = Object.freeze([-2, -1, 0, 1, 2]);

/**
 * Pochette (bouton créé par GenerateThumbnails : blanc, 50 % non sélectionnée).
 * @param {{ x: number, y: number, w: number, h: number }} box
 * @param {boolean} reflection
 * @param {number} deselectReflectionSpacing
 * @returns {import('../menuElements.js').ThemeButton}
 */
function coverButton(box, reflection, deselectReflectionSpacing) {
  return {
    section: '',
    visible: true,
    texture: 'SongCover',
    colorName: '',
    dColorName: '',
    type: 'plain',
    ...box,
    selectW: box.w,
    selectH: box.h,
    color: [1, 1, 1],
    dColor: [1, 1, 1],
    int: 1,
    dInt: 0.5,
    reflection,
    reflectionSpacing: 15,
    deselectReflectionSpacing,
    fade: false,
    fadeText: false,
    fadeTexture: '',
    fadeTexturePosition: 0,
    parent: 0,
    texts: [],
  };
}

/**
 * Pochettes de la roulette, positions de TScreenSong.SetRouletteScroll (écran 4/3 : pas de
 * correction de largeur). Dessinées dans l'ordre des chansons : de gauche à droite.
 * @param {import('../menuElements.js').ThemeContext} context
 * @returns {import('../drawList.js').Primitive[]}
 */
function rouletteCovers(context) {
  const list = context.resolver.sectionList(`${SONG_PREFIX}Cover`);
  const cover = {
    x: readInheritedInteger(list, 'X', 300),
    y: readInheritedInteger(list, 'Y', 190),
    w: readInheritedInteger(list, 'W', 300),
    h: readInheritedInteger(list, 'H', 200),
  };
  const reflections = readInheritedBoolean(list, 'Reflections', false);
  return ROULETTE_POSITIONS.flatMap((pos) => {
    const angle = (Math.PI * pos) / 5;
    const h = Math.abs(cover.h * Math.cos(angle * 0.8));
    const w = Math.abs(cover.w * Math.cos(angle * 0.8));
    const padding = (w - cover.w) / 2;
    const shift = Math.sin(angle * 1.3) * 0.9 * 1.6;
    const box = {
      x: cover.x + cover.w * shift - padding,
      y: cover.y + (cover.h - Math.abs(cover.h * Math.cos(angle))) * 0.5,
      w,
      h,
    };
    return buttonPrimitives(coverButton(box, reflections, (15 * h) / cover.h), pos === 0);
  });
}

/**
 * Statique d'une section unique, s'il existe une image.
 * @param {import('../menuElements.js').ThemeContext} context
 * @param {string} name
 */
const optionalStatic = (context, name) =>
  readInherited(context.resolver.sectionList(name), 'Tex')
    ? staticPrimitives(readStatic(context, name))
    : [];

/**
 * @param {import('../menuElements.js').ThemeContext} context
 * @returns {import('../drawList.js').Primitive[]}
 */
export function buildSongScene(context) {
  const p = SONG_PREFIX;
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
  const text = (name, value) => textPrimitives(readText(context, name, value));

  return [
    ...rouletteCovers(context),
    // Statiques : ceux du thème, puis (TScreenSong.Create) icônes de la chanson, puis ceux du
    // mode normal (hors fête). Catégorie, jokers, duos et medley sont cachés ici.
    ...statics(`${p}Static`),
    ...(SAMPLE_SONG.hasVideo ? optionalStatic(context, `${p}VideoIcon`) : []),
    ...(SAMPLE_SONG.hasMedley ? optionalStatic(context, `${p}MedleyIcon`) : []),
    ...statics(`${p}StaticNonParty`),
    // Textes : ceux du thème, chanson sélectionnée, catégorie (texte du thème quand les
    // onglets sont désactivés), puis ceux du mode normal. Scores cachés (pas encore chantée).
    ...texts(`${p}Text`),
    ...text(`${p}TextArtist`, SAMPLE_SONG.artist),
    ...text(`${p}TextTitle`, SAMPLE_SONG.title),
    ...text(`${p}TextNumber`, SAMPLE_SONG.number),
    ...text(`${p}TextYear`, SAMPLE_SONG.year),
    ...text(`${p}TextCat`),
    ...texts(`${p}TextNonParty`),
  ];
}
