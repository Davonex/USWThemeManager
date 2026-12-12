// @ts-check
/**
 * Pause pendant le chant (touche P, UScreenSingView.pas) : l'écran de chant, puis l'image
 * fixe [PausePopUpStatic] dessinée par-dessus. Pas de voile ni de texte.
 * @module parsers/screens/pausePopup
 */
import { staticPrimitives } from '../drawList.js';
import { readStatic } from '../menuElements.js';
import { underlying } from './quitPopup.js';
import { buildSingScene } from './singScreen.js';

/**
 * @param {import('../menuElements.js').ThemeContext} context
 * @returns {import('../drawList.js').Primitive[]}
 */
export function buildPausePopupScene(context) {
  const hasPause = context.resolver.sectionList('PausePopUpStatic').length > 0;
  return [
    ...underlying(buildSingScene(context)),
    ...(hasPause ? staticPrimitives(readStatic(context, 'PausePopUpStatic')) : []),
  ];
}
