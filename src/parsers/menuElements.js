// @ts-check
/**
 * Lecture des éléments d'écran d'un thème (statiques, textes, boutons), comme
 * TTheme.ThemeLoadStatic / ThemeLoadText / ThemeLoadButton d'USDX.
 * Les couleurs sont résolues en RVB (0 à 1) avec la table du thème.
 * @module parsers/menuElements
 */
import {
  readInherited,
  readInheritedBoolean,
  readInheritedFloat,
  readInheritedInteger,
} from './sectionResolver.js';

/** @typedef {[number, number, number]} Rgb01 */
/** @typedef {'plain' | 'transparent' | 'colorized'} TextureType */

const TEXTURE_TYPES = /** @type {const} */ (['plain', 'transparent', 'colorized']);
const DEFAULT_REFLECTION_SPACING = 15;

/**
 * @typedef {object} ThemeContext
 * @property {import('./sectionResolver.js').SectionResolver} resolver
 * @property {Map<string, import('./colorTable.js').Rgb>} colors
 * @property {(id: string) => string} translate  Textes du jeu (fichier de langue).
 * @property {Set<string>} [usedColors]  Rempli avec les noms de couleurs réellement utilisés.
 * @property {unknown} [rating]  Écran Score : note à montrer (0 à 7, voir ratingIndex).
 * @property {unknown} [players]  Écran Score : nombre de joueurs (1, 2, 3, 4 ou 6, voir
 *   playerCount).
 * @property {unknown} [group]  Menu principal : groupe de boutons montré ouvert (voir openGroup).
 * @property {unknown} [button]  Menu principal : bouton montré sélectionné (voir
 *   selectedButton).
 * @property {unknown} [stat]  Statistiques : Détail : type de liste (0 à 3, voir statType).
 * @property {import('./helpFile.js').HelpEntry | null} [help]  Popup Aide : aide du menu
 *   principal (ID_001) dans la langue du jeu.
 * @property {boolean} [revealHidden]  Boutons cachés (`Visible = 0`) lus comme visibles :
 *   seconde construction qui trouve les éléments masqués (parsers/hiddenElements.js).
 */

/**
 * @typedef {object} ThemeStatic
 * @property {string} [section]  Section du thème (absente : image ajoutée ou modifiée par
 *   l'aperçu, non modifiable dans l'éditeur).
 * @property {string} [colorName]  Nom de couleur `Color` (vide si aucun ou inconnu).
 * @property {string} texture
 * @property {number} x
 * @property {number} y
 * @property {number} w
 * @property {number} h
 * @property {number} alpha
 * @property {TextureType} type
 * @property {Rgb01} color
 * @property {[number, number, number, number]} crop  TexX1, TexY1, TexX2, TexY2.
 * @property {boolean} reflection
 * @property {number} reflectionSpacing
 */

/**
 * @typedef {object} ThemeText
 * @property {string | null} section  Section du thème (null : texte ajouté par le jeu).
 * @property {string} colorName  Nom de couleur (`Color`), vide si couleur en ColR/ColG/ColB.
 * @property {number} x
 * @property {number} y
 * @property {number} font
 * @property {number} style  0 normal, 1 gras, 2 contour, 3 gras haute résolution.
 * @property {number} size
 * @property {number} align  0 gauche, 1 centre, 2 droite.
 * @property {number} w  Largeur : au-delà, retour à la ligne entre les mots (0 = une ligne).
 * @property {number} h  Hauteur : si les lignes dépassent, la taille diminue (0 = libre).
 * @property {string} text   Déjà traduit.
 * @property {string} [textId]  Valeur de `Text` dans le thème (identifiant de traduction).
 * @property {Record<string, Record<string, string>>} [create]  Texte ajouté par le jeu à un
 *   bouton qui n'en a pas (AddButtonText) : modifications qui l'écrivent dans le thème avec
 *   ses valeurs actuelles (`Texts` du bouton, section `<Bouton>Text1`). L'éditeur les ajoute
 *   avant la première modification de ce texte.
 * @property {Rgb01} color
 * @property {boolean} reflection
 * @property {number} reflectionSpacing
 */

/**
 * @typedef {object} ThemeButton
 * @property {string} section  Nom de la section du bouton.
 * @property {boolean} visible
 * @property {string} texture
 * @property {TextureType} type
 * @property {number} x
 * @property {number} y
 * @property {number} w
 * @property {number} h
 * @property {number} selectW
 * @property {number} selectH
 * @property {Rgb01} color   Couleur sélectionné (Color).
 * @property {Rgb01} dColor  Couleur non sélectionné (DColor).
 * @property {string} colorName   Nom de couleur `Color` (vide si aucun ou inconnu).
 * @property {string} dColorName  Nom de couleur `DColor`.
 * @property {number} int
 * @property {number} dInt
 * @property {boolean} reflection
 * @property {number} reflectionSpacing
 * @property {number} deselectReflectionSpacing
 * @property {boolean} fade
 * @property {boolean} fadeText
 * @property {string} fadeTexture
 * @property {number} fadeTexturePosition  0 haut, 1 gauche, 2 bas, 3 droite.
 * @property {number} parent  Groupe de boutons parent (0 = aucun : bouton toujours visible).
 * @property {ThemeText[]} texts  Positions relatives au bouton.
 * @property {string[]} [hiddenTexts]  Sections de texte désactivées (`Enabled = 0`) : le jeu
 *   ne les charge pas (TTheme.ThemeLoadButton).
 */

/**
 * @param {string} value
 * @returns {TextureType}
 */
function textureType(value) {
  const type = /** @type {TextureType} */ (value.toLowerCase());
  return TEXTURE_TYPES.includes(type) ? type : 'plain';
}

/**
 * Couleur nommée (`key` = « Color » ou « DColor ») si elle existe, sinon `fallback`.
 * @param {ThemeContext} context
 * @param {import('./sectionResolver.js').SectionRef[]} list
 * @param {string} key
 * @param {Rgb01} fallback
 * @returns {Rgb01}
 */
function namedColor(context, list, key, fallback) {
  const name = readInherited(list, key);
  const color = context.colors.get(name);
  if (!color) return fallback;
  context.usedColors?.add(name);
  return [color.r, color.g, color.b];
}

/**
 * Composantes ColR / ColG / ColB (ou DColR…) d'une section.
 * @param {import('./sectionResolver.js').SectionRef[]} list
 * @param {string} prefix  « Col » ou « DCol ».
 * @param {number} defaultValue
 * @returns {Rgb01}
 */
function componentColor(list, prefix, defaultValue) {
  return [
    readInheritedFloat(list, `${prefix}R`, defaultValue),
    readInheritedFloat(list, `${prefix}G`, defaultValue),
    readInheritedFloat(list, `${prefix}B`, defaultValue),
  ];
}

/**
 * Section statique (image). La couleur n'est lue que par son nom : sans `Color`,
 * USDX garde du noir (l'image est alors multipliée par noir).
 * @param {ThemeContext} context
 * @param {string} name
 * @returns {ThemeStatic}
 */
export function readStatic(context, name) {
  const list = context.resolver.sectionList(name);
  const colorName = readInherited(list, 'Color');
  return {
    section: name,
    colorName: context.colors.has(colorName) ? colorName : '',
    texture: readInherited(list, 'Tex'),
    x: readInheritedInteger(list, 'X', 0),
    y: readInheritedInteger(list, 'Y', 0),
    w: readInheritedInteger(list, 'W', 0),
    h: readInheritedInteger(list, 'H', 0),
    alpha: readInheritedFloat(list, 'Alpha', 1),
    type: textureType(readInherited(list, 'Type')),
    color: namedColor(context, list, 'Color', [0, 0, 0]),
    crop: [
      readInheritedFloat(list, 'TexX1', 0),
      readInheritedFloat(list, 'TexY1', 0),
      readInheritedFloat(list, 'TexX2', 1),
      readInheritedFloat(list, 'TexY2', 1),
    ],
    reflection: readInheritedBoolean(list, 'Reflection', false),
    reflectionSpacing: readInheritedFloat(list, 'ReflectionSpacing', DEFAULT_REFLECTION_SPACING),
  };
}

/**
 * Section texte. `overrideText` remplace le texte du thème (textes remplis par le jeu).
 * @param {ThemeContext} context
 * @param {string} name
 * @param {string} [overrideText]
 * @returns {ThemeText}
 */
export function readText(context, name, overrideText) {
  const list = context.resolver.sectionList(name);
  const colorName = readInherited(list, 'Color');
  return {
    section: list.length > 0 ? name : null,
    colorName: context.colors.has(colorName) ? colorName : '',
    x: readInheritedInteger(list, 'X', 0),
    y: readInheritedInteger(list, 'Y', 0),
    font: readInheritedInteger(list, 'Font', 0),
    style: readInheritedInteger(list, 'Style', 0),
    size: readInheritedInteger(list, 'Size', 0),
    align: readInheritedInteger(list, 'Align', 0),
    w: readInheritedInteger(list, 'W', 0),
    h: readInheritedInteger(list, 'H', 0),
    text: overrideText ?? context.translate(readInherited(list, 'Text')),
    textId: readInherited(list, 'Text'),
    color: namedColor(context, list, 'Color', componentColor(list, 'Col', 0)),
    reflection: readInheritedBoolean(list, 'Reflection', false),
    reflectionSpacing: readInheritedFloat(list, 'ReflectionSpacing', 0),
  };
}

/**
 * Section bouton et ses textes (`<nom>Text1`…). Un bouton absent ou désactivé est invisible.
 * @param {ThemeContext} context
 * @param {string} name
 * @returns {ThemeButton}
 */
export function readButton(context, name) {
  const { resolver } = context;
  const state = resolver.sectionState(name);
  const list = resolver.sectionList(name);
  const w = readInheritedInteger(list, 'W', 0);
  const h = readInheritedInteger(list, 'H', 0);
  const reflectionSpacing = readInheritedFloat(list, 'ReflectionSpacing', 15);
  const textCount = readInheritedInteger(list, 'Texts', 0);
  /** @type {ThemeText[]} */
  const texts = [];
  /** @type {string[]} */
  const hiddenTexts = [];
  for (let index = 1; index <= textCount; index++) {
    const textName = `${name}Text${index}`;
    const textState = resolver.sectionState(textName);
    if (textState.exists && textState.isEnabled) texts.push(readText(context, textName));
    else if (textState.exists) hiddenTexts.push(textName);
  }
  const fadeTexturePosition = readInheritedInteger(list, 'FadeTexPos', 0);
  const colorName = readInherited(list, 'Color');
  const dColorName = readInherited(list, 'DColor');
  return {
    section: name,
    // Éléments masqués montrés par l'éditeur : `Visible = 0` ignoré (hiddenElements.js).
    visible:
      state.exists &&
      state.isEnabled &&
      (context.revealHidden === true || readInheritedBoolean(list, 'Visible', true)),
    texture: readInherited(list, 'Tex'),
    type: textureType(readInherited(list, 'Type')),
    x: readInheritedInteger(list, 'X', 0),
    y: readInheritedInteger(list, 'Y', 0),
    w,
    h,
    selectW: readInheritedInteger(list, 'SelectW', w),
    selectH: readInheritedInteger(list, 'SelectH', h),
    color: namedColor(context, list, 'Color', componentColor(list, 'Col', 1)),
    dColor: namedColor(context, list, 'DColor', componentColor(list, 'DCol', 1)),
    colorName: context.colors.has(colorName) ? colorName : '',
    dColorName: context.colors.has(dColorName) ? dColorName : '',
    int: readInheritedFloat(list, 'Int', 1),
    dInt: readInheritedFloat(list, 'DInt', 1),
    reflection: readInheritedBoolean(list, 'Reflection', false),
    reflectionSpacing,
    deselectReflectionSpacing: readInheritedFloat(
      list,
      'DeSelectReflectionSpacing',
      reflectionSpacing,
    ),
    fade: readInheritedBoolean(list, 'Fade', false),
    fadeText: readInheritedBoolean(list, 'FadeText', false),
    fadeTexture: readInherited(list, 'FadeTex'),
    fadeTexturePosition:
      fadeTexturePosition >= 0 && fadeTexturePosition <= 4 ? fadeTexturePosition : 0,
    // Section absente ou désactivée : hors de tout groupe (TTheme.ThemeLoadButton).
    parent: state.exists && state.isEnabled ? readInheritedInteger(list, 'Parent', 0) : 0,
    texts,
    hiddenTexts,
  };
}

/**
 * Liste de choix (TSelectSlide) telle que lue par ThemeLoadSelectSlide. Couleurs : nom de
 * couleur du thème, noir si absent ou inconnu (LoadColor ne change alors rien).
 * @typedef {object} ThemeSelectSlide
 * @property {string} section
 * @property {string} caption  Libellé (`Text`, traduit), à gauche de la zone des choix.
 * @property {string} texture  Image de gauche (`Tex`), large de W.
 * @property {TextureType} type
 * @property {string} textureSBG  Fond de la zone des choix (`TexSBG`), large de SBGW.
 * @property {TextureType} typeSBG
 * @property {number} x
 * @property {number} y
 * @property {number} w
 * @property {number} h
 * @property {number} skipX  Écart entre l'image de gauche et la zone des choix.
 * @property {number} sbgW
 * @property {number} textSize
 * @property {number} arrowW  0 : taille de l'image des flèches.
 * @property {number} arrowH
 * @property {boolean} showArrows
 * @property {boolean} oneItemOnly
 * @property {string} sbgColorName  Nom de couleur `SBGColor` (vide si aucun ou inconnu).
 * @property {string} sbgDColorName  Nom de couleur `SBGDColor` (vide si aucun ou inconnu).
 * @property {string} stColorName  Nom de couleur `STColor` du choix affiché (vide si aucun
 *   ou inconnu).
 * @property {{ main: ColorPair, caption: ColorPair, sbg: ColorPair, option: ColorPair }} colors
 *   Sélectionnée / non sélectionnée : image de gauche (Color, DColor), libellé (TColor,
 *   TDColor), fond des choix (SBGColor, SBGDColor), choix affiché (STColor, STDColor).
 */

/**
 * Couleur et intensité, sélectionné ou non.
 * @typedef {{ color: Rgb01, dColor: Rgb01, int: number, dInt: number }} ColorPair
 */

/**
 * @param {ThemeContext} context
 * @param {string} name
 * @returns {ThemeSelectSlide}
 */
export function readSelectSlide(context, name) {
  const list = context.resolver.sectionList(name);
  /** @type {Rgb01} */
  const black = [0, 0, 0];
  /** @param {string} prefix « », « T », « SBG » ou « ST » (clés `<prefix>Color`, `<prefix>Int`…) */
  const pair = (prefix) => ({
    color: namedColor(context, list, `${prefix}Color`, black),
    dColor: namedColor(context, list, `${prefix}DColor`, black),
    int: readInheritedFloat(list, `${prefix}Int`, 1),
    dInt: readInheritedFloat(list, `${prefix}DInt`, 1),
  });
  const text = readInherited(list, 'Text');
  /** @param {string} key */
  const colorName = (key) => {
    const value = readInherited(list, key);
    return context.colors.has(value) ? value : '';
  };
  return {
    section: name,
    caption: text ? context.translate(text) : '',
    texture: readInherited(list, 'Tex'),
    type: textureType(readInherited(list, 'Type')),
    textureSBG: readInherited(list, 'TexSBG'),
    typeSBG: textureType(readInherited(list, 'TypeSBG')),
    x: readInheritedInteger(list, 'X', 0),
    y: readInheritedInteger(list, 'Y', 0),
    w: readInheritedInteger(list, 'W', 0),
    h: readInheritedInteger(list, 'H', 0),
    skipX: readInheritedInteger(list, 'SkipX', 0),
    sbgW: readInheritedInteger(list, 'SBGW', 400),
    textSize: readInheritedInteger(list, 'TextSize', 30),
    arrowW: readInheritedInteger(list, 'ArrowW', 0),
    arrowH: readInheritedInteger(list, 'ArrowH', 0),
    showArrows: readInheritedBoolean(list, 'ShowArrows', false),
    oneItemOnly: readInheritedBoolean(list, 'OneItemOnly', false),
    sbgColorName: colorName('SBGColor'),
    sbgDColorName: colorName('SBGDColor'),
    stColorName: colorName('STColor'),
    colors: { main: pair(''), caption: pair('T'), sbg: pair('SBG'), option: pair('ST') },
  };
}

/**
 * Noms des sections numérotées `<prefix>1`, `<prefix>2`… (arrêt à la première absente),
 * sans celles désactivées par `Enabled = 0` — comme ThemeLoadStatics / ThemeLoadTexts.
 * @param {import('./sectionResolver.js').SectionResolver} resolver
 * @param {string} prefix
 * @returns {string[]}
 */
export function numberedSections(resolver, prefix) {
  const names = [];
  for (let index = 1; ; index++) {
    const name = `${prefix}${index}`;
    const { exists, isEnabled } = resolver.sectionState(name);
    if (!exists) return names;
    if (isEnabled) names.push(name);
  }
}
