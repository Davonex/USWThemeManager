// @ts-check
/**
 * Panneau du menu Thème : Couleurs, Polices du jeu, Police de tout le thème. Offcanvas
 * Bootstrap sans voile, à droite : l'aperçu reste visible et suit les réglages.
 * @module themePanel
 */
import { t } from './i18n.js';

/** @typedef {'colors' | 'fonts' | 'fontApply'} ThemePanelName */

/**
 * @param {HTMLElement} element  Offcanvas `#theme-panel` et ses blocs `[data-theme-panel]`.
 */
export function createThemePanel(element) {
  const { Offcanvas } = /** @type {any} */ (window).bootstrap;
  const offcanvas = Offcanvas.getOrCreateInstance(element);
  const title = /** @type {HTMLElement} */ (element.querySelector('.offcanvas-title'));
  const blocks = /** @type {HTMLElement[]} */ ([...element.querySelectorAll('[data-theme-panel]')]);
  /** @type {ThemePanelName} */
  let current = 'colors';

  return {
    /**
     * Montre un seul bloc ; si le panneau est déjà ouvert, seul son contenu change.
     * @param {ThemePanelName} name
     */
    open(name) {
      current = name;
      for (const block of blocks) block.hidden = block.dataset.themePanel !== name;
      title.textContent = t(`themePanel.${name}`);
      offcanvas.show();
    },
    /** Retraduit le titre (changement de langue). */
    translate() {
      title.textContent = t(`themePanel.${current}`);
    },
  };
}
