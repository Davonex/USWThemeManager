// @ts-check
/**
 * Fenêtre « Recherche » (TScreenSongJumpto, touche J), par-dessus le choix des chansons :
 * 1. l'écran des chansons ; 2. le voile [SongJumptoBackground] ;
 * 3. statiques, textes ([SongJumptoTextFound] d'abord, puis [SongJumptoText…]) ;
 * 4. le champ de saisie : bouton [SongJumptoButtonSearchText], sélectionné à l'ouverture
 *    (Interaction = 0), dont le premier texte reçoit ce qu'on tape. Sans texte dans le thème,
 *    le jeu en ajoute un en 14 / 20 (AddButtonText). Vide à l'ouverture : l'aperçu montre un
 *    texte d'exemple pour qu'on puisse le placer ;
 * 5. la liste « Tout / Titre / Artiste… » ([SongJumptoSelectSlideType], un seul choix
 *    affiché, premier choix : flèche droite seulement), non sélectionnée.
 * @module parsers/screens/searchPopup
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

/** Statique qui porte l'image de fond de la fenêtre. */
export const SEARCH_DIALOG_SECTION = 'SongJumptoStatic1';
/** Champ de saisie de la recherche (un bouton). */
const SEARCH_FIELD_SECTION = 'SongJumptoButtonSearchText';
/** Liste du type de recherche. */
const SEARCH_TYPE_SECTION = 'SongJumptoSelectSlideType';
/** Recherche d'exemple montrée dans le champ (vide à l'ouverture dans le jeu). */
const EXAMPLE_SEARCH = 'Queen';
/** Types de recherche (SONG_JUMPTO_TYPE1 à 9) : le premier est affiché. */
const SEARCH_TYPE_COUNT = 9;

/**
 * @param {import('../menuElements.js').ThemeContext} context
 * @returns {import('../drawList.js').Primitive[]}
 */
export function buildSearchPopupScene(context) {
  const { resolver } = context;
  return [
    ...underlying(buildSongScene(context)),
    ...backdropPrimitives(context, 'SongJumptoBackground'),
    ...numberedSections(resolver, 'SongJumptoStatic').flatMap((name) =>
      staticPrimitives(readStatic(context, name)),
    ),
    // Message affiché à l'ouverture (OnShow) : « Aucune chanson trouvée ».
    ...textPrimitives(
      readText(context, 'SongJumptoTextFound', context.translate('SONG_JUMPTO_NOSONGSFOUND')),
    ),
    ...numberedSections(resolver, 'SongJumptoText').flatMap((name) =>
      textPrimitives(readText(context, name)),
    ),
    ...(resolver.sectionList(SEARCH_FIELD_SECTION).length === 0
      ? []
      : buttonPrimitives(popupButton(context, SEARCH_FIELD_SECTION, EXAMPLE_SEARCH), true)),
    ...(resolver.sectionList(SEARCH_TYPE_SECTION).length === 0
      ? []
      : selectSlidePrimitives(readSelectSlide(context, SEARCH_TYPE_SECTION), {
          isSelected: false,
          option: context.translate('SONG_JUMPTO_TYPE1'),
          hasPrevious: false,
          hasNext: SEARCH_TYPE_COUNT > 1,
        })),
  ];
}
