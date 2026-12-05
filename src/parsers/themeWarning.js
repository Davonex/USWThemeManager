// @ts-check
/**
 * Avertissements produits par la lecture d'un thème : ils n'interrompent jamais le
 * traitement, ils sont renvoyés avec le résultat et affichés sous l'aperçu.
 * @module parsers/themeWarning
 */

/**
 * @typedef {object} ThemeWarning
 * @property {string} code     Identifiant stable (UPPER_SNAKE_CASE), traduit par `warnings.<code>`.
 * @property {string} message  Texte anglais (journaux, repli).
 * @property {Record<string, string | number>} params  Valeurs du message.
 */

/**
 * @param {string} code
 * @param {string} message
 * @param {Record<string, string | number>} [params]
 * @returns {ThemeWarning}
 */
export function themeWarning(code, message, params = {}) {
  return { code, message, params };
}
