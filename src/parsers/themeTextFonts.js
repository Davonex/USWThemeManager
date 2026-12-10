// @ts-check
/**
 * Changer la police de tous les textes d'un thème.
 *
 * Dans USDX (UThemes.pas, ThemeLoadText), chaque texte lit sa propre clé `Font` (0 par
 * défaut) en suivant sa chaîne « Inherits » : il n'y a pas de police globale. Une section est
 * considérée comme un texte si, dans cette chaîne, elle définit `Text`, `Font`, `Size` ou
 * `Style` sans définir de texture (`Tex` : boutons et images fixes).
 *
 * Pour toucher le moins de sections possible, la nouvelle valeur est écrite là où la police
 * est définie : dans la section qui porte la clé `Font` (souvent un modèle partagé comme
 * [DefaultButtonText]), ou, si aucune ne la porte, au bout de la chaîne d'héritage. Tous les
 * textes qui héritent de cette section changent avec elle, et ils avaient tous la même police.
 * @module parsers/themeTextFonts
 */
import { readString } from './iniFile.js';
import { toInteger } from './pascalValues.js';
import { createSectionResolver, readInherited } from './sectionResolver.js';

/** Sections qui ne sont jamais des textes. */
const NOT_TEXT = new Set(['theme', 'colors']);
const TEXT_KEYS = Object.freeze(['Text', 'Font', 'Size', 'Style']);

/**
 * @typedef {object} TextFont
 * @property {string} section  Nom du texte (tel qu'écrit dans le fichier).
 * @property {number} font     Numéro de police utilisé (valeur de « Font », 0 par défaut).
 * @property {string} owner    Section où écrire la nouvelle police pour ce texte.
 * @property {boolean} ownerInBase  `owner` n'existe que dans le BaseTheme (il sera recopié).
 */

/**
 * @param {import('./iniFile.js').IniFile} themeIni
 * @param {import('./iniFile.js').IniFile | null} baseIni
 * @returns {TextFont[]}
 */
export function listTextFonts(themeIni, baseIni) {
  const resolver = createSectionResolver(themeIni, baseIni);
  /** @type {Map<string, string>} minuscules → nom tel qu'écrit (le thème d'abord) */
  const names = new Map();
  for (const ini of [themeIni, baseIni]) {
    for (const [key, section] of ini?.sections ?? []) {
      if (!names.has(key)) names.set(key, section.name);
    }
  }

  /** @type {TextFont[]} */
  const texts = [];
  for (const [key, name] of names) {
    if (NOT_TEXT.has(key)) continue;
    const list = resolver.sectionList(name);
    if (list.length === 0 || readInherited(list, 'Tex') !== '') continue;
    if (!TEXT_KEYS.some((textKey) => readInherited(list, textKey) !== '')) continue;
    const holder = list.find(({ ini, name: part }) => readString(ini, part, 'Font') !== '');
    const owner = holder ?? /** @type {import('./sectionResolver.js').SectionRef} */ (list.at(-1));
    texts.push({
      section: name,
      font: holder ? toInteger(readString(holder.ini, holder.name, 'Font'), 0) : 0,
      owner: names.get(owner.name.toLowerCase()) ?? owner.name,
      ownerInBase: owner.ini !== themeIni,
    });
  }
  return texts;
}

/**
 * @typedef {object} FontChange
 * @property {Record<string, { Font: string }>} edits  Modifications à ajouter à l'éditeur.
 * @property {number} texts   Nombre de textes dont la police change.
 * @property {number} copied  Sections du BaseTheme qui seront recopiées dans le thème.
 */

/**
 * Modifications pour passer des textes à la police `font`.
 * @param {TextFont[]} texts
 * @param {number} font  Nouvelle police.
 * @param {number | null} from  Seulement les textes qui utilisent cette police (null : tous).
 * @returns {FontChange}
 */
export function planFontChange(texts, font, from) {
  const concerned = texts.filter(
    (text) => text.font !== font && (from === null || text.font === from),
  );
  /** @type {Map<string, TextFont>} */
  const owners = new Map();
  for (const text of concerned) owners.set(text.owner.toLowerCase(), text);
  /** @type {Record<string, { Font: string }>} */
  const edits = {};
  for (const { owner } of owners.values()) edits[owner] = { Font: String(font) };
  return {
    edits,
    texts: concerned.length,
    copied: [...owners.values()].filter((text) => text.ownerInBase).length,
  };
}
