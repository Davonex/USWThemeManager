// @ts-check
/**
 * Vraies polices du jeu dans l'aperçu : chaque couple (police, style) est chargé à la
 * demande depuis /api/fonts/<index>/<style> (le fichier déclaré dans fonts.ini), avec ses
 * métriques (taille USDX = ascendante + descendante). Si le fichier manque ou ne se charge
 * pas, l'aperçu garde la police intégrée (Noto Sans).
 * @module fontRegistry
 */

/**
 * @typedef {object} FontStyleInfo
 * @property {number} unitsPerEm
 * @property {number} ascender
 * @property {number} descender
 * @property {number} outline  Épaisseur du contour (rapport à la taille), 0 sans contour.
 */

/**
 * @typedef {object} FontSpec
 * @property {string} family  Nom CSS de la police chargée.
 * @property {FontStyleInfo} metrics
 */

/** @type {{ name: string, styles: (FontStyleInfo | null)[] }[]} */
let fonts = [];
/** Change à chaque nouvelle liste : les polices sont rechargées (fichiers importés…). */
let generation = 0;
/** @type {Map<string, Promise<boolean>>} */
const loading = new Map();
/** @type {Set<string>} */
const ready = new Set();

/** @param {number} font @param {number} style */
const familyName = (font, style) => `USDX-${generation}-F${font}-S${style}`;

/**
 * Nouvelle liste des polices du jeu (GET /api/fonts).
 * @param {{ name: string, styles: (FontStyleInfo | null)[] }[]} list
 */
export function setGameFonts(list) {
  fonts = list;
  generation += 1;
  loading.clear();
  ready.clear();
}

/**
 * Police chargée pour ce texte, ou null (police intégrée).
 * @param {number} font
 * @param {number} style
 * @returns {FontSpec | null}
 */
export function fontSpec(font, style) {
  const metrics = fonts[font]?.styles[style];
  const family = familyName(font, style);
  return metrics && ready.has(family) ? { family, metrics } : null;
}

/**
 * Charge les polices utilisées par une scène (sans erreur : une police qui ne se charge pas
 * reste dessinée avec la police intégrée).
 * @param {{ font: number, style: number }[]} uses
 */
export async function loadFonts(uses) {
  await Promise.all(
    uses.map(({ font, style }) => {
      if (!fonts[font]?.styles[style]) return Promise.resolve(false);
      const family = familyName(font, style);
      let promise = loading.get(family);
      if (!promise) {
        const face = new FontFace(family, `url(/api/fonts/${font}/${style}?v=${generation})`);
        promise = face
          .load()
          .then((loaded) => {
            document.fonts.add(loaded);
            ready.add(family);
            return true;
          })
          .catch(() => false);
        loading.set(family, promise);
      }
      return promise;
    }),
  );
}
