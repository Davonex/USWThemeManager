// @ts-check
/**
 * Écran À propos, à l'ouverture (UScreenAbout.pas), dans l'ordre de TMenu.DrawFG : images
 * fixes, textes, boutons. Le texte de présentation est ajouté avant LoadFromTheme : il passe
 * avant les textes numérotés. Crédits est sélectionné (Interaction 0).
 * Les crédits (texte anglais écrit dans le code du jeu) ne sont pas montrés.
 * @module parsers/screens/aboutScreen
 */
import { buttonPrimitives, textPrimitives } from '../drawList.js';
import { readButton, readText } from '../menuElements.js';
import { basicElements } from './partyScreens.js';

/** @typedef {import('../menuElements.js').ThemeContext} ThemeContext */
/** @typedef {import('../drawList.js').Primitive} Primitive */

/** Boutons dans l'ordre de TScreenAbout.Create. */
const ABOUT_BUTTONS = Object.freeze(['AboutMainButtonCredits', 'AboutMainButtonExit']);

/**
 * @param {ThemeContext} context
 * @returns {Primitive[]}
 */
export function buildAboutScene(context) {
  const { resolver } = context;
  const { statics, texts } = basicElements(context, 'AboutMain');
  // OnShow → SetOverview : présentation traduite (ABOUT_OVERVIEW).
  const overview =
    resolver.sectionList('AboutMainTextOverview').length === 0
      ? []
      : textPrimitives(
          readText(context, 'AboutMainTextOverview', context.translate('ABOUT_OVERVIEW')),
        );
  return [
    ...statics,
    ...overview,
    ...texts,
    ...ABOUT_BUTTONS.flatMap((section, index) =>
      resolver.sectionList(section).length === 0
        ? []
        : buttonPrimitives(readButton(context, section), index === 0),
    ),
  ];
}
