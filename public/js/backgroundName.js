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
  name: 'bg-name',
  partyOptions: 'bg-party',
  partyPlayer: 'bg-party',
  partyRounds: 'bg-party',
  tournamentPlayer: 'bg-tournament',
  tournamentOptions: 'bg-tournament',
  tournamentRounds: 'bg-tournament',
  tournamentWin: 'bg-tournament',
  help: 'bg-main',
  about: 'bg-about',
  statMain: 'bg-stat',
  statDetail: 'bg-stat',
  jukeboxPlaylist: 'bg-jukebox',
  jukebox: 'bg-jukebox',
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
  name: 'name',
  partyOptions: 'party',
  partyPlayer: 'party',
  partyRounds: 'party',
  tournamentPlayer: 'tournament',
  tournamentOptions: 'tournament',
  tournamentRounds: 'tournament',
  tournamentWin: 'tournament',
  help: 'popup-help',
  about: 'about',
  statMain: 'stat',
  statDetail: 'stat',
  jukeboxPlaylist: 'jukebox',
  jukebox: 'jukebox',
});

/**
 * Début des sections des éléments de chaque écran ou popup (« OptionsButtonGame »,
 * « SongJumptoStatic1 ») : retiré du nom proposé pour une image d'élément.
 */
const ELEMENT_SECTION_PREFIXES = Object.freeze({
  loading: 'Loading',
  main: 'Main',
  options: 'Options',
  song: 'SongRoulette',
  sing: 'Sing',
  score: 'Score',
  quit: 'CheckPopup',
  search: 'SongJumpto',
  error: 'ErrorPopup',
  pause: 'PausePopUp',
  songMenu: 'SongMenu',
  playlist: 'SongMenu',
  songMenuMain: 'SongMenu',
  songMenuMedley: 'SongMenu',
  songMenuPlaylist: 'SongMenu',
  songMenuPlaylistNew: 'SongMenu',
  songMenuPlaylistLoad: 'SongMenu',
  songMenuPlaylistDel: 'SongMenu',
  songMenuPlaylistDelItem: 'SongMenu',
  songMenuParty: 'SongMenu',
  songMenuJukebox: 'SongMenu',
  name: 'Name',
  partyOptions: 'PartyOptions',
  partyPlayer: 'PartyPlayer',
  partyRounds: 'PartyRounds',
  tournamentPlayer: 'PartyTournamentPlayer',
  tournamentOptions: 'PartyTournamentOptions',
  tournamentRounds: 'PartyTournamentRounds',
  tournamentWin: 'PartyTournamentWin',
  help: 'HelpPopup',
  about: 'AboutMain',
  statMain: 'StatMain',
  statDetail: 'StatDetail',
  jukeboxPlaylist: 'JukeboxPlaylist',
  jukebox: 'Jukebox',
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

/**
 * Nom proposé pour l'image d'un élément : sa texture sans le préfixe de section de l'écran
 * (« OptionsButtonGameImg » → « ButtonGameImg », d'où « [options]ButtonGameImg.png »), puis
 * les mêmes nettoyages que `suggestBackgroundName`. Texture d'un autre écran ou sans préfixe
 * (« Rating_5 ») : gardée entière.
 * Les skins d'un thème partagent un dossier : pour un thème à plusieurs skins, le nom du skin
 * est ajouté (« ButtonGameImg-flower »), sinon l'import pour un skin remplacerait l'image
 * d'un autre.
 * @param {string} screen
 * @param {string} texture
 * @param {string} [skin]  Nom du skin à ajouter ('' : aucun).
 * @returns {string}
 */
export function suggestElementImageName(screen, texture, skin = '') {
  const prefix = Object.hasOwn(ELEMENT_SECTION_PREFIXES, screen)
    ? ELEMENT_SECTION_PREFIXES[/** @type {keyof typeof ELEMENT_SECTION_PREFIXES} */ (screen)]
    : '';
  const isPrefixed = prefix !== '' && texture.toLowerCase().startsWith(prefix.toLowerCase());
  const base = isPrefixed ? texture.slice(prefix.length) : texture;
  // Extension factice : suggestBackgroundName retire ce qui suit le dernier point.
  return suggestBackgroundName(`${skin ? `${base}-${skin}` : base}.png`);
}
