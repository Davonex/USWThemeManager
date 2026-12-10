// @ts-check
/**
 * Nom des fonds importés : suggestion de nom et préfixe de fichier, côté navigateur.
 * @module backgroundName
 */

/**
 * Préfixe du nom de fichier d'un fond importé, par écran.
 * Copie de BACKGROUND_PREFIXES dans src/parsers/screenBackground.js (le navigateur ne peut
 * pas importer depuis src/) : à garder identique.
 */
const BACKGROUND_PREFIXES = Object.freeze({
  loading: 'bg-load',
  main: 'bg-main',
  quit: 'bg-main',
  options: 'bg-options',
  song: 'bg-song',
  search: 'bg-song',
  sing: 'bg-sing',
  score: 'bg-score',
});

const MAX_NAME_LENGTH = 40;

/**
 * @param {string} screen
 * @returns {string}
 */
export function backgroundPrefix(screen) {
  return Object.hasOwn(BACKGROUND_PREFIXES, screen)
    ? BACKGROUND_PREFIXES[/** @type {keyof typeof BACKGROUND_PREFIXES} */ (screen)]
    : 'bg-main';
}

/**
 * Nom proposé à partir du fichier choisi : sans extension ni accents, caractères hors
 * `A-Z a-z 0-9 espace _ -` remplacés par « - », 40 caractères au plus, « image » si vide.
 * @param {string} fileName
 * @returns {string}
 */
export function suggestBackgroundName(fileName) {
  const name = fileName
    .replace(/\.[^.]*$/, '')
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/[^A-Za-z0-9 _-]/g, '-')
    .slice(0, MAX_NAME_LENGTH)
    .trim();
  return name || 'image';
}
