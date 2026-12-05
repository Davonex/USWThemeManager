// @ts-check
/**
 * Fenêtre « Recherche » (TScreenSongJumpto, touche J), par-dessus le choix des chansons :
 * 1. l'écran des chansons ; 2. le voile [SongJumptoBackground] ;
 * 3. statiques, textes ([SongJumptoTextFound] d'abord, puis [SongJumptoText…]), le champ de
 *    saisie (vide à l'ouverture), puis la liste « Tout / Titre / Artiste… »
 *    ([SongJumptoSelectSlideType], un seul choix affiché, flèches).
 * @module parsers/screens/searchPopup
 */
import { staticPrimitives, textPrimitives } from '../drawList.js';
import { numberedSections, readStatic, readText } from '../menuElements.js';
import { readInherited, readInheritedBoolean, readInheritedInteger } from '../sectionResolver.js';
import { backdropPrimitives, underlying } from './quitPopup.js';
import { buildSongScene } from './songScreen.js';

/** Statique qui porte l'image de fond de la fenêtre. */
export const SEARCH_DIALOG_SECTION = 'SongJumptoStatic1';
/** Taille des flèches quand le thème ne la donne pas (image d'USDX : 20 × 40). */
const DEFAULT_ARROW = Object.freeze({ w: 20, h: 40 });

/**
 * Couleur nommée du thème (blanc si absente).
 * @param {import('../menuElements.js').ThemeContext} context
 * @param {string} name
 * @returns {[number, number, number]}
 */
function named(context, name) {
  const color = context.colors.get(name);
  return color ? [color.r, color.g, color.b] : [1, 1, 1];
}

/**
 * Liste de choix à un seul élément (TSelectSlide, OneItemOnly) : premier choix « Tout »
 * centré dans la zone, flèche gauche invisible (pas de choix avant), flèche droite visible.
 * La taille du texte vient de `TextSize` (30 par défaut) ; la clé `Size` est ignorée.
 * @param {import('../menuElements.js').ThemeContext} context
 * @returns {import('../drawList.js').Primitive[]}
 */
function selectSlidePrimitives(context) {
  const name = 'SongJumptoSelectSlideType';
  const list = context.resolver.sectionList(name);
  if (list.length === 0) return [];
  const x = readInheritedInteger(list, 'X', 0);
  const y = readInheritedInteger(list, 'Y', 0);
  const w = readInheritedInteger(list, 'W', 0);
  const h = readInheritedInteger(list, 'H', 0);
  const zoneX = x + w + readInheritedInteger(list, 'SkipX', 0);
  const zoneW = readInheritedInteger(list, 'SBGW', 400);
  const size = readInheritedInteger(list, 'TextSize', 30);
  const arrow = {
    w: readInheritedInteger(list, 'ArrowW', 0) || DEFAULT_ARROW.w,
    h: readInheritedInteger(list, 'ArrowH', 0) || DEFAULT_ARROW.h,
  };
  // Non sélectionnée à l'ouverture (le champ de saisie l'est) : couleur STDColor.
  const textColor = named(context, readInherited(list, 'STDColor'));
  /** @type {import('../drawList.js').Primitive[]} */
  const primitives = [];
  if (readInheritedBoolean(list, 'ShowArrows', false)) {
    primitives.push({
      kind: 'image',
      texture: 'Select_ArrowRight',
      type: 'transparent',
      x: zoneX + zoneW - arrow.w,
      y: y + (h - arrow.h) / 2,
      w: arrow.w,
      h: arrow.h,
      color: [1, 1, 1],
      alpha: 1,
      crop: [0, 0, 1, 1],
      reflection: null,
    });
  }
  primitives.push({
    kind: 'text',
    section: null,
    colorName: '',
    text: context.translate('SONG_JUMPTO_TYPE1'),
    x: zoneX + zoneW / 2,
    y: y + (h - size) / 2,
    size,
    font: 0,
    style: 0,
    align: 1,
    color: textColor,
    alpha: 1,
    reflection: null,
  });
  return primitives;
}

/**
 * @param {import('../menuElements.js').ThemeContext} context
 * @returns {import('../drawList.js').Primitive[]}
 */
export function buildSearchPopupScene(context) {
  return [
    ...underlying(buildSongScene(context)),
    ...backdropPrimitives(context, 'SongJumptoBackground'),
    ...numberedSections(context.resolver, 'SongJumptoStatic').flatMap((name) =>
      staticPrimitives(readStatic(context, name)),
    ),
    // Message affiché à l'ouverture (OnShow) : « Aucune chanson trouvée ».
    ...textPrimitives(
      readText(context, 'SongJumptoTextFound', context.translate('SONG_JUMPTO_NOSONGSFOUND')),
    ),
    ...numberedSections(context.resolver, 'SongJumptoText').flatMap((name) =>
      textPrimitives(readText(context, name)),
    ),
    ...selectSlidePrimitives(context),
  ];
}
