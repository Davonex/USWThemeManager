// @ts-check
/**
 * En-tête d'un fichier de thème (section [Theme]), comme TTheme.LoadHeader d'USDX.
 * @module parsers/themeHeader
 */
import { readString } from './iniFile.js';

/** Seule version de thème acceptée par USDX ; les autres thèmes sont ignorés par le jeu. */
export const SUPPORTED_THEME_VERSION = 'USD 110';
const DEFAULT_CREATOR = 'Unknown';

/**
 * @typedef {object} ThemeHeader
 * @property {string} name         Nom du thème (défaut : nom du fichier sans extension).
 * @property {string | null} baseTheme  Thème étendu (BaseTheme), null s'il n'y en a pas.
 * @property {string} creator
 * @property {string} defaultSkin  Skin par défaut (défaut : nom du fichier sans extension).
 * @property {string} version      US_Version tel que lu (majuscules, sans espaces autour).
 * @property {boolean} isVersionSupported  false : USDX ignore ce thème.
 */

/**
 * @param {import('./iniFile.js').IniFile} ini
 * @param {string} fileName  Nom du fichier .ini (ex. « NouvelAn.ini »).
 * @returns {ThemeHeader}
 */
export function parseThemeHeader(ini, fileName) {
  const baseName = fileName.replace(/\.[^.]*$/, '');
  const version = readString(ini, 'Theme', 'US_Version').toUpperCase() || 'NO VERSION TAG';
  return {
    name: readString(ini, 'Theme', 'Name') || baseName,
    baseTheme: readString(ini, 'Theme', 'BaseTheme') || null,
    creator: readString(ini, 'Theme', 'Creator') || DEFAULT_CREATOR,
    defaultSkin: readString(ini, 'Theme', 'DefaultSkin') || baseName,
    version,
    isVersionSupported: version === SUPPORTED_THEME_VERSION,
  };
}
