// @ts-check
/**
 * Fichiers de langue d'USDX (USDX_DIR\languages\*.ini), en lecture seule.
 * @module services/languageLibrary
 */
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { parseHelp } from '../parsers/helpFile.js';
import { decodeIniBuffer, parseIni } from '../parsers/iniFile.js';
import { createTranslator, parseLanguage } from '../parsers/languageFile.js';

/** Langue par défaut du jeu : complète les fichiers incomplets. */
export const DEFAULT_GAME_LANGUAGE = 'English';
const INI_EXTENSION = '.ini';

/**
 * @typedef {object} LanguageLibrary
 * @property {() => Promise<string[]>} list  Noms des langues (ex. « French »), triés.
 * @property {(name: string) => Promise<((id: string) => string) | null>} translator
 *   Fonction de traduction, ou null si la langue n'existe pas.
 * @property {(name: string, id: string) => Promise<import('../parsers/helpFile.js').HelpEntry | null>} help
 *   Aide F1 d'un écran (`ID_001`…) dans cette langue, sinon en anglais (THelp.SetHelpID) ;
 *   null si aucune des deux ne l'a.
 */

/**
 * @param {object} options
 * @param {string | null} options.languagesDir
 * @param {Pick<Console, 'warn'>} [options.logger]
 * @returns {LanguageLibrary}
 */
export function createLanguageLibrary({ languagesDir, logger = console }) {
  /** @returns {Promise<string[]>} */
  async function list() {
    if (!languagesDir) return [];
    try {
      const entries = await readdir(languagesDir, { withFileTypes: true });
      return entries
        .filter((e) => e.isFile() && path.extname(e.name).toLowerCase() === INI_EXTENSION)
        .map((e) => path.basename(e.name, path.extname(e.name)))
        .sort((a, b) => a.localeCompare(b));
    } catch (error) {
      logger.warn(`Cannot read languages folder: ${/** @type {Error} */ (error).message}`);
      return [];
    }
  }

  /**
   * @param {string} file
   * @returns {Promise<import('../parsers/languageFile.js').LanguageTexts>}
   */
  async function readLanguage(file) {
    try {
      return parseLanguage(parseIni(decodeIniBuffer(await readFile(file))));
    } catch {
      return new Map();
    }
  }

  /** @param {string} language  Nom tiré de `list()`. */
  const fileOf = (language) =>
    path.join(/** @type {string} */ (languagesDir), `${language}${INI_EXTENSION}`);

  /**
   * Nom exact parmi les fichiers présents : aucun chemin construit depuis la requête.
   * @param {string} name
   */
  async function findLanguage(name) {
    const names = await list();
    return { names, found: names.find((entry) => entry.toLowerCase() === name.toLowerCase()) };
  }

  /**
   * @param {string} language
   * @param {string} id
   */
  async function readHelp(language, id) {
    try {
      return parseHelp(decodeIniBuffer(await readFile(fileOf(language))), id);
    } catch {
      return null;
    }
  }

  return {
    list,
    async translator(name) {
      const { names, found } = await findLanguage(name);
      if (!found || !languagesDir) return null;
      const [texts, fallback] = await Promise.all([
        readLanguage(fileOf(found)),
        names.includes(DEFAULT_GAME_LANGUAGE)
          ? readLanguage(fileOf(DEFAULT_GAME_LANGUAGE))
          : Promise.resolve(new Map()),
      ]);
      return createTranslator(texts, fallback);
    },
    async help(name, id) {
      const { names, found } = await findLanguage(name);
      if (!found || !languagesDir) return null;
      return (
        (await readHelp(found, id)) ??
        (names.includes(DEFAULT_GAME_LANGUAGE) ? await readHelp(DEFAULT_GAME_LANGUAGE, id) : null)
      );
    },
  };
}
