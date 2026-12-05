// @ts-check
/**
 * Menu principal (UScreenMain.pas), dans l'ordre de dessin du jeu (TMenu.DrawFG) :
 * groupes de boutons, statiques, textes (description courte et longue, puis [MainText…]),
 * puis boutons. Le premier bouton (Chanter) est sélectionné, comme à l'ouverture.
 * @module parsers/screens/mainScreen
 */
import { buttonPrimitives, staticPrimitives, textPrimitives } from '../drawList.js';
import { numberedSections, readButton, readStatic, readText } from '../menuElements.js';

/** Boutons dans l'ordre de UScreenMain.Create, avec leur description (SetInteraction). */
const MAIN_BUTTONS = Object.freeze([
  { section: 'MainButtonSolo', description: 'SING_SING' },
  { section: 'MainButtonMulti', description: 'SING_MULTI' },
  { section: 'MainButtonJukebox', description: 'SING_JUKEBOX' },
  { section: 'MainButtonStats', description: 'SING_STATS' },
  { section: 'MainButtonEditor', description: 'SING_EDITOR' },
  { section: 'MainButtonOptions', description: 'SING_GAME_OPTIONS' },
  { section: 'MainButtonAbout', description: 'SING_ABOUT' },
  { section: 'MainButtonExit', description: 'SING_EXIT' },
]);

/** Bouton sélectionné à l'ouverture de l'écran (Interaction := 0). */
const SELECTED_BUTTON = 0;

/**
 * Groupes de boutons [MainButtonCollection1…] : présents tant que la section existe.
 * @param {import('../menuElements.js').ThemeContext} context
 * @returns {import('../drawList.js').Primitive[]}
 */
function collectionPrimitives(context) {
  const primitives = [];
  for (
    let index = 1;
    context.resolver.sectionState(`MainButtonCollection${index}`).exists;
    index++
  ) {
    const collection = readButton(context, `MainButtonCollection${index}`);
    // Un groupe n'a pas de parent et reste visible, même si sa section le cache.
    primitives.push(...buttonPrimitives({ ...collection, visible: true, parent: 0 }, false));
  }
  return primitives;
}

/**
 * @param {import('../menuElements.js').ThemeContext} context
 * @returns {import('../drawList.js').Primitive[]}
 */
export function buildMainScene(context) {
  const { description } = MAIN_BUTTONS[SELECTED_BUTTON];
  return [
    ...collectionPrimitives(context),
    ...numberedSections(context.resolver, 'MainStatic').flatMap((name) =>
      staticPrimitives(readStatic(context, name)),
    ),
    ...textPrimitives(readText(context, 'MainTextDescription', context.translate(description))),
    ...textPrimitives(
      readText(context, 'MainTextDescriptionLong', context.translate(`${description}_DESC`)),
    ),
    ...numberedSections(context.resolver, 'MainText').flatMap((name) =>
      textPrimitives(readText(context, name)),
    ),
    ...MAIN_BUTTONS.flatMap(({ section }, index) =>
      buttonPrimitives(readButton(context, section), index === SELECTED_BUTTON),
    ),
  ];
}
