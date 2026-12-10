// @ts-check
/**
 * Calculs du zoom de l'aperçu (sans DOM, testés sous Node). 100 % = 1024×768 pixels CSS,
 * soit l'écran virtuel USDX (800×600) × 1,28.
 * @module zoom
 */

/** Écran virtuel d'USDX (coordonnées du thème). */
const USDX_WIDTH = 800;
const USDX_HEIGHT = 600;
/** Taille de l'aperçu à 100 %. */
const BASE_WIDTH = 1024;
const BASE_HEIGHT = 768;

/** Paliers proposés par − / + et Ctrl + molette. */
export const ZOOM_STEPS = Object.freeze([0.25, 0.5, 0.75, 1, 1.25, 1.5, 2, 3, 4]);
const MIN_ZOOM = ZOOM_STEPS[0];
const MAX_ZOOM = ZOOM_STEPS[ZOOM_STEPS.length - 1];

/**
 * Palier voisin, strictement plus grand (+1) ou plus petit (−1). Une valeur entre deux paliers
 * (mode Ajuster) va au palier suivant dans cette direction ; les bornes restent fixes.
 * @param {number} current
 * @param {1 | -1} direction
 * @returns {number}
 */
export function stepZoom(current, direction) {
  if (direction > 0) return ZOOM_STEPS.find((step) => step > current) ?? MAX_ZOOM;
  return ZOOM_STEPS.findLast((step) => step < current) ?? MIN_ZOOM;
}

/**
 * Zoom « Ajuster » : la plus grande taille 4:3 qui tient dans la zone (marge déjà retirée).
 * @param {number} areaWidth   Pixels CSS.
 * @param {number} areaHeight  Pixels CSS.
 * @returns {number}
 */
export function fitZoom(areaWidth, areaHeight) {
  const zoom = Math.min(areaWidth / BASE_WIDTH, areaHeight / BASE_HEIGHT);
  return Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, zoom));
}

/**
 * Défilement qui garde fixe le point sous la souris quand la taille de l'aperçu change (sur un
 * axe : scrollLeft ou scrollTop).
 * @param {object} o
 * @param {number} o.scroll   Défilement actuel.
 * @param {number} o.offset   Position du cadre de l'aperçu dans le contenu défilant.
 * @param {number} o.pointer  Position de la souris dans la zone visible.
 * @param {number} o.oldSize  Taille du cadre avant.
 * @param {number} o.newSize  Taille du cadre après.
 * @returns {number} Nouveau défilement.
 */
export function anchoredScroll({ scroll, offset, pointer, oldSize, newSize }) {
  const fraction = (scroll + pointer - offset) / oldSize;
  return offset + fraction * newSize - pointer;
}

/**
 * Point de l'écran (souris) → coordonnées du thème, quels que soient le zoom et le défilement.
 * @param {number} clientX
 * @param {number} clientY
 * @param {{ left: number, top: number, width: number, height: number }} rect  Rectangle affiché
 *   de l'aperçu (getBoundingClientRect).
 * @returns {{ x: number, y: number }}
 */
export function usdxFromClient(clientX, clientY, rect) {
  return {
    x: ((clientX - rect.left) / rect.width) * USDX_WIDTH,
    y: ((clientY - rect.top) / rect.height) * USDX_HEIGHT,
  };
}

/** Déplacement de la souris (pixels écran) en dessous duquel un glisser reste un clic. */
const CLICK_TOLERANCE_PX = 3;

/**
 * Glissement assez petit pour n'être qu'un clic (tremblement de la main). Mesuré en pixels
 * écran : le même geste reste un clic à 25 % comme à 400 %.
 * @param {number} dxPx
 * @param {number} dyPx
 */
export function isClickMove(dxPx, dyPx) {
  return Math.abs(dxPx) + Math.abs(dyPx) < CLICK_TOLERANCE_PX;
}
