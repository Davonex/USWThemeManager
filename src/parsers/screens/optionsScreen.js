// @ts-check
/**
 * Grille principale des options (UScreenOptions.pas), dans l'ordre de dessin du jeu :
 * statiques, textes (description du bouton sélectionné, puis [OptionsText…]), boutons.
 * Le premier bouton (Jeu) est sélectionné, comme à l'ouverture.
 * @module parsers/screens/optionsScreen
 */
import { buttonPrimitives, staticPrimitives, textPrimitives } from '../drawList.js';
import { numberedSections, readButton, readStatic, readText } from '../menuElements.js';

/** Boutons dans l'ordre de TScreenOptions.Create, avec leur description (SING_OPTIONS_…). */
const OPTIONS_BUTTONS = Object.freeze([
  { section: 'OptionsButtonGame', description: 'SING_OPTIONS_GAME_DESC' },
  { section: 'OptionsButtonGraphics', description: 'SING_OPTIONS_GRAPHICS_DESC' },
  { section: 'OptionsButtonSound', description: 'SING_OPTIONS_SOUND_DESC' },
  { section: 'OptionsButtonInput', description: 'SING_OPTIONS_INPUT_DESC' },
  { section: 'OptionsButtonLyrics', description: 'SING_OPTIONS_LYRICS_DESC' },
  { section: 'OptionsButtonThemes', description: 'SING_OPTIONS_THEMES_DESC' },
  { section: 'OptionsButtonRecord', description: 'SING_OPTIONS_RECORD_DESC' },
  { section: 'OptionsButtonAdvanced', description: 'SING_OPTIONS_ADVANCED_DESC' },
  { section: 'OptionsButtonNetwork', description: 'SING_OPTIONS_NETWORK_DESC' },
  { section: 'OptionsButtonWebcam', description: 'SING_OPTIONS_WEBCAM_DESC' },
  { section: 'OptionsButtonJukebox', description: 'SING_OPTIONS_JUKEBOX_DESC' },
  { section: 'OptionsButtonExit', description: 'SING_OPTIONS_EXIT' },
]);

/** Bouton sélectionné à l'ouverture de l'écran (Interaction := 0). */
const SELECTED_BUTTON = 0;

/**
 * Texte que le jeu ajoute à un bouton sans texte dans le thème (AddButtonChecked) :
 * décalé de 14 / 20 px, police 0 normale, taille 30, blanc, aligné à gauche.
 * @param {string} text
 * @returns {import('../menuElements.js').ThemeText}
 */
const defaultButtonText = (text) => ({
  section: null,
  colorName: '',
  x: 14,
  y: 20,
  font: 0,
  style: 0,
  size: 30,
  align: 0,
  text,
  color: [1, 1, 1],
  reflection: false,
  reflectionSpacing: 0,
  w: 0,
  h: 0,
});

/**
 * @param {import('../menuElements.js').ThemeContext} context
 * @returns {import('../drawList.js').Primitive[]}
 */
export function buildOptionsScene(context) {
  const { description } = OPTIONS_BUTTONS[SELECTED_BUTTON];
  return [
    ...numberedSections(context.resolver, 'OptionsStatic').flatMap((name) =>
      staticPrimitives(readStatic(context, name)),
    ),
    ...textPrimitives(readText(context, 'OptionsTextDescription', context.translate(description))),
    ...numberedSections(context.resolver, 'OptionsText').flatMap((name) =>
      textPrimitives(readText(context, name)),
    ),
    ...OPTIONS_BUTTONS.flatMap(({ section, description: buttonDescription }, index) => {
      const button = readButton(context, section);
      const texts =
        button.texts.length > 0
          ? button.texts
          : [defaultButtonText(context.translate(buttonDescription))];
      return buttonPrimitives({ ...button, texts }, index === SELECTED_BUTTON);
    }),
  ];
}
