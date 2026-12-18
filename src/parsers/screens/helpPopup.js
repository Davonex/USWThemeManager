// @ts-check
/**
 * Popup Aide (touche F1) par-dessus le menu principal (UScreenPopup.pas, TScreenPopupHelp).
 * Le jeu ne dessine rien des sections habituelles du popup (pas d'appel à TMenu.Draw) : le
 * tableau d'aide (primitive `help`, mis en page par le navigateur) puis les 4 barres de
 * volume (DrawVolumeControls), dont le thème ne donne que la position, la taille et le
 * libellé.
 * @module parsers/screens/helpPopup
 */
import { selectSlidePrimitives } from '../drawList.js';
import { readSelectSlide } from '../menuElements.js';
import { buildMainScene } from './mainScreen.js';
import { underlying } from './quitPopup.js';

/** @typedef {import('../menuElements.js').ThemeContext} ThemeContext */
/** @typedef {import('../drawList.js').Primitive} Primitive */
/** @typedef {import('../drawList.js').RectPrimitive} RectPrimitive */

/** Barres de volume et valeur par défaut du jeu (UIni : 100, Aperçu 30). */
const VOLUMES = Object.freeze([
  { section: 'HelpPopupSelectVolAudio', value: 100 },
  { section: 'HelpPopupSelectVolVocals', value: 100 },
  { section: 'HelpPopupSelectVolSfx', value: 100 },
  { section: 'HelpPopupSelectVolPreview', value: 30 },
]);

/** Couleurs de DrawVolumeBarFill (constantes du code du jeu). */
const BAR = Object.freeze({
  base: /** @type {[number, number, number]} */ ([0.2, 0.2, 0.22]),
  baseAlpha: 0.75,
  // FillColorLow + (FillColorHigh - FillColorLow) × 0,33.
  fill: /** @type {[number, number, number]} */ (
    [
      [0.35, 0.95],
      [0.35, 0.95],
      [0.4, 0.98],
    ].map(([low, high]) => low + (high - low) * 0.33)
  ),
  fillAlpha: 0.9,
  outline: /** @type {[number, number, number]} */ ([0.05, 0.05, 0.05]),
  outlineAlpha: 0.9,
  outlineWidth: 2,
});

/**
 * Popup Aide, aide de l'écran Menu principal (`context.help`, ID_001).
 * @param {ThemeContext} context
 * @returns {Primitive[]}
 */
export function buildHelpPopupScene(context) {
  /** @type {Primitive[]} */
  const help = context.help
    ? [
        {
          kind: 'help',
          title: `${context.translate('MSG_HELP_TITLE')}: ${context.help.title}`,
          entry: context.help,
        },
      ]
    : [];
  const slides = VOLUMES.map((volume) => ({
    ...volume,
    slide: readSelectSlide(context, volume.section),
  })).filter(({ slide }) => slide.w > 0);
  // Barre au focus (FocusVolumeSlider) : la première visible.
  return [
    ...underlying(buildMainScene(context)),
    ...help,
    ...slides.flatMap(({ slide, value }, index) => volumePrimitives(slide, value, index === 0)),
  ];
}

/**
 * Une barre de volume : fond, remplissage, contour, libellé centré (DrawVolumeBarFill,
 * DrawVolumeLabel), et la zone qui sélectionne la liste dans l'éditeur.
 * @param {import('../menuElements.js').ThemeSelectSlide} slide
 * @param {number} value  0 à 100.
 * @param {boolean} isSelected
 * @returns {Primitive[]}
 */
function volumePrimitives(slide, value, isSelected) {
  const { x, y, w, h } = slide;
  /** @type {(x: number, y: number, w: number, h: number, color: [number, number, number], alpha: number) => RectPrimitive} */
  const rect = (rx, ry, rw, rh, color, alpha) => ({
    kind: 'rect',
    x: rx,
    y: ry,
    w: rw,
    h: rh,
    color,
    alpha,
  });
  const half = BAR.outlineWidth / 2;
  const fill = (w * Math.min(100, Math.max(0, value))) / 100;
  const { outline, outlineAlpha: a } = BAR;
  // Zone de sélection : celle de la liste (le jeu cale la zone des choix sur l'image de
  // gauche, ConfigureVolumeSlider), sans rien dessiner.
  const zone = selectSlidePrimitives(
    { ...slide, caption: '', skipX: -w, sbgW: w, showArrows: false },
    { isSelected, option: '', hasPrevious: false, hasNext: false },
  ).flatMap((primitive) =>
    primitive.kind === 'image' && primitive.editable
      ? [
          {
            ...primitive,
            texture: '',
            alpha: 0,
            // Réglages propres : position et taille (W, H) seulement, le reste est fixé
            // par le jeu (ConfigureVolumeSlider, DrawVolumeBarFill).
            editable: { ...primitive.editable, kind: /** @type {const} */ ('volumeBar') },
          },
        ]
      : [],
  );
  const caption = isSelected ? slide.colors.caption.color : slide.colors.caption.dColor;
  const intensity = isSelected ? slide.colors.caption.int : slide.colors.caption.dInt;
  return [
    rect(x, y, w, h, BAR.base, BAR.baseAlpha),
    ...(fill > 0 ? [rect(x, y, fill, h, BAR.fill, BAR.fillAlpha)] : []),
    // Contour de 2 (DrawBoundedBox) : 4 traits centrés sur les bords.
    rect(x - half, y - half, w + BAR.outlineWidth, BAR.outlineWidth, outline, a),
    rect(x - half, y + h - half, w + BAR.outlineWidth, BAR.outlineWidth, outline, a),
    rect(x - half, y - half, BAR.outlineWidth, h + BAR.outlineWidth, outline, a),
    rect(x + w - half, y - half, BAR.outlineWidth, h + BAR.outlineWidth, outline, a),
    ...zone,
    ...(slide.caption === ''
      ? []
      : [
          {
            kind: /** @type {const} */ ('text'),
            section: null,
            colorName: '',
            text: slide.caption,
            x: x + w / 2,
            y: y + (h - slide.textSize) / 2,
            size: slide.textSize,
            font: 0,
            style: 0,
            align: 1,
            color: /** @type {[number, number, number]} */ (caption.map((c) => c * intensity)),
            alpha: 1,
            reflection: null,
          },
        ]),
  ];
}
