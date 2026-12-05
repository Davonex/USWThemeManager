// @ts-check
/**
 * Typographie de l'écran affiché : polices, styles et tailles de ses textes.
 * `summarizeTypography` est une fonction pure (testée sous Node).
 * @module typographyInfo
 */
import { t } from './i18n.js';

/** Styles USDX (Style = 0 à 3) → clé de traduction. */
const STYLE_KEYS = Object.freeze(['regular', 'bold', 'outline', 'boldHighRes']);
/** Seule police dessinée par l'aperçu (police 0 du jeu). */
const RENDERED_FONT = 0;

/**
 * @typedef {object} TypographyGroup
 * @property {number} font
 * @property {number} style
 * @property {number[]} sizes  Tailles distinctes, de la plus grande à la plus petite.
 */

/**
 * Regroupe les textes d'un écran par police et style.
 * @param {import('./api.js').ScenePrimitive[]} elements
 * @returns {TypographyGroup[]}
 */
export function summarizeTypography(elements) {
  /** @type {Map<string, TypographyGroup>} */
  const groups = new Map();
  for (const element of elements) {
    if (element.kind !== 'text') continue;
    const key = `${element.font}/${element.style}`;
    const group = groups.get(key) ?? { font: element.font, style: element.style, sizes: [] };
    if (!group.sizes.includes(element.size)) group.sizes.push(element.size);
    groups.set(key, group);
  }
  return [...groups.values()]
    .map((group) => ({ ...group, sizes: group.sizes.sort((a, b) => b - a) }))
    .sort((a, b) => a.font - b.font || a.style - b.style);
}

/**
 * @param {HTMLElement} container
 * @param {import('./api.js').ScenePrimitive[] | null} elements  Textes de l'écran affiché.
 * @param {string[]} fontNames  Polices du jeu (fonts.ini).
 */
export function renderTypography(container, elements, fontNames) {
  const groups = summarizeTypography(elements ?? []);
  // Pas de texte sur l'écran : la rubrique entière (titre compris) est masquée.
  (container.closest('section') ?? container).hidden = groups.length === 0;
  container.replaceChildren(
    ...groups.map((group) => {
      const item = document.createElement('div');
      item.className = 'typography-item';
      const name = document.createElement('span');
      const fontName = fontNames[group.font] ?? t('typography.unknownFont', { index: group.font });
      const style = t(`typography.styles.${STYLE_KEYS[group.style] ?? 'regular'}`);
      name.textContent = `${fontName}, ${style}`;
      const sizes = document.createElement('span');
      sizes.className = 'typography-sizes';
      sizes.textContent = t('typography.sizes', { sizes: group.sizes.join(' / ') });
      item.append(name, sizes);
      if (group.font !== RENDERED_FONT) {
        const note = document.createElement('span');
        note.className = 'typography-sizes';
        note.textContent = t('typography.drawnWithDefault');
        item.append(note);
      }
      return item;
    }),
  );
}
