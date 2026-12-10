// @ts-check
/**
 * Onglets verticaux des écrans (Chargement, Menu principal, Options, Quitter…) : un seul
 * panneau (l'aperçu) commandé par tous les onglets. Clavier : voir tabs.js.
 * @module screenTabs
 */
import { initTabs } from './tabs.js';

/** @typedef {'loading' | 'main' | 'options' | 'quit' | 'song' | 'sing' | 'score' | 'search'} ScreenId */

/**
 * @param {HTMLElement} tabList  Conteneur des boutons `[data-screen]`.
 * @param {HTMLElement} panel    Panneau commandé par les onglets.
 * @param {(screen: ScreenId) => void} onSelect
 * @param {() => Promise<boolean>} [beforeSelect]  Demandé avant de changer d'écran
 *   (modifications non enregistrées) : false = on reste sur l'écran actuel.
 * @returns {() => ScreenId} Fonction qui renvoie l'écran actif.
 */
export function initScreenTabs(tabList, panel, onSelect, beforeSelect) {
  const tabs = initTabs(tabList, {
    attribute: 'screen',
    panel,
    onSelect: (id) => onSelect(/** @type {ScreenId} */ (id)),
    beforeSelect,
  });
  return () => /** @type {ScreenId} */ (tabs.active());
}
