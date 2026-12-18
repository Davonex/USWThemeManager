// @ts-check
/**
 * Noms des joueurs (UScreenName.pas), à l'ouverture : joueur 1 courant, liste du nombre de
 * joueurs sélectionnée (Interaction 0), réglages par défaut d'UIni (noms « Player<n> »,
 * couleurs DefaultPlayerColors, niveau Moyen). Le nombre de joueurs est un choix d'aperçu
 * (`context.players`, comme l'écran Score).
 *
 * TScreenName.Draw ne suit pas TMenu.DrawFG : boutons, listes de choix, images fixes, puis
 * textes (les images après les boutons, « à cause du mélange des couleurs »).
 * Avatars : ceux du joueur sont des fichiers du jeu, pas du thème ; l'aperçu montre l'image
 * « sans avatar » du skin (NoAvatar_P<n>), teintée de la couleur du joueur, à chaque place
 * du carrousel (choix de l'outil) et dans les emplacements.
 * @module parsers/screens/nameScreen
 */
import { gamePlayerColor } from '../colorTable.js';
import {
  buttonPrimitives,
  selectSlidePrimitives,
  staticPrimitives,
  textPrimitives,
} from '../drawList.js';
import {
  numberedSections,
  readButton,
  readSelectSlide,
  readStatic,
  readText,
} from '../menuElements.js';
import { readInheritedInteger } from '../sectionResolver.js';
import { avatarPrimitives, PLAYER_COUNTS, playerCount } from './scoreScreen.js';

/** Couleur de chaque joueur (UIni : DefaultPlayerColors, index de GetPlayerColor). */
const DEFAULT_PLAYER_COLORS = Object.freeze([1, 4, 3, 2, 5, 6]);
/** Niveau par défaut d'un joueur (UIni : PlayerLevel = 1, Moyen). */
const DEFAULT_LEVEL = 'OPTION_VALUE_MEDIUM';
/** Couleurs proposées (IPlayerColorTranslated) : le joueur 1 a la première, bleu. */
const PLAYER_COLOR_NAMES = Object.freeze(['OPTION_VALUE_BLUE']);
/** Nombre de choix des listes Couleur (16) et Niveau (3), pour les flèches. */
const COLOR_CHOICES = 16;
const LEVEL_CHOICES = 3;
/** Facteur d'écart du carrousel selon le nombre d'avatars visibles (SetAvatarScroll). */
const SCROLL_FACTORS = Object.freeze({ 1: 0, 3: 1, 5: 1.5 });
/** Luminosité des avatars du carrousel : celui du joueur, les autres. */
const AVATAR_INT = Object.freeze({ current: 1, other: 0.7 });

/**
 * @param {import('../menuElements.js').ThemeContext} context
 * @returns {import('../drawList.js').Primitive[]}
 */
export function buildNameScene(context) {
  const players = playerCount(context.players);
  const player1 = DEFAULT_PLAYER_COLORS[0];
  const dark = gamePlayerColor(player1);
  const light = gamePlayerColor(player1, true);
  /** PlayerColorButton : couleur claire si sélectionné, foncée sinon. */
  const playerColored = (/** @type {import('../menuElements.js').ThemeButton} */ button) => ({
    ...button,
    color: light,
    dColor: dark,
    int: 1,
    dInt: 1,
  });

  const slots = Array.from({ length: players }, (_, index) => index + 1).filter(
    (slot) => context.resolver.sectionList(`NamePlayerSelectStatic${slot}`).length > 0,
  );
  const firstSlotX = readInheritedInteger(
    context.resolver.sectionList('NamePlayerSelectStatic1'),
    'X',
    0,
  );

  // Boutons : cadre du joueur courant (décalé sur son emplacement), avatar, nom, carrousel.
  const current = readButton(context, 'NamePlayerSelectCurrent');
  const name = playerColored(readButton(context, 'NamePlayerButtonName'));
  const buttons = [
    // Le jeu ajoute lui-même le X de l'emplacement (ChangeSelectPlayerPosition) : l'éditeur
    // garde la valeur du thème.
    ...buttonPrimitives({ ...current, x: current.x + firstSlotX }, false).map((primitive) =>
      primitive.kind === 'image' && primitive.editable
        ? { ...primitive, editable: { ...primitive.editable, x: current.x } }
        : primitive,
    ),
    ...buttonPrimitives(playerColored(readButton(context, 'NamePlayerButtonAvatar')), false),
    ...buttonPrimitives(
      {
        ...name,
        texts: name.texts.map((text, index) => (index === 0 ? { ...text, text: 'Player1' } : text)),
      },
      false,
    ),
    ...carouselPrimitives(context, dark),
  ];

  /**
   * Liste de choix à une seule valeur avec flèches (oneItemOnly / showArrows imposés).
   * @param {string} section
   * @param {string} option
   * @param {number} index  Rang du choix affiché.
   * @param {number} count  Nombre de choix.
   * @param {boolean} isSelected
   * @param {boolean} [isPlayerColored]  Fond aux couleurs du joueur (PlayerColorButton).
   */
  const slide = (section, option, index, count, isSelected, isPlayerColored = false) => {
    if (context.resolver.sectionList(section).length === 0) return [];
    const read = readSelectSlide(context, section);
    const colors = isPlayerColored
      ? { ...read.colors, sbg: { color: light, dColor: dark, int: 1, dInt: 1 } }
      : read.colors;
    return selectSlidePrimitives(
      { ...read, colors, oneItemOnly: true, showArrows: true },
      { isSelected, option, hasPrevious: index > 0, hasNext: index < count - 1 },
    );
  };
  const countIndex = PLAYER_COUNTS.indexOf(players);
  const selects = [
    ...slide('NameSelectPlayerCount', String(players), countIndex, PLAYER_COUNTS.length, true),
    ...slide(
      'NameSelectPlayerColor',
      context.translate(PLAYER_COLOR_NAMES[0]),
      0,
      COLOR_CHOICES,
      false,
      true,
    ),
    ...slide(
      'NameSelectPlayerLevel',
      context.translate(DEFAULT_LEVEL),
      1,
      LEVEL_CHOICES,
      false,
      true,
    ),
  ];

  // Images fixes : celles du thème, puis pour chaque emplacement son avatar et son cadre.
  const statics = [
    ...numberedSections(context.resolver, 'NameStatic').flatMap((section) =>
      staticPrimitives(readStatic(context, section)),
    ),
    ...slots.flatMap((slot) => [
      ...avatarPrimitives(
        context,
        `NamePlayerSelectStatic${slot}Avatar`,
        slot,
        gamePlayerColor(DEFAULT_PLAYER_COLORS[slot - 1]),
      ),
      // Cadre teinté de la couleur du joueur par le jeu (PlayerColorButton), pas de `Color`.
      ...staticPrimitives({
        ...readStatic(context, `NamePlayerSelectStatic${slot}`),
        color: gamePlayerColor(DEFAULT_PLAYER_COLORS[slot - 1]),
      }),
    ]),
  ];

  const texts = [
    ...numberedSections(context.resolver, 'NameText').flatMap((section) =>
      textPrimitives(readText(context, section)),
    ),
    ...slots.flatMap((slot) =>
      textPrimitives(readText(context, `NamePlayerSelectStatic${slot}Text`, `Player${slot}`)),
    ),
  ];

  return [...buttons, ...selects, ...statics, ...texts];
}

/**
 * Carrousel des avatars (SetAvatarScroll), centré sur celui du joueur 1 : `Count` places
 * (`NamePlayerScrollAvatar`), dans l'ordre des boutons du jeu (le sien, ceux qui suivent,
 * puis ceux qui précèdent). La place du centre a exactement la position et la taille du
 * modèle `NamePlayerAvatar` : c'est elle qui le rend modifiable (réglages d'un avatar).
 * @param {import('../menuElements.js').ThemeContext} context
 * @param {[number, number, number]} color  Couleur du joueur 1.
 * @returns {import('../drawList.js').ImagePrimitive[]}
 */
function carouselPrimitives(context, color) {
  const template = readStatic(context, 'NamePlayerAvatar');
  if (template.w <= 0 || template.h <= 0) return [];
  const scroll = context.resolver.sectionList('NamePlayerScrollAvatar');
  const visible = readInheritedInteger(scroll, 'Count', 5);
  const distance = readInheritedInteger(scroll, 'Distance', 40);
  const factor = SCROLL_FACTORS[/** @type {keyof typeof SCROLL_FACTORS} */ (visible)] ?? 0;
  const half = Math.floor((visible - 1) / 2);
  const positions = [
    ...Array.from({ length: half + 1 }, (_, index) => index),
    ...Array.from({ length: half }, (_, index) => index - half),
  ];
  // Zone modifiable du modèle (comme l'avatar de l'écran Score).
  const editable = staticPrimitives({
    ...template,
    section: 'NamePlayerAvatar',
    texture: 'NoAvatar_P1',
    type: 'transparent',
  }).find((primitive) => primitive.kind === 'image' && primitive.editable);
  const templateEditable =
    editable?.kind === 'image' && editable.editable
      ? { ...editable.editable, kind: /** @type {const} */ ('avatar') }
      : null;
  return positions.map((pos) => {
    const angle = visible > 1 ? (Math.PI * pos) / visible : 0;
    const w = Math.abs(template.w * Math.cos(angle * 0.8));
    const h = Math.abs(template.h * Math.cos(angle * 0.8));
    const padding = (w - template.w) / 2;
    const intensity = pos === 0 ? AVATAR_INT.current : AVATAR_INT.other;
    return {
      kind: /** @type {const} */ ('image'),
      texture: 'NoAvatar_P1',
      type: /** @type {const} */ ('transparent'),
      x: template.x + (template.w * factor + distance) * Math.sin(angle * 1.3) * 0.9 - padding,
      y: template.y + (template.h - Math.abs(template.h * Math.cos(angle))) * 0.5,
      w,
      h,
      color: /** @type {[number, number, number]} */ (color.map((c) => c * intensity)),
      alpha: 1,
      crop: /** @type {[number, number, number, number]} */ ([0, 0, 1, 1]),
      reflection: { spacing: 2 },
      ...(pos === 0 && templateEditable ? { editable: templateEditable } : {}),
    };
  });
}
