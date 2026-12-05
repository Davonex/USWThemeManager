// @ts-check
/**
 * Résolution des sections d'un thème, comme TTheme d'USDX (UThemes.pas) :
 * - une section est cherchée dans le thème, puis dans son BaseTheme ;
 * - « Inherits = X » ajoute la section X derrière (10 niveaux au plus) ;
 * - une clé prend la première valeur non vide en remontant cette chaîne ;
 * - « Enabled = 0 » désactive une section optionnelle (non hérité).
 * @module parsers/sectionResolver
 */
import { hasSection, readString } from './iniFile.js';
import { toBoolean, toFloat, toInteger } from './pascalValues.js';
import { themeWarning } from './themeWarning.js';

/** Profondeur maximale de la chaîne Inherits (MAX_INHERITANCE). */
export const MAX_INHERITANCE = 10;

/**
 * @typedef {object} SectionRef  Une section et le fichier où elle a été trouvée.
 * @property {string} name
 * @property {import('./iniFile.js').IniFile} ini
 */

/**
 * @typedef {object} SectionResolver
 * @property {(name: string) => { exists: boolean, isEnabled: boolean }} sectionState
 * @property {(name: string) => SectionRef[]} sectionList  Chaîne d'héritage (vide si absente).
 * @property {(section: string) => import('./iniFile.js').IniFile} fileFor
 *   Fichier d'où lire une section entière, ex. [Colors] (ResolveThemeFile).
 * @property {import('./themeWarning.js').ThemeWarning[]} warnings  Remplis au fil des lectures.
 */

/**
 * @param {import('./iniFile.js').IniFile} themeIni
 * @param {import('./iniFile.js').IniFile | null} baseIni  Fichier du BaseTheme, s'il y en a un.
 * @returns {SectionResolver}
 */
export function createSectionResolver(themeIni, baseIni) {
  /** @type {import('./themeWarning.js').ThemeWarning[]} */
  const warnings = [];

  /** @param {string} name */
  function sectionState(name) {
    const ini = hasSection(themeIni, name) ? themeIni : baseIni;
    if (!ini || !hasSection(ini, name)) return { exists: false, isEnabled: false };
    return { exists: true, isEnabled: toBoolean(readString(ini, name, 'Enabled'), true) };
  }

  /** @param {string} name */
  function sectionList(name) {
    const first = hasSection(themeIni, name) ? themeIni : baseIni;
    if (!first || !hasSection(first, name)) return [];
    /** @type {SectionRef[]} */
    const list = [{ name, ini: first }];

    while (list.length < MAX_INHERITANCE) {
      const last = list[list.length - 1];
      const parent = readString(last.ini, last.name, 'Inherits');
      if (parent === '') break;
      // Reproduit USDX : le BaseTheme est retenu s'il contient la section de DÉPART
      // (`name`), pas la section parente. Une section ajoutée par un thème dérivé ne peut
      // donc hériter que d'une section redéfinie dans ce même thème.
      const ini = hasSection(themeIni, parent)
        ? themeIni
        : baseIni && hasSection(baseIni, name)
          ? baseIni
          : null;
      if (!ini || !hasSection(ini, parent)) {
        warnings.push(
          themeWarning('INHERITED_SECTION_NOT_FOUND', 'Inherited section not found', {
            section: last.name,
            parent,
          }),
        );
        break;
      }
      list.push({ name: parent, ini });
    }
    return list;
  }

  /** @param {string} section */
  function fileFor(section) {
    if (!baseIni || hasSection(themeIni, section) || !hasSection(baseIni, section)) {
      return themeIni;
    }
    return baseIni;
  }

  return { sectionState, sectionList, fileFor, warnings };
}

/**
 * Première valeur non vide de `key` dans la chaîne d'héritage, sinon `defaultValue`.
 * @param {SectionRef[]} list
 * @param {string} key
 * @param {string} [defaultValue]
 * @returns {string}
 */
export function readInherited(list, key, defaultValue = '') {
  for (const { ini, name } of list) {
    const value = readString(ini, name, key);
    if (value !== '') return value;
  }
  return defaultValue;
}

/**
 * @param {SectionRef[]} list
 * @param {string} key
 * @param {number} defaultValue
 * @returns {number}
 */
export function readInheritedInteger(list, key, defaultValue) {
  const value = readInherited(list, key);
  return value === '' ? defaultValue : toInteger(value, defaultValue);
}

/**
 * @param {SectionRef[]} list
 * @param {string} key
 * @param {number} defaultValue
 * @returns {number}
 */
export function readInheritedFloat(list, key, defaultValue) {
  const value = readInherited(list, key);
  return value === '' ? defaultValue : toFloat(value, defaultValue);
}

/**
 * @param {SectionRef[]} list
 * @param {string} key
 * @param {boolean} defaultValue
 * @returns {boolean}
 */
export function readInheritedBoolean(list, key, defaultValue) {
  const value = readInherited(list, key);
  return value === '' ? defaultValue : toBoolean(value, defaultValue);
}
