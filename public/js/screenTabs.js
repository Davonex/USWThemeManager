// @ts-check
/**
 * Onglets verticaux des écrans (Chargement, Menu principal, Options, Quitter), selon le modèle
 * ARIA « tabs » : un seul onglet dans l'ordre de tabulation, flèches pour passer d'un
 * onglet à l'autre (activation immédiate), Début / Fin pour le premier / dernier.
 * @module screenTabs
 */

/** @typedef {'loading' | 'main' | 'options' | 'quit' | 'song' | 'sing' | 'score' | 'search'} ScreenId */

/** Touches → déplacement relatif (±1) ou position absolue ('first' / 'last'). */
const KEY_MOVES = Object.freeze({
  ArrowDown: 1,
  ArrowRight: 1,
  ArrowUp: -1,
  ArrowLeft: -1,
  Home: 'first',
  End: 'last',
});

/**
 * @param {HTMLElement} tabList  Conteneur des boutons `[data-screen]`.
 * @param {HTMLElement} panel    Panneau commandé par les onglets.
 * @param {(screen: ScreenId) => void} onSelect
 * @returns {() => ScreenId} Fonction qui renvoie l'écran actif.
 */
export function initScreenTabs(tabList, panel, onSelect) {
  const tabs = /** @type {HTMLButtonElement[]} */ ([...tabList.querySelectorAll('[data-screen]')]);
  let activeIndex = Math.max(
    0,
    tabs.findIndex((tab) => tab.getAttribute('aria-selected') === 'true'),
  );

  /** @param {number} index */
  function select(index) {
    activeIndex = index;
    tabs.forEach((tab, i) => {
      const isActive = i === index;
      tab.classList.toggle('active', isActive);
      tab.setAttribute('aria-selected', String(isActive));
      tab.tabIndex = isActive ? 0 : -1;
    });
    panel.setAttribute('aria-labelledby', tabs[index].id);
    onSelect(/** @type {ScreenId} */ (tabs[index].dataset.screen));
  }

  tabList.addEventListener('click', (event) => {
    const tab = /** @type {HTMLElement} */ (event.target).closest('[data-screen]');
    const index = tabs.indexOf(/** @type {HTMLButtonElement} */ (tab));
    if (index >= 0) select(index);
  });

  tabList.addEventListener('keydown', (event) => {
    const move = KEY_MOVES[/** @type {keyof typeof KEY_MOVES} */ (event.key)];
    if (move === undefined) return;
    event.preventDefault();
    const last = tabs.length - 1;
    const index =
      move === 'first'
        ? 0
        : move === 'last'
          ? last
          : (activeIndex + move + tabs.length) % tabs.length;
    select(index);
    tabs[index].focus();
  });

  return () => /** @type {ScreenId} */ (tabs[activeIndex].dataset.screen);
}
