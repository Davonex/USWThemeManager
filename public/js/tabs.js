// @ts-check
/**
 * Onglets selon le modèle ARIA « tabs » : un seul onglet dans l'ordre de tabulation, flèches
 * pour passer d'un onglet à l'autre (activation immédiate), Début / Fin pour le premier /
 * dernier. Les onglets désactivés sont sautés.
 * Utilisé par les onglets des écrans (screenTabs.js) et ceux du panneau d'édition.
 * @module tabs
 */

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
 * @typedef {object} Tabs
 * @property {() => string} active  Identifiant de l'onglet actif.
 * @property {(id: string) => void} select  Active un onglet (sans appeler `onSelect`).
 * @property {(id: string, enabled: boolean) => void} setEnabled
 */

/**
 * @param {HTMLElement} tabList  Conteneur des boutons `[data-<attribute>]`.
 * @param {object} options
 * @param {string} options.attribute  Attribut qui porte l'identifiant (« screen » → data-screen).
 * @param {HTMLElement} [options.panel]  Panneau commun à tous les onglets. Sans lui, chaque
 *   onglet affiche son propre panneau (`aria-controls`) et masque les autres.
 * @param {(id: string) => void} [options.onSelect]  Appelé quand l'utilisateur change d'onglet.
 * @param {(id: string) => boolean | Promise<boolean>} [options.beforeSelect]  Demandé avant de
 *   changer d'onglet (ex. modifications non enregistrées) : false = on reste sur l'onglet actuel.
 * @returns {Tabs}
 */
export function initTabs(tabList, { attribute, panel, onSelect, beforeSelect }) {
  const tabs = /** @type {HTMLButtonElement[]} */ ([
    ...tabList.querySelectorAll(`[data-${attribute}]`),
  ]);
  const idOf = (/** @type {HTMLElement} */ tab) => tab.getAttribute(`data-${attribute}`) ?? '';
  let activeIndex = Math.max(
    0,
    tabs.findIndex((tab) => tab.getAttribute('aria-selected') === 'true'),
  );

  /** @param {number} index */
  function show(index) {
    activeIndex = index;
    tabs.forEach((tab, i) => {
      const isActive = i === index;
      tab.classList.toggle('active', isActive);
      tab.setAttribute('aria-selected', String(isActive));
      tab.tabIndex = isActive ? 0 : -1;
      const own = panel ? null : document.getElementById(tab.getAttribute('aria-controls') ?? '');
      if (own) own.hidden = !isActive;
    });
    panel?.setAttribute('aria-labelledby', tabs[index].id);
  }

  /**
   * @param {number} index
   * @returns {Promise<boolean>} false si le changement a été refusé.
   */
  async function choose(index) {
    if (index === activeIndex) return true;
    if (beforeSelect && !(await beforeSelect(idOf(tabs[index])))) return false;
    show(index);
    onSelect?.(idOf(tabs[index]));
    return true;
  }

  tabList.addEventListener('click', (event) => {
    const tab = /** @type {HTMLElement} */ (event.target).closest(`[data-${attribute}]`);
    const index = tabs.indexOf(/** @type {HTMLButtonElement} */ (tab));
    if (index >= 0 && !tabs[index].disabled) choose(index);
  });

  tabList.addEventListener('keydown', async (event) => {
    const move = KEY_MOVES[/** @type {keyof typeof KEY_MOVES} */ (event.key)];
    if (move === undefined) return;
    event.preventDefault();
    const enabled = tabs.map((_, i) => i).filter((i) => !tabs[i].disabled);
    if (enabled.length === 0) return;
    const position = enabled.indexOf(activeIndex);
    const target =
      move === 'first'
        ? enabled[0]
        : move === 'last'
          ? enabled[enabled.length - 1]
          : enabled[(position + move + enabled.length) % enabled.length];
    if (await choose(target)) tabs[target].focus();
  });

  return {
    active: () => idOf(tabs[activeIndex]),
    select(id) {
      const index = tabs.findIndex((tab) => idOf(tab) === id);
      if (index >= 0) show(index);
    },
    setEnabled(id, enabled) {
      const tab = tabs.find((element) => idOf(element) === id);
      if (tab) tab.disabled = !enabled;
    },
  };
}
