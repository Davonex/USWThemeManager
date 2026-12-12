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
  error: 'bg-main',
  pause: 'bg-sing',
  songMenu: 'bg-song',
  playlist: 'bg-song',
  songMenuMain: 'bg-song',
  songMenuMedley: 'bg-song',
  songMenuPlaylist: 'bg-song',
  songMenuPlaylistNew: 'bg-song',
  songMenuPlaylistLoad: 'bg-song',
  songMenuPlaylistDel: 'bg-song',
  songMenuPlaylistDelItem: 'bg-song',
  songMenuParty: 'bg-song',
  songMenuJukebox: 'bg-song',
});

/**
 * Préfixe du nom de fichier d'une image de bouton importée, par écran (un par popup).
 * Copie de BUTTON_IMAGE_PREFIXES dans src/parsers/screenBackground.js : à garder identique.
 */
const BUTTON_IMAGE_PREFIXES = Object.freeze({
  loading: 'loading',
  main: 'main',
  options: 'options',
  song: 'song',
  sing: 'sing',
  score: 'score',
  quit: 'popup-question',
  search: 'popup-search',
  error: 'popup-error',
  pause: 'popup-pause',
  songMenu: 'popup-songmenu',
  playlist: 'popup-playlist',
  // Autres modes du menu de la chanson : mêmes sections que « Menu de la chanson ».
  songMenuMain: 'popup-songmenu',
  songMenuMedley: 'popup-songmenu',
  songMenuPlaylist: 'popup-songmenu',
  songMenuPlaylistNew: 'popup-songmenu',
  songMenuPlaylistLoad: 'popup-songmenu',
  songMenuPlaylistDel: 'popup-songmenu',
  songMenuPlaylistDelItem: 'popup-songmenu',
  songMenuParty: 'popup-songmenu',
  songMenuJukebox: 'popup-songmenu',
});

const MAX_NAME_LENGTH = 40;

/**
 * Taille maximale d'une image importée (20 Mo). Copie de MAX_BACKGROUND_BYTES dans
 * src/parsers/imageFile.js : à garder identique. Contrôlée ici pour éviter d'envoyer un corps
 * base64 trop gros (le serveur répondrait 413 « requête invalide »).
 */
export const MAX_BACKGROUND_BYTES = 20 * 1024 * 1024;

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
 * @param {string} screen
 * @returns {string}
 */
export function buttonImagePrefix(screen) {
  return Object.hasOwn(BUTTON_IMAGE_PREFIXES, screen)
    ? BUTTON_IMAGE_PREFIXES[/** @type {keyof typeof BUTTON_IMAGE_PREFIXES} */ (screen)]
    : 'main';
}

/**
 * Nom proposé à partir du fichier choisi : sans extension, sans préfixe `[...]` d'USDX ni
 * accents, caractères hors `A-Z a-z 0-9 espace _ -` remplacés par « - », 40 caractères au plus,
 * commence par une lettre ou un chiffre (règle du serveur), « image » si vide.
 * @param {string} fileName
 * @returns {string}
 */
export function suggestBackgroundName(fileName) {
  const name = fileName
    .replace(/\.[^.]*$/, '')
    .replace(/^\[[^\]]*\]/, '')
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/[^A-Za-z0-9 _-]/g, '-')
    .slice(0, MAX_NAME_LENGTH)
    .replace(/^[^A-Za-z0-9]+/, '')
    .trimEnd();
  return name || 'image';
}
