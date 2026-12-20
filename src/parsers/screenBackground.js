// @ts-check
/**
 * Fond d'un écran (section [<Écran>Background]), comme TTheme.ThemeLoadBackground :
 * l'image `Tex` couvre tout l'écran, teintée par ColR/ColG/ColB (0 à 1, blanc par défaut).
 * Les clés `Color` et `Type = Colorized` parfois présentes y sont ignorées par USDX.
 * @module parsers/screenBackground
 */
import { readInherited, readInheritedFloat } from './sectionResolver.js';

/**
 * Écrans prévisualisés → préfixe des sections de leur fond. Un popup s'affiche par-dessus un
 * écran et en reprend le fond : « Quitter » et « Erreur » le menu principal, « Recherche » et
 * le menu de la chanson le choix des chansons, la pause l'écran de chant. Choix des chansons :
 * affichage Roulette (réglage par défaut du jeu).
 */
export const SCREEN_SECTIONS = Object.freeze({
  loading: 'Loading',
  main: 'Main',
  options: 'Options',
  quit: 'Main',
  song: 'SongRoulette',
  sing: 'Sing',
  score: 'Score',
  search: 'SongRoulette',
  error: 'Main',
  pause: 'Sing',
  songMenu: 'SongRoulette',
  playlist: 'SongRoulette',
  songMenuMain: 'SongRoulette',
  songMenuMedley: 'SongRoulette',
  songMenuPlaylist: 'SongRoulette',
  songMenuPlaylistNew: 'SongRoulette',
  songMenuPlaylistLoad: 'SongRoulette',
  songMenuPlaylistDel: 'SongRoulette',
  songMenuPlaylistDelItem: 'SongRoulette',
  songMenuParty: 'SongRoulette',
  songMenuJukebox: 'SongRoulette',
  name: 'Name',
  partyOptions: 'PartyOptions',
  partyPlayer: 'PartyPlayer',
  partyRounds: 'PartyRounds',
  tournamentPlayer: 'PartyTournamentPlayer',
  tournamentOptions: 'PartyTournamentOptions',
  tournamentRounds: 'PartyTournamentRounds',
  tournamentWin: 'PartyTournamentWin',
  help: 'Main',
  about: 'AboutMain',
  statMain: 'StatMain',
  statDetail: 'StatDetail',
  jukeboxPlaylist: 'JukeboxPlaylist',
  jukebox: 'Jukebox',
});

/** @typedef {keyof typeof SCREEN_SECTIONS} ScreenId */

/**
 * @typedef {object} ScreenBackground
 * @property {string | null} texture  Nom de texture du skin (ex. « MainBG »), null si aucune.
 * @property {[number, number, number]} tint  Teinte RVB de 0 à 1.
 * @property {number} alpha
 */

/** Préfixe du nom de fichier d'un fond importé, par écran (convention du dossier du skin). */
export const BACKGROUND_PREFIXES = Object.freeze({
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
 * Nom de fichier d'un fond importé : `[préfixe]nom.ext`, l'extension suivant le contenu.
 * @param {ScreenId} screen
 * @param {string} name
 * @param {'png' | 'jpeg'} format
 * @returns {string}
 */
export function backgroundFileName(screen, name, format) {
  return `[${BACKGROUND_PREFIXES[screen]}]${name}.${format === 'png' ? 'png' : 'jpg'}`;
}

/**
 * Préfixe du nom de fichier d'une image de bouton ou d'image fixe importée, par écran, à la
 * manière des fichiers d'USDX (« [main]button.png », « [options]game.png »). Chaque popup a
 * le sien : la même image importée pour deux popups donne deux fichiers distincts.
 */
export const BUTTON_IMAGE_PREFIXES = Object.freeze({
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
 * Nom de fichier d'une image de bouton importée : `[préfixe]nom.png` (PNG seulement).
 * @param {ScreenId} screen
 * @param {string} name
 * @returns {string}
 */
export function buttonImageFileName(screen, name) {
  return `[${BUTTON_IMAGE_PREFIXES[screen]}]${name}.png`;
}

/**
 * @param {string} value
 * @returns {value is ScreenId}
 */
export function isScreenId(value) {
  return Object.hasOwn(SCREEN_SECTIONS, value);
}

/**
 * Écrans dont le jeu ne lit pas le fond dans le thème : la lecture du Jukebox (UThemes.pas
 * n'appelle pas ThemeLoadBasic pour Jukebox ; fond de la chanson ou sa vidéo).
 * @type {ReadonlySet<ScreenId>}
 */
const NO_THEME_BACKGROUND = new Set(['jukebox']);

/**
 * Le fond de cet écran vient-il du thème ?
 * @param {ScreenId} screen
 * @returns {boolean}
 */
export function hasThemeBackground(screen) {
  return !NO_THEME_BACKGROUND.has(screen);
}

/**
 * @param {import('./sectionResolver.js').SectionResolver} resolver
 * @param {ScreenId} screen
 * @returns {ScreenBackground}
 */
export function readScreenBackground(resolver, screen) {
  if (!hasThemeBackground(screen)) return { texture: null, tint: [1, 1, 1], alpha: 1 };
  const list = resolver.sectionList(`${SCREEN_SECTIONS[screen]}Background`);
  return {
    texture: readInherited(list, 'Tex') || null,
    tint: [
      readInheritedFloat(list, 'ColR', 1),
      readInheritedFloat(list, 'ColG', 1),
      readInheritedFloat(list, 'ColB', 1),
    ],
    alpha: readInheritedFloat(list, 'Alpha', 1),
  };
}
