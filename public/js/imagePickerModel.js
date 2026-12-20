// @ts-check
/**
 * Fenêtre « Images du thème » : rangement des images proposées (sans DOM, testé sous Node).
 * @module imagePickerModel
 */

/**
 * Groupe d'images de la fenêtre : dossier du thème, de son BaseTheme, ou image actuelle prise
 * ailleurs (autre thème, nom hors des propositions).
 * @typedef {object} PickerSection
 * @property {'theme' | 'base' | 'other'} group
 * @property {string} folder  Dossier de thème ('' pour « other »).
 * @property {{ value: string, name: string }[]} items  value : chemin écrit dans le skin.
 */

/**
 * Nom du fichier, sans son dossier (« ../Modern/[icon]main.png » → « [icon]main.png »).
 * @param {string} value
 */
export const fileName = (value) => value.split('/').pop() ?? value;

/** @type {readonly PickerSection['group'][]} */
const GROUP_ORDER = ['theme', 'base', 'other'];

/**
 * Groupe d'une image absente des propositions, d'après son chemin.
 * @param {string} value
 * @param {import('./api.js').BackgroundChoice[]} choices
 * @returns {{ group: PickerSection['group'], folder: string }}
 */
function groupOf(value, choices) {
  if (!value.startsWith('../')) {
    return { group: 'theme', folder: choices.find((c) => c.group === 'theme')?.folder ?? '' };
  }
  const baseFolder = choices.find((c) => c.group === 'base')?.folder;
  return baseFolder && value.toLowerCase().startsWith(`../${baseFolder.toLowerCase()}/`)
    ? { group: 'base', folder: baseFolder }
    : { group: 'other', folder: '' };
}

/**
 * Images rangées pour la fenêtre.
 * - Filtre de l'écran (`prefix`, ex. « bg-load ») : seulement les noms qui commencent par
 *   `[<prefix>]`, sauf `showAll`, ou si l'écran n'a aucune image (tout est alors montré).
 * - Recherche : nom qui contient `query`, casse ignorée.
 * - L'image actuelle est toujours gardée. Absente des propositions (ex. JPEG d'un bouton,
 *   seuls les PNG sont proposés), elle rejoint le groupe de son dossier : thème (chemin sans
 *   « ../ »), BaseTheme (« ../<dossier du BaseTheme>/ »), sinon « other », en dernier.
 * @param {{ choices: import('./api.js').BackgroundChoice[], current: string | null,
 *   prefix: string, showAll: boolean, query: string, themeName?: string }} options
 *   themeName : titre du groupe du thème quand aucune image proposée n'en donne le dossier.
 * @returns {{ sections: PickerSection[], screenMatches: number }}
 */
export function pickerSections({ choices, current, prefix, showAll, query, themeName = '' }) {
  const tag = `[${prefix.toLowerCase()}]`;
  const isScreenImage = (/** @type {string} */ name) => name.toLowerCase().startsWith(tag);
  const screenMatches = prefix
    ? choices.filter((choice) => isScreenImage(fileName(choice.value))).length
    : 0;
  const filterScreen = prefix !== '' && !showAll && screenMatches > 0;
  const search = query.trim().toLowerCase();
  const isShown = (/** @type {string} */ value) => {
    if (value === current) return true;
    const name = fileName(value);
    if (filterScreen && !isScreenImage(name)) return false;
    return search === '' || name.toLowerCase().includes(search);
  };
  const byName = (/** @type {{ name: string }} */ a, /** @type {{ name: string }} */ b) =>
    a.name.localeCompare(b.name);

  /** @type {{ value: string, folder: string, group: PickerSection['group'] }[]} */
  const all = [...choices];
  if (current && !choices.some((choice) => choice.value === current)) {
    all.push({ value: current, ...groupOf(current, choices) });
  }
  /** @type {PickerSection[]} */
  const sections = GROUP_ORDER.map((group) => {
    const inGroup = all.filter((choice) => choice.group === group);
    return {
      group,
      folder: inGroup[0]?.folder || (group === 'theme' ? themeName : ''),
      items: inGroup
        .filter((choice) => isShown(choice.value))
        .map((choice) => ({ value: choice.value, name: fileName(choice.value) }))
        .sort(byName),
    };
  });
  return { sections: sections.filter((section) => section.items.length > 0), screenMatches };
}

/**
 * Groupe du thème de base (replié par défaut) : le choix fait à la main pendant cette ouverture
 * de la fenêtre l'emporte ; sinon ouvert s'il contient l'image actuelle ou pendant une
 * recherche (sinon les résultats y seraient cachés).
 * @param {{ toggled: boolean | null, query: string, items: PickerSection['items'], current: string | null }} options
 * @returns {boolean}
 */
export function baseGroupOpen({ toggled, query, items, current }) {
  if (toggled !== null) return toggled;
  return query.trim() !== '' || items.some((item) => item.value === current);
}
