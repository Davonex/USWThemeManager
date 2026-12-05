// @ts-check
/**
 * Conversions de texte en nombre ou booléen, comme les fonctions Free Pascal utilisées
 * par USDX (StrToIntDef, StrToFloatDef, StrToBoolDef) : une valeur invalide donne la
 * valeur par défaut, jamais une erreur.
 * @module parsers/pascalValues
 */

const INTEGER_PATTERN = /^[+-]?\d+$/;
const FLOAT_PATTERN = /^[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?$/;

/**
 * @param {string} text
 * @param {number} defaultValue
 * @returns {number}
 */
export function toInteger(text, defaultValue) {
  const value = text.trim();
  return INTEGER_PATTERN.test(value) ? Number.parseInt(value, 10) : defaultValue;
}

/**
 * Séparateur décimal : le point (USDX lit ses thèmes avec ce format).
 * @param {string} text
 * @param {number} defaultValue
 * @returns {number}
 */
export function toFloat(text, defaultValue) {
  const value = text.trim();
  return FLOAT_PATTERN.test(value) ? Number.parseFloat(value) : defaultValue;
}

/**
 * « true » / « false » (casse ignorée) ou un entier (0 = faux, sinon vrai).
 * @param {string} text
 * @param {boolean} defaultValue
 * @returns {boolean}
 */
export function toBoolean(text, defaultValue) {
  const value = text.trim().toLowerCase();
  if (value === 'true') return true;
  if (value === 'false') return false;
  if (INTEGER_PATTERN.test(value)) return Number.parseInt(value, 10) !== 0;
  return defaultValue;
}
