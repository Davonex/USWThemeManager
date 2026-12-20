// @ts-check
/**
 * Fenêtre « Quitter le jeu ? » (TScreenPopupCheck, UScreenPopup.pas), affichée par-dessus
 * le menu principal (TMenu.CheckFadeTo) :
 * 1. le menu principal ;
 * 2. le voile [CheckPopupBackground] (Type = Fade : image `Tex`, ou couleur ColR/G/B, Alpha) ;
 * 3. statiques, textes ([CheckPopupText] = message, puis [CheckPopupText…]), deux boutons.
 * Le jeu impose les textes « Oui » / « Non » (SONG_MENU_YES / NO) à la place de ceux du
 * thème, et sélectionne « Non » (valeur par défaut false).
 * @module parsers/screens/quitPopup
 */
import { buttonPrimitives, staticPrimitives, textPrimitives } from '../drawList.js';
import { numberedSections, readButton, readStatic, readText } from '../menuElements.js';
import { readInherited, readInheritedFloat } from '../sectionResolver.js';
import { buildMainScene } from './mainScreen.js';

const SCREEN_WIDTH = 800;
const SCREEN_HEIGHT = 600;
/** Message demandé par le jeu quand on quitte (UMain.pas). */
const QUIT_MESSAGE = 'MSG_QUIT_USDX';
const BUTTONS = Object.freeze([
  { section: 'CheckPopupButton1', label: 'SONG_MENU_YES' },
  { section: 'CheckPopupButton2', label: 'SONG_MENU_NO' },
]);
/** ShowPopup(…, DefaultValue = false) : le second bouton (« Non ») est sélectionné. */
const SELECTED_BUTTON = 1;

/**
 * Voile entre l'écran et une fenêtre ([…Background], Type = Fade : image `Tex`, ou couleur
 * ColR/G/B, Alpha).
 * @param {import('../menuElements.js').ThemeContext} context
 * @param {string} [section]
 * @returns {import('../drawList.js').Primitive[]}
 */
export function backdropPrimitives(context, section = 'CheckPopupBackground') {
  const list = context.resolver.sectionList(section);
  if (list.length === 0) return [];
  /** @type {[number, number, number]} */
  const color = [
    readInheritedFloat(list, 'ColR', 1),
    readInheritedFloat(list, 'ColG', 1),
    readInheritedFloat(list, 'ColB', 1),
  ];
  const alpha = readInheritedFloat(list, 'Alpha', 1);
  const texture = readInherited(list, 'Tex');
  const area = { x: 0, y: 0, w: SCREEN_WIDTH, h: SCREEN_HEIGHT };
  if (texture === '') return [{ kind: 'rect', ...area, color, alpha }];
  return [
    {
      kind: 'image',
      texture,
      type: 'plain',
      ...area,
      color,
      alpha,
      crop: [0, 0, 1, 1],
      reflection: null,
    },
  ];
}

/** Texte que le jeu ajoute à un bouton sans texte (AddButtonText(14, 20, '')) : TText.Create. */
const GAME_BUTTON_TEXT = Object.freeze({ x: 14, y: 20, font: 0, style: 0, size: 30, align: 0 });

/**
 * Texte ajouté par le jeu à un bouton qui n'en a pas, modifiable : sa section
 * `<Bouton>Text1` n'existe pas encore, `create` l'écrit avec ces valeurs (et `Texts = 1` sur
 * le bouton, sans quoi le jeu ne la lirait pas). Blanc : ColR/G/B = 1 (ThemeLoadText met du
 * noir par défaut).
 * @param {string} section  Section du bouton.
 * @param {string} text  Texte déjà traduit.
 * @param {string} [textKey]  Clé de langue du texte, écrite dans `Text` à la création : sans
 *   elle, le bouton aurait un texte vide dans le thème et le jeu n'ajouterait plus le sien.
 *   Absente : `Text` n'est pas écrit (champ de recherche, vide à l'ouverture).
 * @returns {import('../menuElements.js').ThemeText}
 */
export function gameButtonText(section, text, textKey) {
  const { x, y, font, style, size, align } = GAME_BUTTON_TEXT;
  const textSection = `${section}Text1`;
  return {
    section: textSection,
    colorName: '',
    ...GAME_BUTTON_TEXT,
    text,
    color: /** @type {[number, number, number]} */ ([1, 1, 1]),
    reflection: false,
    reflectionSpacing: 0,
    w: 0,
    h: 0,
    create: {
      [section]: { Texts: '1' },
      [textSection]: {
        X: String(x),
        Y: String(y),
        Font: String(font),
        Style: String(style),
        Size: String(size),
        Align: String(align),
        ColR: '1',
        ColG: '1',
        ColB: '1',
        ...(textKey ? { Text: textKey } : {}),
      },
    },
  };
}

/**
 * Bouton d'une fenêtre avec le texte imposé par le jeu (le premier texte est remplacé ; sans
 * texte dans le thème, le jeu en ajoute un en 14 / 20, voir gameButtonText). Toujours visible.
 * @param {import('../menuElements.js').ThemeContext} context
 * @param {string} section
 * @param {string} text  Texte déjà traduit.
 * @returns {import('../menuElements.js').ThemeButton}
 */
export function popupButton(context, section, text) {
  const button = readButton(context, section);
  const [first, ...others] = button.texts;
  const firstText = first ? { ...first, text } : gameButtonText(section, text);
  // ShowPopup / MenuShow rendent ces boutons visibles.
  return { ...button, visible: true, texts: [firstText, ...others] };
}

/**
 * Texture du fond d'une fenêtre (Tex de son premier statique, ex. [CheckPopupStatic1] →
 * interface_dialog_background).
 * @param {import('../sectionResolver.js').SectionResolver} resolver
 * @param {string} [section]
 * @returns {string | null}
 */
export function dialogTexture(resolver, section = 'CheckPopupStatic1') {
  const list = resolver.sectionList(section);
  return list.length ? readInherited(list, 'Tex') || null : null;
}

/**
 * Écran situé sous une fenêtre : marqué `under` (l'interface peut le masquer) et jamais
 * modifiable depuis la fenêtre (ses textes perdent leur section).
 * @param {import('../drawList.js').Primitive[]} scene
 * @returns {import('../drawList.js').Primitive[]}
 */
export function underlying(scene) {
  return scene.map((primitive) =>
    primitive.kind === 'text'
      ? { ...primitive, section: null, under: true }
      : { ...primitive, under: true },
  );
}

/**
 * @param {import('../menuElements.js').ThemeContext} context
 * @returns {import('../drawList.js').Primitive[]}
 */
export function buildQuitPopupScene(context) {
  return [
    ...underlying(buildMainScene(context)),
    ...backdropPrimitives(context),
    ...numberedSections(context.resolver, 'CheckPopupStatic').flatMap((name) =>
      staticPrimitives(readStatic(context, name)),
    ),
    ...textPrimitives(readText(context, 'CheckPopupText', context.translate(QUIT_MESSAGE))),
    ...numberedSections(context.resolver, 'CheckPopupText').flatMap((name) =>
      textPrimitives(readText(context, name)),
    ),
    ...BUTTONS.flatMap((definition, index) =>
      buttonPrimitives(
        popupButton(context, definition.section, context.translate(definition.label)),
        index === SELECTED_BUTTON,
      ),
    ),
  ];
}
