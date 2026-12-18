// @ts-check
/**
 * Panneau du menu Thème : Couleurs, Icônes, Polices du jeu, Police de tout le thème. Offcanvas
 * Bootstrap sans voile, à droite : l'aperçu reste visible et suit les réglages.
 * @module themePanel
 */
import { t } from './i18n.js';

/** @typedef {'colors' | 'icons' | 'fonts' | 'fontApply'} ThemePanelName */

/**
 * @param {HTMLElement} element  Offcanvas `#theme-panel` et ses blocs `[data-theme-panel]`.
 * @param {object} [hooks]
 * @param {(name: ThemePanelName) => void} [hooks.onOpen]  Bloc qui vient d'être montré.
 * @param {(name: ThemePanelName) => Promise<void>} [hooks.beforeLeave]  Appelé avant de
 *   fermer le panneau ou de quitter un bloc pour un autre (ex. brouillon de couleurs).
 */
export function createThemePanel(element, { onOpen = () => {}, beforeLeave } = {}) {
  const { Offcanvas } = /** @type {any} */ (window).bootstrap;
  const offcanvas = Offcanvas.getOrCreateInstance(element);
  const title = /** @type {HTMLElement} */ (element.querySelector('.offcanvas-title'));
  const blocks = /** @type {HTMLElement[]} */ ([...element.querySelectorAll('[data-theme-panel]')]);
  /** @type {ThemePanelName} */
  let current = 'colors';
  /** Fermeture déjà acceptée par `beforeLeave` : elle ne doit pas redemander. */
  let leaving = false;

  // ✕, Échap : la fermeture attend la réponse de `beforeLeave`.
  element.addEventListener('hide.bs.offcanvas', (event) => {
    if (!beforeLeave || leaving) return;
    event.preventDefault();
    beforeLeave(current).then(() => {
      leaving = true;
      offcanvas.hide();
      leaving = false;
    });
  });

  return {
    /**
     * Montre un seul bloc ; si le panneau est déjà ouvert, seul son contenu change.
     * @param {ThemePanelName} name
     */
    async open(name) {
      const isShown = element.classList.contains('show');
      if (isShown && name === current) return;
      if (isShown && beforeLeave) await beforeLeave(current);
      current = name;
      for (const block of blocks) block.hidden = block.dataset.themePanel !== name;
      title.textContent = t(`themePanel.${name}`);
      offcanvas.show();
      onOpen(name);
    },
    /** Ferme le panneau (avec la question de `beforeLeave` s'il y a lieu). */
    close() {
      offcanvas.hide();
    },
    /** Le panneau est-il ouvert ? */
    isOpen: () => element.classList.contains('show'),
    /** Retraduit le titre (changement de langue). */
    translate() {
      title.textContent = t(`themePanel.${current}`);
    },
  };
}
