// @ts-check
/**
 * Menu principal (UScreenMain.pas), dans l'ordre de dessin du jeu (TMenu.DrawFG) :
 * groupes de boutons, statiques, textes (description courte et longue, puis [MainText…]),
 * puis boutons. Le premier bouton (Chanter) est sélectionné, comme à l'ouverture.
 *
 * Groupes de boutons ([MainButtonCollection1…], ex. « Outils » de Modern) : un bouton y est
 * rattaché par `Parent = <numéro>` et reste caché tant que le groupe n'est pas sélectionné.
 * L'aperçu peut montrer un groupe « ouvert » (choix d'aperçu, jamais écrit) : le groupe et
 * son premier bouton (`FirstChild`) sélectionnés, ses boutons visibles, comme dans le jeu
 * quand on arrive sur le groupe (TMenu.SetInteraction, TButtonCollection.SetSelect).
 * Il peut aussi montrer n'importe quel bouton sélectionné (choix d'aperçu « Bouton
 * sélectionné ») : sa description s'affiche ; un bouton d'un groupe ouvre son groupe, comme
 * quand on y navigue au clavier.
 * @module parsers/screens/mainScreen
 */
import { buttonPrimitives, staticPrimitives, textPrimitives } from '../drawList.js';
import { numberedSections, readButton, readStatic, readText } from '../menuElements.js';
import { readInheritedInteger } from '../sectionResolver.js';
import { themeWarning } from '../themeWarning.js';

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
 * X à partir duquel un groupe est considéré comme masqué : le jeu ignore `Visible` pour un
 * groupe (UMenu.AddButtonCollection ne le recopie pas), on le cache en le sortant de l'écran.
 * Même valeur dans public/js/editState.js (HIDDEN_GROUP_X).
 */
export const HIDDEN_GROUP_X = -1000;

/**
 * @typedef {object} ButtonGroup
 * @property {number} index  Numéro du groupe (valeur de `Parent` de ses boutons).
 * @property {string} section  Ex. « MainButtonCollection1 ».
 * @property {string} label  Texte du groupe dans la langue du jeu (« Outils »), sinon la section.
 * @property {boolean} hasButtons  Au moins un bouton y est rattaché (sinon il ne mène à rien).
 * @property {boolean} hidden  Sorti de l'écran (X ≤ HIDDEN_GROUP_X).
 */

/** @param {import('../menuElements.js').ThemeContext} context */
const groupSections = (context) => {
  const sections = [];
  for (
    let index = 1;
    context.resolver.sectionState(`MainButtonCollection${index}`).exists;
    index++
  ) {
    sections.push(`MainButtonCollection${index}`);
  }
  return sections;
};

/**
 * Groupes de boutons du menu principal (TTheme.ThemeLoadButtonCollections : tant que la
 * section existe, dans le thème ou son BaseTheme).
 * @param {import('../menuElements.js').ThemeContext} context
 * @returns {ButtonGroup[]}
 */
export function mainGroups(context) {
  const buttons = MAIN_BUTTONS.map(({ section }) => readButton(context, section));
  return groupSections(context).map((section, at) => {
    const group = readButton(context, section);
    return {
      index: at + 1,
      section,
      label: group.texts.find((text) => text.text)?.text || section,
      hasButtons: buttons.some((button) => button.parent === at + 1),
      hidden: group.x <= HIDDEN_GROUP_X,
    };
  });
}

/**
 * @typedef {object} MainButtonChoice
 * @property {number} index  Rang du bouton dans l'écran (0 : Chanter).
 * @property {string} section  Ex. « MainButtonMulti ».
 * @property {string} label  Sa description dans la langue du jeu (« Chanter », « Fête »…).
 * @property {number} parent  Son groupe (`Parent`, 0 : aucun).
 * @property {boolean} selectable  Le jeu peut le sélectionner : visible hors groupe, ou
 *   rattaché à un groupe qui existe (un groupe ouvert montre tous ses boutons).
 */

/**
 * Boutons du menu principal, dans l'ordre de l'écran (liste « Bouton sélectionné »).
 * @param {import('../menuElements.js').ThemeContext} context
 * @returns {MainButtonChoice[]}
 */
export function mainButtons(context) {
  const groups = mainGroups(context);
  return MAIN_BUTTONS.map(({ section, description }, index) => {
    const { parent, visible } = readButton(context, section);
    return {
      index,
      section,
      label: context.translate(description),
      parent,
      selectable: parent === 0 ? visible : groups.some((group) => group.index === parent),
    };
  });
}

/**
 * Bouton à montrer sélectionné : rang (entier) d'un bouton que le jeu peut sélectionner,
 * sinon null (rien de choisi : l'écran tel qu'à son ouverture, ou le groupe ouvert).
 * @param {unknown} value  Paramètre `button` de l'aperçu (texte ou nombre).
 * @param {MainButtonChoice[]} buttons
 * @returns {number | null}
 */
export function selectedButton(value, buttons) {
  const index = typeof value === 'string' && /^\d+$/.test(value) ? Number(value) : value;
  if (!Number.isInteger(index)) return null;
  return buttons.some((button) => button.index === index && button.selectable)
    ? /** @type {number} */ (index)
    : null;
}

/**
 * Groupe à montrer ouvert : numéro (entier) d'un groupe qui a des boutons, sinon 0 (aucun).
 * Un groupe sans bouton ne peut pas être sélectionné dans le jeu.
 * @param {unknown} value  Paramètre `group` de l'aperçu (texte ou nombre).
 * @param {ButtonGroup[]} groups
 * @returns {number}
 */
export function openGroup(value, groups) {
  const index = typeof value === 'string' && /^\d+$/.test(value) ? Number(value) : value;
  if (!Number.isInteger(index)) return 0;
  return groups.some((group) => group.index === index && group.hasButtons)
    ? /** @type {number} */ (index)
    : 0;
}

/**
 * Avertissements sur les groupes : groupe visible sans bouton (dessiné, mais ne mène à
 * rien), bouton rattaché à un groupe qui n'existe pas (le jeu lit alors hors du tableau des
 * groupes, UMenu.AddButton).
 * @param {import('../menuElements.js').ThemeContext} context
 * @returns {import('../themeWarning.js').ThemeWarning[]}
 */
export function buttonGroupWarnings(context) {
  const groups = mainGroups(context);
  const warnings = groups
    .filter((group) => !group.hasButtons && !group.hidden)
    .map(({ section, label }) =>
      themeWarning(
        'EMPTY_BUTTON_GROUP',
        `Button group [${section}] has no button: it is drawn but leads nowhere`,
        { section, label },
      ),
    );
  for (const { section } of MAIN_BUTTONS) {
    const { parent } = readButton(context, section);
    if (parent !== 0 && !groups.some((group) => group.index === parent)) {
      warnings.push(
        themeWarning('UNKNOWN_BUTTON_GROUP', `[${section}] Parent = ${parent}: no such group`, {
          section,
          parent,
        }),
      );
    }
  }
  return warnings;
}

/**
 * Bouton sélectionné quand le groupe `group` est ouvert : `FirstChild` (numéro du bouton
 * dans l'ordre de l'écran, à partir de 1) s'il appartient au groupe, sinon son premier bouton.
 * @param {import('../menuElements.js').ThemeContext} context
 * @param {import('../menuElements.js').ThemeButton[]} buttons
 * @param {number} group
 */
function groupSelection(context, buttons, group) {
  const list = context.resolver.sectionList(`MainButtonCollection${group}`);
  const firstChild = readInheritedInteger(list, 'FirstChild', 0) - 1;
  if (buttons[firstChild]?.parent === group) return firstChild;
  return buttons.findIndex((button) => button.parent === group);
}

/**
 * @param {import('../menuElements.js').ThemeContext} context
 * @param {number} [group]  Groupe montré ouvert (0 : aucun, l'écran tel qu'à son ouverture).
 * @param {unknown} [button]  Bouton montré sélectionné (rang, voir selectedButton) :
 *   prioritaire sur `group` ; un bouton d'un groupe ouvre ce groupe.
 * @returns {import('../drawList.js').Primitive[]}
 */
export function buildMainScene(context, group = 0, button = null) {
  const buttons = MAIN_BUTTONS.map(({ section }) => readButton(context, section));
  const chosen = selectedButton(button, mainButtons(context));
  const opened = chosen !== null ? buttons[chosen].parent : openGroup(group, mainGroups(context));
  const selected =
    chosen !== null ? chosen : opened ? groupSelection(context, buttons, opened) : SELECTED_BUTTON;
  const { description } = MAIN_BUTTONS[selected];
  return [
    // Un groupe n'a pas de parent et reste visible, même si sa section le cache.
    ...groupSections(context).flatMap((section, at) =>
      buttonPrimitives(
        { ...readButton(context, section), visible: true, parent: 0 },
        at + 1 === opened,
      ),
    ),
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
    ...buttons.flatMap((button, index) =>
      buttonPrimitives(button, index === selected, opened !== 0 && button.parent === opened),
    ),
  ];
}
