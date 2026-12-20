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

/**
 * Badge sous une vignette : copie d'une autre image, écrans qui l'utilisent, ou inutilisée.
 * @typedef {{ kind: 'duplicate', of: string } | { kind: 'used', screens: string[] } |
 *   { kind: 'unused' }} ImageBadge
 */

/**
 * Badges d'une image : doublon d'abord, puis écrans (sans répétition, dans l'ordre) ou
 * « inutilisée ». Une image du thème de base n'est jamais « inutilisée » : elle n'est pas à
 * ce thème.
 * @param {import('./api.js').ThemeImage} image
 * @returns {ImageBadge[]}
 */
export function imageBadges(image) {
  /** @type {ImageBadge[]} */
  const badges = [];
  if (image.duplicateOf) badges.push({ kind: 'duplicate', of: image.duplicateOf });
  const screens = [
    ...new Set(image.uses.flatMap((use) => use.uses.map((textureUse) => textureUse.screen))),
  ];
  if (screens.length > 0) badges.push({ kind: 'used', screens });
  else if (image.group === 'theme') badges.push({ kind: 'unused' });
  return badges;
}

/**
 * Groupes du mode gestion. « Inutilisées » : images du thème que rien n'utilise ; « Doublons » :
 * les copies et l'image dont elles sont la copie.
 * @param {{ images: import('./api.js').ThemeImage[], filter: 'all' | 'unused' | 'duplicates',
 *   query: string, themeName: string }} options
 * @returns {PickerSection[]}
 */
export function manageSections({ images, filter, query, themeName }) {
  const originals = new Set(images.map((image) => image.duplicateOf).filter(Boolean));
  const shown = images.filter((image) => {
    if (filter === 'unused') return image.group === 'theme' && image.uses.length === 0;
    if (filter === 'duplicates') return image.duplicateOf !== null || originals.has(image.value);
    return true;
  });
  return pickerSections({
    choices: shown.map(({ value, folder, group }) => ({ value, folder, group })),
    current: null,
    prefix: '',
    showAll: true,
    query,
    themeName,
  }).sections;
}

/**
 * Poids d'un fichier lisible : octets, ko, ou Mo à une décimale (unités de la langue).
 * @param {number} bytes
 * @param {string} locale
 */
export function formatBytes(bytes, locale) {
  const [value, unit, digits] =
    bytes < 1024
      ? [bytes, 'byte', 0]
      : bytes < 1024 * 1024
        ? [bytes / 1024, 'kilobyte', 0]
        : [bytes / (1024 * 1024), 'megabyte', 1];
  return new Intl.NumberFormat(locale, {
    style: 'unit',
    unit,
    maximumFractionDigits: digits,
  }).format(value);
}

/**
 * Images que la suppression prendrait : l'image sélectionnée si elle est du thème et
 * inutilisée ; sans sélection, avec le filtre Inutilisées, toutes celles affichées (dans
 * l'ordre de la fenêtre). Les images du thème de base ne se suppriment jamais.
 * @param {{ images: import('./api.js').ThemeImage[], selected: string | null,
 *   filter: 'all' | 'unused' | 'duplicates', query: string }} options
 * @returns {string[]}
 */
export function deletableFiles({ images, selected, filter, query }) {
  if (selected !== null) {
    const image = images.find((item) => item.value === selected);
    return image && image.group === 'theme' && image.uses.length === 0 ? [selected] : [];
  }
  if (filter !== 'unused') return [];
  return manageSections({ images, filter, query, themeName: '' }).flatMap((section) =>
    section.items.map((item) => item.value),
  );
}

/**
 * Copies d'une image du thème (même contenu, d'après `duplicateOf`), elle exceptée : ce que
 * « Garder celle-ci » remplace. Pour une image du thème de base : les images du thème qui en
 * sont des copies (les skins pointeront vers « ../Modern/… »). Une image du thème copie de
 * celle de Modern n'a pas de copies à elle : on la remplace depuis l'image de Modern.
 * @param {import('./api.js').ThemeImage[]} images
 * @param {string} value
 * @returns {string[]}
 */
export function duplicateCopies(images, value) {
  const own = images.filter((image) => image.group === 'theme');
  const values = new Set(own.map((image) => image.value));
  /** Image de référence du groupe de copies. */
  const referenceOf = (/** @type {import('./api.js').ThemeImage} */ image) =>
    image.duplicateOf !== null && values.has(image.duplicateOf) ? image.duplicateOf : image.value;
  if (images.some((image) => image.group === 'base' && image.value === value)) {
    return own.filter((image) => image.duplicateOf === value).map((image) => image.value);
  }
  const target = own.find((image) => image.value === value);
  if (!target) return [];
  const reference = referenceOf(target);
  return own
    .filter((image) => image.value !== value && referenceOf(image) === reference)
    .map((image) => image.value);
}

/**
 * Nom d'une image découpé pour « Renommer » : partie modifiable (préfixe compris), extension
 * gardée, fin du préfixe de l'écran (« [bg-load] ») pour ne sélectionner que le nom.
 * @param {string} value
 * @returns {{ stem: string, extension: string, prefixEnd: number }}
 */
export function renameParts(value) {
  const name = fileName(value);
  const dot = name.lastIndexOf('.');
  const stem = dot > 0 ? name.slice(0, dot) : name;
  const close = stem.indexOf(']');
  return {
    stem,
    extension: dot > 0 ? name.slice(dot) : '',
    prefixEnd: stem.startsWith('[') && close > 0 ? close + 1 : 0,
  };
}
