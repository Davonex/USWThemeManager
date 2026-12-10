// @ts-check
/**
 * Palette de la teinte (panneau Couleurs) et avertissements du thème (barre d'état).
 * @module previewInfo
 */
import { t } from './i18n.js';

/**
 * Couleurs en forme de notes (ColorDark… ou couleurs propres au thème).
 * Un conteneur sans couleur est masqué.
 * @param {HTMLElement} container
 * @param {Record<string, [number, number, number]>} palette
 */
export function renderPalette(container, palette) {
  container.hidden = Object.keys(palette).length === 0;
  container.replaceChildren(
    ...Object.entries(palette).map(([name, [r, g, b]]) => {
      // Chaque couleur est dessinée comme une note de l'écran de chant d'USDX.
      const item = document.createElement('div');
      item.className = 'palette-item';
      const note = document.createElement('span');
      note.className = 'palette-note';
      note.style.backgroundColor = `rgb(${r} ${g} ${b})`;
      const label = document.createElement('span');
      label.className = 'palette-label';
      const values = document.createElement('span');
      values.className = 'palette-values';
      values.textContent = `${r} ${g} ${b}`;
      label.append(name, values);
      item.append(note, label);
      return item;
    }),
  );
}

/**
 * Liste des avertissements (traduits, repli sur le message anglais).
 * @param {HTMLElement} list
 * @param {import('./api.js').ThemeWarning[]} warnings
 */
export function renderWarnings(list, warnings) {
  list.replaceChildren(
    ...warnings.map((warning) => {
      const key = `warnings.${warning.code}`;
      const text = t(key, warning.params);
      const item = document.createElement('li');
      item.className = 'warning-item';
      item.textContent = text === key ? warning.message : text;
      return item;
    }),
  );
  list.hidden = warnings.length === 0;
}

/**
 * Compteur d'avertissements de la barre d'état (masqué s'il n'y en a aucun).
 * @param {HTMLButtonElement} button
 * @param {number} count
 */
export function renderWarningCount(button, count) {
  button.hidden = count === 0;
  button.textContent = `⚠ ${count}`;
  button.title = t('warningsDialog.count', { n: count });
  button.setAttribute('aria-label', button.title);
}
