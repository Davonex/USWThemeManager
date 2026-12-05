// @ts-check
/**
 * Écran de chargement (UScreenLoading.pas) : statiques et textes [Loading…].
 * Les deux premières statiques sont les barres de progression : le jeu les affiche à
 * moitié transparentes et ajoute par-dessus une copie remplie selon l'avancement.
 * L'aperçu les montre à mi-chargement.
 * @module parsers/screens/loadingScreen
 */
import { staticPrimitives, textPrimitives } from '../drawList.js';
import { numberedSections, readStatic, readText } from '../menuElements.js';

/** Avancement affiché pour les barres de progression de l'aperçu. */
export const PREVIEW_PROGRESS = 0.5;
const PROGRESS_BAR_COUNT = 2;
const BASE_BAR_ALPHA_RATIO = 0.5;

/**
 * @param {import('../menuElements.js').ThemeContext} context
 * @returns {import('../drawList.js').Primitive[]}
 */
export function buildLoadingScene(context) {
  const statics = numberedSections(context.resolver, 'LoadingStatic').map((name) =>
    readStatic(context, name),
  );
  const bars = statics.slice(0, PROGRESS_BAR_COUNT);
  return [
    ...statics.flatMap((element, index) =>
      staticPrimitives(
        element,
        index < PROGRESS_BAR_COUNT ? { alpha: element.alpha * BASE_BAR_ALPHA_RATIO } : {},
      ),
    ),
    // Copies remplies des barres, ajoutées après les statiques du thème
    ...bars.flatMap((element) => staticPrimitives(element, { widthRatio: PREVIEW_PROGRESS })),
    ...numberedSections(context.resolver, 'LoadingText').flatMap((name) =>
      textPrimitives(readText(context, name)),
    ),
  ];
}
