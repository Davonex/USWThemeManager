// @ts-check
/**
 * Fichier des polices d'USDX (fonts/fonts.ini) : une section [Font_…] par police, dans
 * l'ordre ; `Font = 0` dans un thème désigne la première, `Font = 1` la deuxième…
 * @module parsers/fontsFile
 */
import { readString } from './iniFile.js';

const FONT_SECTION_PREFIX = 'font_';

/**
 * Noms des polices dans l'ordre du fichier (clé `Name`, sinon le nom de la section).
 * @param {import('./iniFile.js').IniFile} ini
 * @returns {string[]}
 */
export function parseFontNames(ini) {
  return [...ini.sections.values()]
    .filter((section) => section.name.toLowerCase().startsWith(FONT_SECTION_PREFIX))
    .map(
      (section) =>
        readString(ini, section.name, 'Name') || section.name.slice(FONT_SECTION_PREFIX.length),
    );
}

/** Styles USDX (`Style =` 0 à 3) → préfixe des clés dans fonts.ini. */
export const FONT_STYLE_KEYS = Object.freeze(['Regular', 'Bold', 'Outline', 'BoldHighRes']);

/**
 * @typedef {object} FontFamily
 * @property {string} name
 * @property {string} section  Nom de la section ([Font_…]).
 * @property {(string | null)[]} files  Fichier de chaque style (0 à 3), tel qu'écrit.
 * @property {number[]} outlines  Épaisseur du contour de chaque style (`…Outline`, 0 sinon).
 */

/**
 * Polices dans l'ordre du fichier, avec leurs fichiers par style.
 * @param {import('./iniFile.js').IniFile} ini
 * @returns {FontFamily[]}
 */
export function parseFontFamilies(ini) {
  return [...ini.sections.values()]
    .filter((section) => section.name.toLowerCase().startsWith(FONT_SECTION_PREFIX))
    .map((section) => {
      const read = (/** @type {string} */ key) => readString(ini, section.name, key);
      return {
        name: read('Name') || section.name.slice(FONT_SECTION_PREFIX.length),
        section: section.name,
        files: FONT_STYLE_KEYS.map((style) => read(`${style}File`) || null),
        outlines: FONT_STYLE_KEYS.map((style) => {
          const value = Number.parseFloat(read(`${style}Outline`));
          return Number.isFinite(value) && value > 0 ? value : 0;
        }),
      };
    });
}

/**
 * Noms de sections déjà présents (casse ignorée), pour en créer un nouveau.
 * @param {import('./iniFile.js').IniFile} ini
 */
export const sectionNames = (ini) =>
  new Set([...ini.sections.values()].map((section) => section.name.toLowerCase()));
