// @ts-check
/**
 * Menu de la chanson (TScreenSongMenu, UScreenSongMenu.pas), par-dessus le choix des
 * chansons, dans ses différents modes (MenuShow, voir SONG_MENU_MODES) : chaque mode montre
 * certains des 5 boutons [SongMenuButton1…5], avec un titre et des textes imposés, et parfois
 * la liste des playlists ([SongMenuSelectSlide3], à la place du bouton 3).
 * Ordre de dessin (TMenu.DrawFG) : l'écran des chansons, le voile [SongMenuBackground],
 * statiques, textes ([SongMenuTextMenu] = titre, puis [SongMenuText…]), boutons, listes.
 * Le jeu impose le titre et le texte des boutons, et l'élément sélectionné à l'ouverture.
 * @module parsers/screens/songMenuPopup
 */
import {
  buttonPrimitives,
  selectSlidePrimitives,
  staticPrimitives,
  textPrimitives,
} from '../drawList.js';
import { numberedSections, readSelectSlide, readStatic, readText } from '../menuElements.js';
import { backdropPrimitives, popupButton, underlying } from './quitPopup.js';
import { buildSongScene } from './songScreen.js';

/** Statique qui porte l'image de fond du menu. */
export const SONG_MENU_DIALOG_SECTION = 'SongMenuStatic1';
/** Playlists d'exemple (le jeu affiche celles du joueur) : la première est montrée. */
const EXAMPLE_PLAYLISTS = Object.freeze(['Favoris', 'Soirée']);

/** Nombre de chansons d'exemple du medley (« Chanter 5 chansons ! »). */
const EXAMPLE_MEDLEY_SONGS = 5;

/**
 * Texte d'un bouton : clé de langue, ou clé et nombre à placer dans `%0:d` (Format de Delphi).
 * @typedef {string | { key: string, count: number }} ButtonLabel
 */

/**
 * Un mode du menu (MenuShow), dans le cas le plus courant.
 * @typedef {object} SongMenuMode
 * @property {string} title  Texte du titre (clé de langue).
 * @property {(ButtonLabel | null)[]} buttons  Texte de chaque bouton 1 à 5 (null : caché).
 * @property {string[]} selectSlides  Listes visibles (sections).
 * @property {number} selected  Élément sélectionné (Interaction) : index du bouton.
 */

/**
 * Modes du menu de la chanson, par écran de l'outil (codes SM_… de UScreenSongMenu.pas).
 * Cas montrés : une chanson qui a un medley, au moins une playlist, pas d'onglets de
 * catégories (réglage par défaut du jeu), aucune playlist ouverte.
 * @type {Readonly<Record<string, SongMenuMode>>}
 */
export const SONG_MENU_MODES = Object.freeze({
  // SM_Main : menu ouvert depuis le choix des chansons.
  songMenuMain: {
    title: 'SONG_MENU_NAME_MAIN',
    buttons: ['SONG_MENU_SONG', 'SONG_MENU_MEDLEY', null, 'SONG_MENU_REFRESH_SCORES', null],
    selectSlides: [],
    selected: 0,
  },
  // SM_Song : le seul qui montre les 5 boutons.
  songMenu: {
    title: 'SONG_MENU_NAME_SONG',
    buttons: [
      'SONG_MENU_PLAY',
      'SONG_MENU_CHANGEPLAYERS',
      'SONG_MENU_PLAYLIST_ADD',
      'SONG_MENU_EDIT',
      'SONG_MENU_CANCEL',
    ],
    selectSlides: [],
    selected: 0,
  },
  // SM_Medley : chanson pas encore ajoutée, medley déjà commencé.
  songMenuMedley: {
    title: 'SONG_MENU_NAME_MEDLEY',
    buttons: [
      'SONG_MENU_ADD_SONG',
      'SONG_MENU_DELETE_SONG',
      'SONG_MENU_START_MEDLEY',
      { key: 'SONG_MENU_START_5_MEDLEY', count: EXAMPLE_MEDLEY_SONGS },
      'SONG_MENU_CANCEL',
    ],
    selectSlides: [],
    selected: 0,
  },
  // SM_PlayList : chanson d'une playlist ouverte.
  songMenuPlaylist: {
    title: 'SONG_MENU_NAME_PLAYLIST',
    buttons: [
      'SONG_MENU_PLAY',
      'SONG_MENU_CHANGEPLAYERS',
      'SONG_MENU_PLAYLIST_DEL',
      'SONG_MENU_EDIT',
      null,
    ],
    selectSlides: [],
    selected: 0,
  },
  // SM_Playlist_Add : la liste des playlists à la place du bouton 3.
  playlist: {
    title: 'SONG_MENU_NAME_PLAYLIST_ADD',
    buttons: [
      'SONG_MENU_PLAYLIST_ADD_NEW',
      null,
      null,
      'SONG_MENU_PLAYLIST_ADD_EXISTING',
      'SONG_MENU_CANCEL',
    ],
    selectSlides: ['SongMenuSelectSlide3'],
    selected: 0,
  },
  // SM_Playlist_New : le bouton 2 est le champ du nom, sélectionné (Interaction = 1).
  songMenuPlaylistNew: {
    title: 'SONG_MENU_NAME_PLAYLIST_NEW',
    buttons: [
      null,
      'SONG_MENU_PLAYLIST_NEW_UNNAMED',
      null,
      'SONG_MENU_PLAYLIST_NEW_CREATE',
      'SONG_MENU_CANCEL',
    ],
    selectSlides: [],
    selected: 1,
  },
  // SM_Playlist_Load : aucune playlist ouverte (pas de « Supprimer la playlist actuelle »),
  // « Ouvrir » sélectionné (Interaction = 3).
  songMenuPlaylistLoad: {
    title: 'SONG_MENU_NAME_PLAYLIST_LOAD',
    buttons: [null, null, null, 'SONG_MENU_PLAYLIST_LOAD', null],
    selectSlides: ['SongMenuSelectSlide3'],
    selected: 3,
  },
  // SM_Playlist_Del : supprimer la playlist ouverte.
  songMenuPlaylistDel: {
    title: 'SONG_MENU_NAME_PLAYLIST_DEL',
    buttons: ['SONG_MENU_YES', null, null, 'SONG_MENU_CANCEL', null],
    selectSlides: [],
    selected: 0,
  },
  // SM_Playlist_DelItem : retirer la chanson de la playlist.
  songMenuPlaylistDelItem: {
    title: 'SONG_MENU_NAME_PLAYLIST_DELITEM',
    buttons: ['SONG_MENU_YES', null, null, 'SONG_MENU_CANCEL', null],
    selectSlides: [],
    selected: 0,
  },
  // SM_Party_Main : mode Fête.
  songMenuParty: {
    title: 'SONG_MENU_NAME_PARTY_MAIN',
    buttons: ['SONG_MENU_PLAY', null, null, 'SONG_MENU_JOKER', null],
    selectSlides: [],
    selected: 0,
  },
  // SM_Jukebox : sans onglets de catégories, le bouton 1 est caché (Interaction = 1).
  songMenuJukebox: {
    title: 'SONG_MENU_NAME_JUKEBOX',
    buttons: [null, 'SONG_MENU_ADD_SONG', 'SONG_MENU_DELETE_SONG', null, 'SONG_MENU_START_JUKEBOX'],
    selectSlides: [],
    selected: 1,
  },
});

/** @typedef {keyof typeof SONG_MENU_MODES} SongMenuScreen */

/**
 * @param {import('../menuElements.js').ThemeContext} context
 * @param {ButtonLabel} label
 * @returns {string}
 */
function labelText(context, label) {
  if (typeof label === 'string') return context.translate(label);
  return context.translate(label.key).replace(/%(?:\d+:)?d/, String(label.count));
}

/**
 * @param {import('../menuElements.js').ThemeContext} context
 * @param {SongMenuMode} mode
 * @returns {import('../drawList.js').Primitive[]}
 */
function songMenuScene(context, mode) {
  return [
    ...underlying(buildSongScene(context)),
    ...backdropPrimitives(context, 'SongMenuBackground'),
    ...numberedSections(context.resolver, 'SongMenuStatic').flatMap((name) =>
      staticPrimitives(readStatic(context, name)),
    ),
    ...textPrimitives(readText(context, 'SongMenuTextMenu', context.translate(mode.title))),
    ...numberedSections(context.resolver, 'SongMenuText').flatMap((name) =>
      textPrimitives(readText(context, name)),
    ),
    ...mode.buttons.flatMap((label, index) =>
      label === null
        ? []
        : buttonPrimitives(
            popupButton(context, `SongMenuButton${index + 1}`, labelText(context, label)),
            index === mode.selected,
          ),
    ),
    ...mode.selectSlides.flatMap((section) =>
      context.resolver.sectionList(section).length === 0
        ? []
        : selectSlidePrimitives(readSelectSlide(context, section), {
            isSelected: false,
            option: EXAMPLE_PLAYLISTS[0],
            hasPrevious: false,
            hasNext: EXAMPLE_PLAYLISTS.length > 1,
          }),
    ),
  ];
}

/**
 * Scène d'un mode du menu de la chanson.
 * @param {import('../menuElements.js').ThemeContext} context
 * @param {SongMenuScreen} screen
 * @returns {import('../drawList.js').Primitive[]}
 */
export function buildSongMenuModeScene(context, screen) {
  return songMenuScene(context, SONG_MENU_MODES[screen]);
}

/**
 * Mode « Chanson » (SM_Song).
 * @param {import('../menuElements.js').ThemeContext} context
 * @returns {import('../drawList.js').Primitive[]}
 */
export function buildSongMenuPopupScene(context) {
  return buildSongMenuModeScene(context, 'songMenu');
}

/**
 * Mode « Ajouter à une playlist » (SM_Playlist_Add).
 * @param {import('../menuElements.js').ThemeContext} context
 * @returns {import('../drawList.js').Primitive[]}
 */
export function buildPlaylistPopupScene(context) {
  return buildSongMenuModeScene(context, 'playlist');
}
