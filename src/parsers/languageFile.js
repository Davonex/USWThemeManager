// @ts-check
/**
 * Fichiers de langue d'USDX (languages/*.ini, section [Text]), comme ULanguage.pas :
 * identifiants insensibles à la casse ; un identifiant absent est cherché dans la langue
 * par défaut (English), sinon l'identifiant lui-même est affiché.
 * @module parsers/languageFile
 */
import { sectionEntries } from './iniFile.js';

/** Constantes ajoutées par le jeu au démarrage (Language.AddConst). Version inconnue ici. */
const GAME_CONSTANTS = Object.freeze({ US_VERSION: 'UltraStar Deluxe - www.usdx.eu' });

/** @typedef {Map<string, string>} LanguageTexts  Identifiant en majuscules → texte. */

/**
 * @param {import('./iniFile.js').IniFile} ini
 * @returns {LanguageTexts}
 */
export function parseLanguage(ini) {
  return new Map(sectionEntries(ini, 'Text').map(({ key, value }) => [key.toUpperCase(), value]));
}

/**
 * Crée la fonction de traduction du jeu.
 * @param {LanguageTexts} texts     Langue choisie.
 * @param {LanguageTexts} fallback  Langue par défaut (English).
 * @returns {(id: string) => string}
 */
export function createTranslator(texts, fallback) {
  return (id) => {
    const key = id.toUpperCase();
    return (
      GAME_CONSTANTS[/** @type {keyof typeof GAME_CONSTANTS} */ (key)] ??
      texts.get(key) ??
      fallback.get(key) ??
      id
    );
  };
}
