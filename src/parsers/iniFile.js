// @ts-check
/**
 * Lecture des fichiers INI d'USDX, avec le comportement de TMemIniFile (Free Pascal) :
 * - noms de sections et de clés insensibles à la casse ;
 * - lignes commençant par « ; » ou « # » ignorées, ainsi que les lignes sans « = »
 *   (ex. les blocs « /** … *\/ » des skins, sans effet dans le jeu) ;
 * - valeurs sans les espaces autour ; pas de commentaire en fin de ligne ;
 * - section répétée : ses clés s'ajoutent à la première ; clé répétée : la première gagne.
 * @module parsers/iniFile
 */
import { decodeText } from './textEncoding.js';

const COMMENT_PREFIXES = [';', '#'];
const SECTION_PATTERN = /^\[([^\]]*)\]/;

/**
 * @typedef {object} IniEntry
 * @property {string} key    Nom tel qu'écrit dans le fichier.
 * @property {string} value
 */

/**
 * @typedef {object} IniSection
 * @property {string} name   Nom tel qu'écrit dans le fichier (première occurrence).
 * @property {Map<string, IniEntry>} entries  Clés en minuscules → entrée, dans l'ordre du fichier.
 */

/**
 * @typedef {object} IniFile
 * @property {Map<string, IniSection>} sections  Noms en minuscules → section, dans l'ordre du fichier.
 */

/**
 * Décode le contenu brut d'un fichier INI : UTF-8 (avec ou sans BOM), sinon Windows-1252
 * (anciens thèmes et fichiers de langue enregistrés en ANSI).
 * @param {Uint8Array} buffer
 * @returns {string}
 */
export function decodeIniBuffer(buffer) {
  return decodeText(buffer).text;
}

/**
 * @param {string} text  Contenu déjà décodé.
 * @returns {IniFile}
 */
export function parseIni(text) {
  /** @type {Map<string, IniSection>} */
  const sections = new Map();
  /** @type {IniSection | null} */
  let current = null;

  for (const rawLine of text.split(/\r\n|\n|\r/)) {
    const line = rawLine.trim();
    if (line === '' || COMMENT_PREFIXES.includes(line[0])) continue;

    const header = SECTION_PATTERN.exec(line);
    if (header) {
      const name = header[1].trim();
      current = sections.get(name.toLowerCase()) ?? { name, entries: new Map() };
      sections.set(name.toLowerCase(), current);
      continue;
    }

    const equals = line.indexOf('=');
    if (current === null || equals <= 0) continue;
    const key = line.slice(0, equals).trim();
    if (!current.entries.has(key.toLowerCase())) {
      current.entries.set(key.toLowerCase(), { key, value: line.slice(equals + 1).trim() });
    }
  }
  return { sections };
}

/**
 * @param {IniFile} ini
 * @param {string} section
 * @returns {boolean}
 */
export function hasSection(ini, section) {
  return ini.sections.has(section.toLowerCase());
}

/**
 * Valeur d'une clé, ou chaîne vide si la section ou la clé n'existe pas (comme ReadString).
 * @param {IniFile} ini
 * @param {string} section
 * @param {string} key
 * @returns {string}
 */
export function readString(ini, section, key) {
  return ini.sections.get(section.toLowerCase())?.entries.get(key.toLowerCase())?.value ?? '';
}

/**
 * Entrées d'une section dans l'ordre du fichier (liste vide si elle n'existe pas).
 * @param {IniFile} ini
 * @param {string} section
 * @returns {IniEntry[]}
 */
export function sectionEntries(ini, section) {
  return [...(ini.sections.get(section.toLowerCase())?.entries.values() ?? [])];
}
