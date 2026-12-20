// @ts-check
/**
 * Réglages de la grille, mémorisés dans le navigateur. Une valeur absente, corrompue ou hors
 * bornes reprend sa valeur par défaut (jamais d'erreur).
 * @module settings
 */

/** @typedef {{ show: boolean, snap: boolean, step: number, color: string }} GridSettings */

const STORAGE_KEY = 'uswtm.grid';
/** Pas de la grille en coordonnées du thème (écran virtuel 800×600). */
const MIN_STEP = 2;
const MAX_STEP = 100;

/** @type {Readonly<GridSettings>} */
export const GRID_DEFAULTS = Object.freeze({
  show: true,
  snap: true,
  step: 10,
  color: '#c0c0c0',
});

/**
 * @param {unknown} raw  Valeur lue (n'importe quoi).
 * @returns {GridSettings}
 */
export function normalizeGridSettings(raw) {
  const value = /** @type {Partial<Record<keyof GridSettings, unknown>>} */ (
    raw && typeof raw === 'object' ? raw : {}
  );
  const step = value.step;
  return {
    show: typeof value.show === 'boolean' ? value.show : GRID_DEFAULTS.show,
    snap: typeof value.snap === 'boolean' ? value.snap : GRID_DEFAULTS.snap,
    step:
      Number.isInteger(step) && Number(step) >= MIN_STEP && Number(step) <= MAX_STEP
        ? Number(step)
        : GRID_DEFAULTS.step,
    color:
      typeof value.color === 'string' && /^#[0-9a-f]{6}$/i.test(value.color)
        ? value.color
        : GRID_DEFAULTS.color,
  };
}

/** Stockage sans effet (navigateur qui bloque le stockage du site). */
const NO_STORAGE = Object.freeze({ getItem: () => null, setItem: () => {} });

/**
 * Stockage du navigateur, ou un stockage sans effet si y accéder lève une erreur (le simple
 * accès à `localStorage` peut lever une SecurityError quand le site n'a pas le droit).
 * @param {() => Pick<Storage, 'getItem' | 'setItem'>} [getStorage]
 * @returns {Pick<Storage, 'getItem' | 'setItem'>}
 */
export function browserStorage(getStorage = () => globalThis.localStorage) {
  try {
    return getStorage() ?? NO_STORAGE;
  } catch {
    return NO_STORAGE;
  }
}

/**
 * @param {Pick<Storage, 'getItem'>} storage
 * @returns {GridSettings}
 */
export function readGridSettings(storage) {
  try {
    return normalizeGridSettings(JSON.parse(storage.getItem(STORAGE_KEY) ?? 'null'));
  } catch {
    return { ...GRID_DEFAULTS };
  }
}

/**
 * @param {Pick<Storage, 'setItem'>} storage
 * @param {GridSettings} settings
 */
export function writeGridSettings(storage, settings) {
  try {
    storage.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // sans conséquence : les réglages par défaut reviendront au prochain chargement
  }
}

// ---------- Taille du texte de l'interface ----------

const TEXT_SIZE_KEY = 'uswtm.textSize';

/**
 * Tailles proposées (menu Paramètres) : facteur appliqué à toute l'interface (variable CSS
 * `--ui-scale`, tout est en rem). « small » = 10 px, la taille d'origine.
 */
export const TEXT_SIZES = Object.freeze({
  small: 0.625,
  medium: 0.75,
  large: 0.875,
  xlarge: 1,
});

/** @typedef {keyof typeof TEXT_SIZES} TextSize */

/** @type {TextSize} */
export const DEFAULT_TEXT_SIZE = 'small';

/**
 * @param {unknown} value
 * @returns {value is TextSize}
 */
export function isTextSize(value) {
  return typeof value === 'string' && Object.hasOwn(TEXT_SIZES, value);
}

/**
 * @param {Pick<Storage, 'getItem'>} storage
 * @returns {TextSize}  Taille mémorisée, ou la taille par défaut si absente ou inconnue.
 */
export function readTextSize(storage) {
  try {
    const value = storage.getItem(TEXT_SIZE_KEY);
    return isTextSize(value) ? value : DEFAULT_TEXT_SIZE;
  } catch {
    return DEFAULT_TEXT_SIZE;
  }
}

/**
 * @param {Pick<Storage, 'setItem'>} storage
 * @param {TextSize} size
 */
export function writeTextSize(storage, size) {
  try {
    storage.setItem(TEXT_SIZE_KEY, size);
  } catch {
    // sans conséquence : la taille par défaut reviendra au prochain chargement
  }
}
