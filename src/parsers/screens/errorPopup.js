// @ts-check
/**
 * Fenêtre d'erreur (TScreenPopupError, UScreenPopup.pas), affichée ici par-dessus le menu
 * principal avec le message « Chansons introuvables » (ERROR_NO_SONGS, UScreenMain.pas) :
 * 1. le menu principal ; 2. le voile [ErrorPopupBackground] ;
 * 3. statiques, textes ([ErrorPopupText] = message, puis [ErrorPopupText…]), bouton OK.
 * Le jeu impose le titre du premier texte numéroté (MSG_ERROR_TITLE) et le texte « OK »
 * (non traduit) du bouton, qui est sélectionné.
 * @module parsers/screens/errorPopup
 */
import { buttonPrimitives, staticPrimitives, textPrimitives } from '../drawList.js';
import { numberedSections, readStatic, readText } from '../menuElements.js';
import { buildMainScene } from './mainScreen.js';
import { backdropPrimitives, popupButton, underlying } from './quitPopup.js';

/** Statique qui porte l'image de fond de la fenêtre. */
export const ERROR_DIALOG_SECTION = 'ErrorPopupStatic1';
/** Exemple de message : le jeu l'affiche quand aucune chanson n'est chargée. */
const ERROR_MESSAGE = 'ERROR_NO_SONGS';

/**
 * @param {import('../menuElements.js').ThemeContext} context
 * @returns {import('../drawList.js').Primitive[]}
 */
export function buildErrorPopupScene(context) {
  const [titleSection, ...otherTexts] = numberedSections(context.resolver, 'ErrorPopupText');
  return [
    ...underlying(buildMainScene(context)),
    ...backdropPrimitives(context, 'ErrorPopupBackground'),
    ...numberedSections(context.resolver, 'ErrorPopupStatic').flatMap((name) =>
      staticPrimitives(readStatic(context, name)),
    ),
    ...textPrimitives(readText(context, 'ErrorPopupText', context.translate(ERROR_MESSAGE))),
    // TScreenPopupError.Create : Text[1] (premier texte numéroté) = MSG_ERROR_TITLE.
    ...(titleSection
      ? textPrimitives(readText(context, titleSection, context.translate('MSG_ERROR_TITLE')))
      : []),
    ...otherTexts.flatMap((name) => textPrimitives(readText(context, name))),
    ...buttonPrimitives(popupButton(context, 'ErrorPopupButton1', 'OK'), true),
  ];
}
