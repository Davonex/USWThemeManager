// @ts-check
/**
 * Menu de la chanson (TScreenSongMenu, UScreenSongMenu.pas), par-dessus le choix des
 * chansons, dans deux de ses modes (MenuShow) :
 * - « Chanson » (SM_Song), le seul qui montre les 5 boutons ;
 * - « Ajouter à une playlist » (SM_Playlist_Add) : boutons 1, 4 et 5, et la liste des
 *   playlists ([SongMenuSelectSlide3], à la place du bouton 3).
 * Ordre de dessin (TMenu.DrawFG) : l'écran des chansons, le voile [SongMenuBackground],
 * statiques, textes ([SongMenuTextMenu] = titre, puis [SongMenuText…]), boutons, listes.
 * Le jeu impose le titre et le texte des boutons ; le premier bouton est sélectionné.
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

/**
 * @typedef {object} SongMenuMode
 * @property {string} title  Texte du titre (clé de langue).
 * @property {(string | null)[]} buttons  Texte de chaque bouton 1 à 5 (null : caché).
 * @property {string[]} selectSlides  Listes visibles (sections).
 */

/** MenuShow(SM_Song). @type {SongMenuMode} */
const SONG_MODE = Object.freeze({
  title: 'SONG_MENU_NAME_SONG',
  buttons: [
    'SONG_MENU_PLAY',
    'SONG_MENU_CHANGEPLAYERS',
    'SONG_MENU_PLAYLIST_ADD',
    'SONG_MENU_EDIT',
    'SONG_MENU_CANCEL',
  ],
  selectSlides: [],
});

/** MenuShow(SM_Playlist_Add), avec au moins une playlist. @type {SongMenuMode} */
const PLAYLIST_ADD_MODE = Object.freeze({
  title: 'SONG_MENU_NAME_PLAYLIST_ADD',
  buttons: [
    'SONG_MENU_PLAYLIST_ADD_NEW',
    null,
    null,
    'SONG_MENU_PLAYLIST_ADD_EXISTING',
    'SONG_MENU_CANCEL',
  ],
  selectSlides: ['SongMenuSelectSlide3'],
});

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
    // Interaction = 0 : le premier bouton est sélectionné.
    ...mode.buttons.flatMap((label, index) =>
      label === null
        ? []
        : buttonPrimitives(
            popupButton(context, `SongMenuButton${index + 1}`, context.translate(label)),
            index === 0,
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
 * Mode « Chanson » (SM_Song).
 * @param {import('../menuElements.js').ThemeContext} context
 * @returns {import('../drawList.js').Primitive[]}
 */
export function buildSongMenuPopupScene(context) {
  return songMenuScene(context, SONG_MODE);
}

/**
 * Mode « Ajouter à une playlist » (SM_Playlist_Add).
 * @param {import('../menuElements.js').ThemeContext} context
 * @returns {import('../drawList.js').Primitive[]}
 */
export function buildPlaylistPopupScene(context) {
  return songMenuScene(context, PLAYLIST_ADD_MODE);
}
