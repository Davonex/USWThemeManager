// @ts-check
/**
 * Traitement des pixels d'une texture, comme USDX au chargement et au dessin :
 * - « plain » : l'alpha est ignoré (pixels opaques) ;
 * - « colorized » : la teinte (hue) de chaque pixel est remplacée par celle de la couleur,
 *   saturation et luminosité conservées ; couleur grise → niveaux de gris (ColorizeImage) ;
 * - sinon (« transparent », « plain ») : l'image est multipliée par la couleur.
 * Fonctions pures (pas de DOM), testables sous Node.
 * @module texturePixels
 */

const MAX = 255;
/** Coefficients de luminance utilisés par USDX pour les niveaux de gris. */
const GREY_WEIGHTS = Object.freeze([0.299, 0.587, 0.114]);

/**
 * Teinte d'une couleur RVB (0 à 255), de 0 à 6 (secteurs de 60°).
 * @param {number} r
 * @param {number} g
 * @param {number} b
 * @returns {number}
 */
export function hueOf(r, g, b) {
  const max = Math.max(r, g, b);
  const delta = max - Math.min(r, g, b);
  if (delta === 0) return 0;
  let hue;
  if (max === r) hue = (g - b) / delta;
  else if (max === g) hue = 2 + (b - r) / delta;
  else hue = 4 + (r - g) / delta;
  return hue < 0 ? hue + 6 : hue;
}

/**
 * Couleur RVB (0 à 255) à partir d'une teinte (0 à 6), saturation et valeur (0 à 1).
 * @param {number} hue
 * @param {number} saturation
 * @param {number} value
 * @returns {[number, number, number]}
 */
export function hsvToRgb(hue, saturation, value) {
  const sector = Math.floor(hue) % 6;
  const f = hue - Math.floor(hue);
  const v = value * MAX;
  const p = v * (1 - saturation);
  const q = v * (1 - saturation * f);
  const t = v * (1 - saturation * (1 - f));
  const table = [
    [v, t, p],
    [q, v, p],
    [p, v, t],
    [p, q, v],
    [t, p, v],
    [v, p, q],
  ];
  const [r, g, b] = table[sector];
  return [Math.round(r), Math.round(g), Math.round(b)];
}

/**
 * Modifie les pixels RVBA sur place.
 * @param {Uint8ClampedArray} data  Pixels RVBA (ImageData.data).
 * @param {'plain' | 'transparent' | 'colorized'} type
 * @param {[number, number, number]} color  Couleur de 0 à 1.
 */
export function processPixels(data, type, color) {
  const [cr, cg, cb] = color.map((c) => Math.round(Math.min(1, Math.max(0, c)) * MAX));
  if (type === 'colorized') {
    colorize(data, cr, cg, cb);
  } else {
    for (let i = 0; i < data.length; i += 4) {
      data[i] = (data[i] * cr) / MAX;
      data[i + 1] = (data[i + 1] * cg) / MAX;
      data[i + 2] = (data[i + 2] * cb) / MAX;
    }
  }
  if (type === 'plain') {
    for (let i = 3; i < data.length; i += 4) data[i] = MAX;
  }
}

/**
 * @param {Uint8ClampedArray} data
 * @param {number} cr
 * @param {number} cg
 * @param {number} cb
 */
function colorize(data, cr, cg, cb) {
  if (cr === cg && cg === cb) {
    for (let i = 0; i < data.length; i += 4) {
      const grey = Math.round(
        GREY_WEIGHTS[0] * data[i] + GREY_WEIGHTS[1] * data[i + 1] + GREY_WEIGHTS[2] * data[i + 2],
      );
      data[i] = grey;
      data[i + 1] = grey;
      data[i + 2] = grey;
    }
    return;
  }
  const hue = hueOf(cr, cg, cb);
  for (let i = 0; i < data.length; i += 4) {
    const max = Math.max(data[i], data[i + 1], data[i + 2]);
    if (max === 0) continue;
    const saturation = (max - Math.min(data[i], data[i + 1], data[i + 2])) / max;
    const [r, g, b] = hsvToRgb(hue, saturation, max / MAX);
    data[i] = r;
    data[i + 1] = g;
    data[i + 2] = b;
  }
}
