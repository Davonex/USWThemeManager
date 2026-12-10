// @ts-check
/**
 * Table des couleurs nommées d'un thème, comme LoadColors d'USDX (UThemes.pas) :
 * 1. la section [Colors] du thème (ou, si elle est absente, celle de son BaseTheme) ;
 * 2. puis ColorDark, ColorLight et ColorLightest, calculées à partir de la teinte choisie
 *    (GetSystemColor, puis racine carrée de chaque composante, ColorSqrt).
 * Les noms sont sensibles à la casse ; un nom défini deux fois prend la DERNIÈRE valeur
 * (ColorExists parcourt toute la liste) : [Colors] ne peut donc pas remplacer ColorDark…
 * 3. puis les couleurs des joueurs P1Dark / P1Light / P1Lightest … P6 (LoadPlayersColors),
 *    avec les couleurs par défaut du jeu (joueur 1 bleu, 2 jaune, 3 vert, 4 rouge, 5 orange,
 *    6 rose).
 * @module parsers/colorTable
 */
import { sectionEntries } from './iniFile.js';
import { SKIN_COLOR_NAMES } from './skinFile.js';
import { themeWarning } from './themeWarning.js';

/**
 * Couleur RVB, composantes de 0 à 1 (comme TRGB dans USDX).
 * @typedef {{ r: number, g: number, b: number }} Rgb
 */

const MAX_COMPONENT = 255;
const RGB_PATTERN = /^(\d+)\s+(\d+)\s+(\d+)$/;

/** Teintes de GetSystemColor, en 0-255, dans l'ordre de SKIN_COLOR_NAMES. */
const SYSTEM_COLORS = Object.freeze({
  Blue: [71, 175, 247],
  Green: [63, 191, 63],
  Pink: [255, 175, 247],
  Red: [247, 71, 71],
  Violet: [212, 71, 247],
  Orange: [247, 144, 71],
  Yellow: [230, 230, 95],
  Brown: [192, 127, 31],
  Black: [0, 0, 0],
});

/**
 * Couleurs par défaut des joueurs 1 à 6 (DefaultPlayerColors), foncée (GetPlayerColor) et
 * claire (GetPlayerLightColor), en 0-255.
 */
const PLAYER_COLORS = Object.freeze([
  { dark: [5, 153, 204], light: [145, 215, 240] }, // bleu
  { dark: [255, 255, 0], light: [255, 246, 143] }, // jaune
  { dark: [0, 190, 0], light: [152, 250, 153] }, // vert
  { dark: [230, 0, 0], light: [245, 162, 162] }, // rouge
  { dark: [255, 127, 0], light: [255, 204, 156] }, // orange
  { dark: [255, 110, 180], light: [255, 192, 205] }, // rose
]);

/**
 * @param {number} r
 * @param {number} g
 * @param {number} b
 * @returns {Rgb}
 */
const fromBytes = (r, g, b) => ({
  r: r / MAX_COMPONENT,
  g: g / MAX_COMPONENT,
  b: b / MAX_COMPONENT,
});

/**
 * Éclaircit une couleur comme ColorSqrt.
 * @param {Rgb} color
 * @returns {Rgb}
 */
export function colorSqrt({ r, g, b }) {
  return { r: Math.sqrt(r), g: Math.sqrt(g), b: Math.sqrt(b) };
}

/**
 * Teinte d'interface (GetSystemColor) ; un index inconnu donne Blue, comme dans USDX.
 * @param {number} index  Index dans SKIN_COLOR_NAMES.
 * @returns {Rgb}
 */
export function systemColor(index) {
  const name = /** @type {keyof typeof SYSTEM_COLORS} */ (SKIN_COLOR_NAMES[index] ?? 'Blue');
  const [r, g, b] = SYSTEM_COLORS[name];
  return fromBytes(r, g, b);
}

/**
 * Couleur en 0-255 arrondi, pour l'affichage et le dessin.
 * @param {Rgb} color
 * @returns {[number, number, number]}
 */
export function toBytes({ r, g, b }) {
  const byte = (/** @type {number} */ value) => Math.round(value * MAX_COMPONENT);
  return [byte(r), byte(g), byte(b)];
}

/**
 * @typedef {object} ColorTable
 * @property {Map<string, Rgb>} colors  Nom exact → couleur.
 * @property {import('./themeWarning.js').ThemeWarning[]} warnings
 */

/**
 * Couleurs calculées par le jeu (teinte du skin, couleurs des joueurs) : jamais lues dans
 * [Colors], elles ne font partie d'aucun jeu de couleurs.
 */
export const COMPUTED_COLOR_NAMES = Object.freeze([
  'ColorDark',
  'ColorLight',
  'ColorLightest',
  ...PLAYER_COLORS.flatMap((_, index) =>
    ['Dark', 'Light', 'Lightest'].map((shade) => `P${index + 1}${shade}`),
  ),
]);

/**
 * @param {import('./iniFile.js').IniFile} colorsIni  Fichier qui porte la section [Colors]
 *   (voir SectionResolver.fileFor).
 * @param {number} skinColor  Index de la teinte choisie (SKIN_COLOR_NAMES).
 * @returns {ColorTable}
 */
export function buildColorTable(colorsIni, skinColor) {
  /** @type {Map<string, Rgb>} */
  const colors = new Map();
  const warnings = [];

  for (const { key, value } of sectionEntries(colorsIni, 'Colors')) {
    const match = RGB_PATTERN.exec(value);
    const bytes = match ? match.slice(1).map(Number) : [];
    if (bytes.length !== 3 || bytes.some((byte) => byte > MAX_COMPONENT)) {
      warnings.push(themeWarning('INVALID_COLOR', 'Invalid color value', { color: key, value }));
      continue;
    }
    colors.set(key, fromBytes(bytes[0], bytes[1], bytes[2]));
  }

  const dark = systemColor(skinColor);
  const light = colorSqrt(dark);
  colors.set('ColorDark', dark);
  colors.set('ColorLight', light);
  colors.set('ColorLightest', colorSqrt(light));

  PLAYER_COLORS.forEach(({ dark: [dr, dg, db], light: [lr, lg, lb] }, index) => {
    const playerLight = fromBytes(lr, lg, lb);
    colors.set(`P${index + 1}Dark`, fromBytes(dr, dg, db));
    colors.set(`P${index + 1}Light`, playerLight);
    colors.set(`P${index + 1}Lightest`, colorSqrt(playerLight));
  });

  return { colors, warnings };
}
