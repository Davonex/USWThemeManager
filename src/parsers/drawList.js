// @ts-check
/**
 * Transforme les éléments d'un thème en « primitives » prêtes à dessiner (images et
 * textes en coordonnées USDX 800×600), comme TStatic.Draw, TText.Draw et TButton.Draw.
 * L'aperçu est une image fixe : un bouton « fondu » sélectionné est dessiné à la fin de
 * son animation (FadeProgress = 1), un bouton non sélectionné à son début (0).
 * @module parsers/drawList
 */

import { themeWarning } from './themeWarning.js';

/** Haut de la zone de dessin du dégradé d'un bouton fondu : USDX coupe 10 % (« hack »). */
const FADE_TEXTURE_CUT = 0.9;

/** @typedef {import('./menuElements.js').Rgb01} Rgb01 */

/**
 * @typedef {object} ImagePrimitive
 * @property {'image'} kind
 * @property {string} texture  Nom de texture du skin.
 * @property {import('./menuElements.js').TextureType} type
 * @property {number} x
 * @property {number} y
 * @property {number} w
 * @property {number} h
 * @property {Rgb01} color  Multiplie l'image (ou teinte de colorisation pour « colorized »).
 * @property {number} alpha
 * @property {[number, number, number, number]} crop  Partie de l'image (0 à 1).
 * @property {{ spacing: number } | null} reflection
 * @property {EditableImage} [editable]  Image d'un bouton ou image fixe : réglages
 *   modifiables dans l'éditeur.
 * @property {boolean} [nativeSize]  Dessinée à la taille de son fichier (1 pixel = 1 point
 *   USDX) : `w` et `h` valent 0 et sont ignorés.
 * @property {string} [strayFadeOf]  Image du dégradé d'un bouton sans effet de sélection
 *   (section du bouton), que le jeu dessine quand même en haut à gauche : voir
 *   `strayFadePrimitive`.
 */

/**
 * Bouton, image fixe ou liste de choix tel qu'écrit dans le thème (éditeur : groupe « Image »).
 * Pour une image fixe, les réglages propres aux boutons valent 0 / vide. Pour une liste de
 * choix (`selectSlide`), l'image est le fond de la zone des choix : texture `TexSBG`, type
 * `TypeSBG`, couleurs `SBGColor` / `SBGDColor`, largeur `SBGW` ; X et Y sont ceux de la liste.
 * @typedef {object} EditableImage
 * @property {'button' | 'static' | 'selectSlide' | 'rating' | 'avatar' | 'volumeBar' | 'area'} kind  « rating » : image
 *   de la note (écran Score) : son image Rating_<n> du skin, X, Y et sa taille ; « avatar » :
 *   avatar du joueur (écran Score), image fournie par le jeu : X, Y, W, H et Alpha seulement ;
 *   « volumeBar » : barre de volume du popup Aide, X, Y, W, H seulement ; « area » : zone dont
 *   le jeu ne lit que la position et la taille (pochette et barre de temps du Jukebox).
 * @property {string} section
 * @property {number} x
 * @property {number} y
 * @property {string} texture  Valeur de `Tex` (nom de texture du skin).
 * @property {import('./menuElements.js').TextureType} type
 * @property {string} colorName
 * @property {string} dColorName
 * @property {number} w
 * @property {number} h
 * @property {number} selectW
 * @property {number} selectH
 * @property {boolean} fade
 * @property {boolean} reflection
 * @property {number} reflectionSpacing  Bouton : écart quand il est sélectionné.
 * @property {number} [deselectReflectionSpacing]  Bouton : écart quand il ne l'est pas
 *   (`DeSelectReflectionSpacing`, par défaut ReflectionSpacing).
 * @property {number} alpha
 * @property {{ section: string, textId: string, enabled: boolean }[]} texts  Textes du bouton
 *   (sections) ; `enabled` false : section désactivée (`Enabled = 0`), non dessinée.
 * @property {{ size: number, colorName: string } | null} optionText  Liste de choix : taille
 *   des textes (`TextSize`) et couleur du choix affiché (`STColor`). La police n'est pas
 *   réglable : le jeu écrit toujours en police 0, style normal (TSelectSlide). null ailleurs.
 * @property {number} [parent]  Bouton : groupe de boutons (`Parent`, 0 = aucun).
 */

/**
 * @typedef {object} TextPrimitive
 * @property {'text'} kind
 * @property {string | null} section  Section du thème à modifier (null : texte du jeu).
 * @property {string} colorName  Nom de couleur utilisé, vide si aucun.
 * @property {string} text
 * @property {number} x
 * @property {number} y  Haut de la ligne (le jeu place la ligne de base à y + ascendante).
 * @property {number} [themeX]  X écrit dans le thème (relatif au bouton si `relative`).
 * @property {number} [themeY]
 * @property {boolean} [relative]  Texte de bouton : X / Y relatifs au coin du bouton.
 * @property {number} size  Hauteur ascendante + descendante, en pixels USDX.
 * @property {number} font
 * @property {number} style
 * @property {number} align
 * @property {number} [w]  Largeur de retour à la ligne (absente ou 0 : une seule ligne).
 * @property {number} [h]  Hauteur maximale (la taille diminue pour tenir).
 * @property {Rgb01} color
 * @property {number} alpha
 * @property {{ spacing: number } | null} reflection
 * @property {Record<string, Record<string, string>>} [create]  Texte ajouté par le jeu (pas
 *   encore dans le thème) : modifications qui l'y écrivent (voir ThemeText.create).
 */

/**
 * Rectangle de couleur unie (voile sombre derrière un popup).
 * @typedef {object} RectPrimitive
 * @property {'rect'} kind
 * @property {number} x
 * @property {number} y
 * @property {number} w
 * @property {number} h
 * @property {Rgb01} color
 * @property {number} alpha
 */

/**
 * Ligne de paroles de l'écran de chant : morceaux de couleurs différentes, centrés dans la
 * zone ; la taille diminue si la ligne est plus large que la zone (TLyricEngine).
 * @typedef {object} LyricPrimitive
 * @property {'lyric'} kind
 * @property {number} x
 * @property {number} y
 * @property {number} w
 * @property {number} h
 * @property {number} size  Taille demandée.
 * @property {number} font
 * @property {number} style
 * @property {{ text: string, color: Rgb01 }[]} parts
 */

/**
 * Tableau du popup Aide (TScreenPopupHelp) : mis en page par le navigateur, qui mesure les
 * textes pour les retours à la ligne.
 * @typedef {object} HelpPrimitive
 * @property {'help'} kind
 * @property {string} title  « Aide: Main Menu » (MSG_HELP_TITLE traduit, titre de l'aide).
 * @property {import('./helpFile.js').HelpEntry} entry
 */

/**
 * Élément dessiné. `under` : élément de l'écran situé sous une fenêtre (menu principal sous
 * « Quitter ») ; l'interface peut le masquer.
 * `hidden` : élément masqué (`Enabled = 0`, `Visible = 0`), dessiné seulement si l'éditeur
 * montre les éléments masqués (parsers/hiddenElements.js).
 * @typedef {(ImagePrimitive | TextPrimitive | RectPrimitive | LyricPrimitive | HelpPrimitive) & { under?: boolean, hidden?: boolean }} Primitive
 */

/**
 * @param {Rgb01} color
 * @param {number} intensity
 * @returns {Rgb01}
 */
const scaleColor = ([r, g, b], intensity) => [r * intensity, g * intensity, b * intensity];

/**
 * Image d'une section statique ; rien si elle n'a pas de texture.
 * @param {import('./menuElements.js').ThemeStatic} element
 * @param {{ alpha?: number, widthRatio?: number }} [overrides]  Barres de chargement.
 * @returns {ImagePrimitive[]}
 */
export function staticPrimitives(element, overrides = {}) {
  if (element.texture === '') return [];
  // Copie remplie d'une barre de chargement : pas une section modifiable.
  const editable = element.section && overrides.widthRatio === undefined;
  return [
    {
      kind: 'image',
      texture: element.texture,
      type: element.type,
      x: element.x,
      y: element.y,
      w: element.w * (overrides.widthRatio ?? 1),
      h: element.h,
      color: element.color,
      alpha: overrides.alpha ?? element.alpha,
      crop: element.crop,
      reflection: element.reflection ? { spacing: element.reflectionSpacing } : null,
      ...(editable
        ? {
            editable: {
              kind: /** @type {const} */ ('static'),
              section: element.section ?? '',
              x: element.x,
              y: element.y,
              texture: element.texture,
              type: element.type,
              colorName: element.colorName ?? '',
              dColorName: '',
              w: element.w,
              h: element.h,
              selectW: 0,
              selectH: 0,
              fade: false,
              reflection: element.reflection,
              reflectionSpacing: element.reflectionSpacing,
              alpha: element.alpha,
              texts: [],
              optionText: null,
            },
          }
        : {}),
    },
  ];
}

/**
 * Texte ; rien s'il est vide ou de taille nulle (rien n'est visible dans le jeu).
 * @param {import('./menuElements.js').ThemeText} element
 * @param {{ dx?: number, dy?: number }} [offset]  Décalage (textes de bouton).
 * @returns {TextPrimitive[]}
 */
export function textPrimitives(element, offset = {}) {
  if (element.text === '' || element.size <= 0) return [];
  return [
    {
      kind: 'text',
      section: element.section,
      colorName: element.colorName,
      text: element.text,
      x: element.x + (offset.dx ?? 0),
      y: element.y + (offset.dy ?? 0),
      // Valeurs X / Y du thème (relatives au bouton pour un texte de bouton) : éditeur.
      themeX: element.x,
      themeY: element.y,
      relative: offset.dx !== undefined || offset.dy !== undefined,
      size: element.size,
      font: element.font,
      style: element.style,
      align: element.align,
      ...(element.w > 0 ? { w: element.w, h: element.h } : {}),
      color: element.color,
      alpha: 1,
      reflection: element.reflection ? { spacing: element.reflectionSpacing } : null,
      ...(element.create ? { create: element.create } : {}),
    },
  ];
}

/**
 * Zone cliquable d'un élément modifiable sans image (bouton sans `Tex`, liste sans `TexSBG`) :
 * rien n'est dessiné (texture vide), mais l'éditeur peut le sélectionner et le déplacer.
 * @param {number} x
 * @param {number} y
 * @param {number} w
 * @param {number} h
 * @param {EditableImage} editable
 * @returns {ImagePrimitive[]}
 */
function hitZone(x, y, w, h, editable) {
  if (w <= 0 || h <= 0) return [];
  return [
    {
      kind: 'image',
      texture: '',
      type: 'plain',
      x,
      y,
      w,
      h,
      color: [1, 1, 1],
      alpha: 0,
      crop: [0, 0, 1, 1],
      reflection: null,
      editable,
    },
  ];
}

/**
 * Position de l'image principale et du dégradé d'un bouton fondu, selon FadeTexPos
 * (0 dégradé au-dessus, 1 à gauche, 2 en dessous, 3 à droite).
 * @param {import('./menuElements.js').ThemeButton} button
 * @param {number} progress  0 (non sélectionné) à 1 (sélectionné).
 */
function fadeLayout(button, progress) {
  const extraW = (button.selectW - button.w) * progress;
  const extraH = (button.selectH - button.h) * progress;
  const { x, y, w, h } = button;
  /** @type {Record<number, { main: number[], fade: number[], crop: [number, number, number, number] }>} */
  const layouts = {
    0: { main: [x, y + extraH], fade: [x, y, w, extraH], crop: [0, 0, 1, FADE_TEXTURE_CUT] },
    1: { main: [x + extraW, y], fade: [x, y, extraW, h], crop: [0, 0, FADE_TEXTURE_CUT, 1] },
    2: { main: [x, y], fade: [x, y + extraH, w, extraH], crop: [0, 1 - FADE_TEXTURE_CUT, 1, 1] },
    3: { main: [x, y], fade: [x + extraW, y, extraW, h], crop: [1 - FADE_TEXTURE_CUT, 0, 1, 1] },
  };
  return layouts[button.fadeTexturePosition] ?? layouts[0];
}

/**
 * Image du dégradé d'un bouton **sans** effet de sélection (`Fade = 0`) mais dont la chaîne
 * `Inherits` donne un `FadeTex` (ex. un groupe qui hérite de MainButtonSolo, lui-même de
 * DefaultFadeButton). UMenu.AddButton charge cette image dès que FadeTex est donné, et
 * TButton.Draw la dessine toujours ; mais seule la partie « bouton fondu » de TButton.Draw lui
 * donne une position et une taille. Elle reste donc à celles de son chargement : (0, 0), à la
 * taille du fichier, sans couleur (blanc) — ou colorisée de `Color` pour le type Colorized
 * (texture colorisée au chargement).
 * @param {import('./menuElements.js').ThemeButton} button
 * @returns {ImagePrimitive | null}
 */
function strayFadePrimitive(button) {
  if (button.fade || button.fadeTexture === '') return null;
  return {
    kind: 'image',
    texture: button.fadeTexture,
    type: button.type,
    x: 0,
    y: 0,
    w: 0,
    h: 0,
    nativeSize: true,
    color: button.type === 'colorized' ? button.color : [1, 1, 1],
    alpha: 1,
    crop: [0, 0, 1, 1],
    reflection: null,
    strayFadeOf: button.section,
  };
}

/**
 * Avertissements pour les images de dégradé que le jeu dessine en haut à gauche (voir
 * `strayFadePrimitive`), un par bouton.
 * @param {Primitive[]} primitives
 * @returns {import('./themeWarning.js').ThemeWarning[]}
 */
export function strayFadeWarnings(primitives) {
  return primitives.flatMap((primitive) =>
    primitive.kind === 'image' && primitive.strayFadeOf
      ? [
          themeWarning(
            'STRAY_FADE_TEXTURE',
            `[${primitive.strayFadeOf}] Fade = 0 but FadeTex = ${primitive.texture}: drawn at 0, 0`,
            { section: primitive.strayFadeOf, texture: primitive.texture },
          ),
        ]
      : [],
  );
}

/**
 * Réglages d'un bouton modifiables dans l'éditeur.
 * @param {import('./menuElements.js').ThemeButton} button
 * @returns {EditableImage}
 */
function buttonInfo(button) {
  return {
    kind: 'button',
    section: button.section,
    x: button.x,
    y: button.y,
    texture: button.texture,
    type: button.type,
    colorName: button.colorName,
    dColorName: button.dColorName,
    w: button.w,
    h: button.h,
    selectW: button.selectW,
    selectH: button.selectH,
    fade: button.fade,
    reflection: button.reflection,
    reflectionSpacing: button.reflectionSpacing,
    deselectReflectionSpacing: button.deselectReflectionSpacing,
    // Opacité : réglable seulement pour une image fixe.
    alpha: 1,
    texts: [
      ...button.texts.flatMap((text) =>
        text.section ? [{ section: text.section, textId: text.textId ?? '', enabled: true }] : [],
      ),
      ...(button.hiddenTexts ?? []).map((section) => ({ section, textId: '', enabled: false })),
    ],
    optionText: null,
    parent: button.parent,
  };
}

/**
 * Image(s) et textes d'un bouton. Un bouton invisible, ou enfant d'un groupe fermé
 * (`parent` ≠ 0), ne dessine rien — comme au lancement de l'écran.
 * @param {import('./menuElements.js').ThemeButton} button
 * @param {boolean} isSelected
 * @param {boolean} [isGroupOpen]  Le groupe du bouton (`parent`) est ouvert : le jeu rend
 *   visibles tous ses boutons, même ceux qui ont `Visible = 0` (TButtonCollection.SetSelect).
 * @returns {Primitive[]}
 */
export function buttonPrimitives(button, isSelected, isGroupOpen = false) {
  const isShown = button.parent === 0 ? button.visible : isGroupOpen;
  if (!isShown) return [];
  const progress = isSelected ? 1 : 0;
  const color = isSelected
    ? scaleColor(button.color, button.int)
    : scaleColor(button.dColor, button.dInt);
  const spacing = isSelected ? button.reflectionSpacing : button.deselectReflectionSpacing;

  /** @type {Primitive[]} */
  const primitives = [];
  let mainX = button.x;
  let mainY = button.y;
  let mainW = isSelected ? button.selectW : button.w;
  let mainH = isSelected ? button.selectH : button.h;
  /** @type {ImagePrimitive | null} */
  let fadeImage = null;

  if (button.fade && button.fadeTexture === '') {
    // Sans image de dégradé, le bouton lui-même grandit.
    mainW = button.w + (button.selectW - button.w) * progress;
    mainH = button.h + (button.selectH - button.h) * progress;
  } else if (button.fade) {
    mainW = button.w;
    mainH = button.h;
    const layout = fadeLayout(button, progress);
    [mainX, mainY] = layout.main;
    const [fx, fy, fw, fh] = layout.fade;
    if (fw > 0 && fh > 0) {
      fadeImage = {
        kind: 'image',
        texture: button.fadeTexture,
        type: button.type,
        x: fx,
        y: fy,
        w: fw,
        h: fh,
        color,
        alpha: 1,
        crop: layout.crop,
        reflection: null,
      };
    }
  }

  if (button.texture !== '') {
    primitives.push({
      kind: 'image',
      texture: button.texture,
      type: button.type,
      x: mainX,
      y: mainY,
      w: mainW,
      h: mainH,
      color,
      alpha: 1,
      crop: [0, 0, 1, 1],
      reflection: button.reflection ? { spacing } : null,
      ...(button.section ? { editable: buttonInfo(button) } : {}),
    });
  } else if (button.section && !fadeImage) {
    primitives.push(...hitZone(mainX, mainY, mainW, mainH, buttonInfo(button)));
  }
  // Le dégradé fait partie du bouton : un clic dessus sélectionne aussi le bouton.
  if (fadeImage) {
    primitives.push(button.section ? { ...fadeImage, editable: buttonInfo(button) } : fadeImage);
  }
  // Dégradé d'un bouton sans effet de sélection : dessiné au même moment, mais en (0, 0).
  const strayFade = strayFadePrimitive(button);
  if (strayFade) primitives.push(strayFade);

  // Textes : relatifs au bouton, décalés vers le bas/la droite quand il grandit (FadeText).
  const move = button.fadeText
    ? { dx: (button.selectW - button.w) * progress, dy: (button.selectH - button.h) * progress }
    : { dx: 0, dy: 0 };
  for (const text of button.texts) {
    primitives.push(...textPrimitives(text, { dx: button.x + move.dx, dy: button.y + move.dy }));
  }
  return primitives;
}

/** Taille des flèches d'une liste de choix quand le thème ne la donne pas (image d'USDX). */
const DEFAULT_ARROW = Object.freeze({ w: 20, h: 40 });

/**
 * Liste de choix (TSelectSlide.Draw) avec un seul choix affiché (cas des popups) : image de
 * gauche, fond de la zone des choix, flèches, libellé, puis le choix centré dans la zone.
 * Positions de SetX / SetY / GenLines ; le choix affiché prend STColor (DoSelection), les
 * autres parties Color ou DColor selon que la liste est sélectionnée.
 * @param {import('./menuElements.js').ThemeSelectSlide} slide
 * @param {{ isSelected: boolean, option: string, hasPrevious: boolean, hasNext: boolean }} state
 * @returns {Primitive[]}
 */
export function selectSlidePrimitives(slide, { isSelected, option, hasPrevious, hasNext }) {
  /** @param {import('./menuElements.js').ColorPair} pair @returns {Rgb01} */
  const colorOf = (pair) =>
    isSelected ? scaleColor(pair.color, pair.int) : scaleColor(pair.dColor, pair.dInt);
  const zoneX = slide.x + slide.w + slide.skipX;
  /**
   * @param {string} texture
   * @param {import('./menuElements.js').TextureType} type
   * @param {number} x
   * @param {number} w
   * @param {Rgb01} color
   * @returns {ImagePrimitive[]}
   */
  const image = (texture, type, x, w, color) =>
    texture !== '' && w > 0 && slide.h > 0
      ? [
          {
            kind: 'image',
            texture,
            type,
            x,
            y: slide.y,
            w,
            h: slide.h,
            color,
            alpha: 1,
            crop: [0, 0, 1, 1],
            reflection: null,
          },
        ]
      : [];
  // La zone des choix (et ses flèches) sélectionne la liste dans l'éditeur.
  /** @type {EditableImage} */
  const editable = {
    kind: 'selectSlide',
    section: slide.section,
    x: slide.x,
    y: slide.y,
    texture: slide.textureSBG,
    type: slide.typeSBG,
    colorName: slide.sbgColorName,
    dColorName: slide.sbgDColorName,
    w: slide.sbgW,
    h: slide.h,
    selectW: 0,
    selectH: 0,
    fade: false,
    reflection: false,
    reflectionSpacing: 0,
    alpha: 1,
    texts: [],
    optionText: { size: slide.textSize, colorName: slide.stColorName },
  };
  /** @type {Primitive[]} */
  const primitives = [
    ...image(slide.texture, slide.type, slide.x, slide.w, colorOf(slide.colors.main)),
    ...(slide.textureSBG === ''
      ? hitZone(zoneX, slide.y, slide.sbgW, slide.h, editable)
      : image(slide.textureSBG, slide.typeSBG, zoneX, slide.sbgW, colorOf(slide.colors.sbg)).map(
          (primitive) => ({ ...primitive, editable }),
        )),
  ];
  const isEditable = primitives.some(
    (primitive) => primitive.kind === 'image' && primitive.editable,
  );
  if (slide.showArrows) {
    const w = slide.arrowW || DEFAULT_ARROW.w;
    const h = slide.arrowH || DEFAULT_ARROW.h;
    // Flèche transparente (alpha 0) quand il n'y a pas de choix de ce côté.
    for (const [texture, x, isShown] of /** @type {const} */ ([
      ['Select_ArrowLeft', zoneX, hasPrevious],
      ['Select_ArrowRight', zoneX + slide.sbgW - w, hasNext],
    ])) {
      if (!isShown) continue;
      primitives.push({
        kind: 'image',
        texture,
        type: 'transparent',
        x,
        y: slide.y + (slide.h - h) / 2,
        w,
        h,
        color: [1, 1, 1],
        alpha: 1,
        crop: [0, 0, 1, 1],
        reflection: null,
        ...(isEditable ? { editable } : {}),
      });
    }
  }
  /**
   * @param {string} text
   * @param {number} x
   * @param {number} align
   * @param {Rgb01} color
   * @returns {TextPrimitive[]}
   */
  const text = (text, x, align, color) =>
    text === ''
      ? []
      : [
          {
            kind: 'text',
            section: null,
            colorName: '',
            text,
            x,
            y: slide.y + (slide.h - slide.textSize) / 2,
            size: slide.textSize,
            font: 0,
            style: 0,
            align,
            color,
            alpha: 1,
            reflection: null,
          },
        ];
  primitives.push(
    ...text(slide.caption, slide.x + 20, 0, colorOf(slide.colors.caption)),
    ...text(
      option,
      zoneX + slide.sbgW / 2,
      1,
      scaleColor(slide.colors.option.color, slide.colors.option.int),
    ),
  );
  return primitives;
}
