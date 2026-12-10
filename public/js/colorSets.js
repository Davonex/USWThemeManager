// @ts-check
/**
 * Jeux de couleurs côté navigateur (fonctions pures) : ce que change un jeu appliqué au
 * thème, par nom de couleur (casse ignorée, comme les fichiers INI d'USDX).
 * @module colorSets
 */

/** @typedef {[number, number, number]} Rgb */
/** @typedef {Record<string, Rgb>} ColorSet */

/**
 * @typedef {object} ColorChange
 * @property {string} name  Nom écrit comme dans le thème (sinon comme dans le jeu).
 * @property {Rgb | null} from  Couleur actuelle ; null : couleur ajoutée au thème.
 * @property {Rgb} to
 */

/**
 * Couleurs du jeu `source` qui changeraient le thème : d'abord les couleurs modifiées (ordre
 * du thème), puis les nouvelles (ordre du jeu). Les couleurs identiques ne sont pas listées.
 * @param {ColorSet} current  Couleurs actuelles du thème.
 * @param {ColorSet} source
 * @returns {ColorChange[]}
 */
export function colorChanges(current, source) {
  const wanted = new Map(Object.entries(source).map(([name, rgb]) => [name.toLowerCase(), rgb]));
  const known = new Set(Object.keys(current).map((name) => name.toLowerCase()));
  /** @type {ColorChange[]} */
  const changed = [];
  for (const [name, from] of Object.entries(current)) {
    const to = wanted.get(name.toLowerCase());
    if (to?.some((c, i) => c !== from[i])) changed.push({ name, from, to });
  }
  const added = Object.entries(source)
    .filter(([name]) => !known.has(name.toLowerCase()))
    .map(([name, to]) => ({ name, from: null, to }));
  return [...changed, ...added];
}

/**
 * Modifications de la section [Colors] correspondant à des différences.
 * @param {ColorChange[]} changes
 * @returns {Record<string, string>}
 */
export function toColorEdits(changes) {
  return Object.fromEntries(changes.map(({ name, to }) => [name, to.join(' ')]));
}
