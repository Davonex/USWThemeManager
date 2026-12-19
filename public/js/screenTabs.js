// @ts-check
/**
 * Colonne de gauche : écrans (Chargement, Menu principal…) et fenêtres (Recherche, Quitter),
 * en deux groupes à onglets. Un seul écran actif pour les deux groupes ; un seul panneau
 * (l'aperçu) commandé par tous les écrans. Clavier : voir tabs.js.
 * @module screenTabs
 */
import { initTabs } from './tabs.js';

/**
 * @typedef {'loading' | 'main' | 'options' | 'quit' | 'song' | 'sing' | 'score' | 'search'
 *   | 'error' | 'pause' | 'songMenu' | 'playlist' | 'songMenuMain' | 'songMenuMedley'
 *   | 'songMenuPlaylist' | 'songMenuPlaylistNew' | 'songMenuPlaylistLoad' | 'songMenuPlaylistDel'
 *   | 'songMenuPlaylistDelItem' | 'songMenuParty' | 'songMenuJukebox'
 *   | 'jukebox'
 *   | 'jukeboxPlaylist'
 *   | 'statDetail'
 *   | 'statMain'
 *   | 'about'
 *   | 'help'
 *   | 'tournamentWin'
 *   | 'tournamentRounds'
 *   | 'tournamentOptions'
 *   | 'tournamentPlayer'
 *   | 'partyRounds'
 *   | 'partyPlayer'
 *   | 'partyOptions'
 *   | 'name'} ScreenId
 */

/**
 * @param {HTMLElement} tabList  Conteneur des boutons `[data-screen]` (les deux groupes).
 * @param {HTMLElement} panel    Panneau commandé par les onglets.
 * @param {(screen: ScreenId) => void} onSelect
 * @param {() => Promise<boolean>} [beforeSelect]  Demandé avant de changer d'écran
 *   (modifications non enregistrées) : false = on reste sur l'écran actuel.
 * @param {HTMLElement} [groupList]  Onglets des groupes `[data-screen-group]`, chacun
 *   montrant sa liste (`aria-controls`). Changer de groupe ne change pas l'écran affiché.
 * @returns {() => ScreenId} Fonction qui renvoie l'écran actif.
 */
export function initScreenTabs(tabList, panel, onSelect, beforeSelect, groupList) {
  const tabs = initTabs(tabList, {
    attribute: 'screen',
    panel,
    onSelect: (id) => {
      if (groups) enableGroup(`screen-list-${groups.active()}`);
      onSelect(/** @type {ScreenId} */ (id));
    },
    beforeSelect,
  });
  /** @type {import('./tabs.js').Tabs | null} */
  let groups = null;
  if (!groupList) return () => /** @type {ScreenId} */ (tabs.active());

  const screenButtons = /** @type {HTMLElement[]} */ ([
    ...tabList.querySelectorAll('[data-screen]'),
  ]);
  /** Groupe (id de sa liste) de chaque écran. */
  const listOf = (/** @type {HTMLElement} */ button) => button.closest('.screen-list')?.id ?? '';

  /**
   * Les flèches du clavier ne vont que vers les écrans du groupe visible (l'écran actif reste
   * toujours atteignable).
   * @param {string} visibleList  id de la liste visible.
   */
  function enableGroup(visibleList) {
    for (const button of screenButtons) {
      const id = button.dataset.screen ?? '';
      tabs.setEnabled(id, listOf(button) === visibleList || id === tabs.active());
    }
  }

  groups = initTabs(groupList, {
    attribute: 'screen-group',
    onSelect: (group) => enableGroup(`screen-list-${group}`),
  });
  // Au démarrage : le groupe de l'écran actif.
  const active = screenButtons.find((button) => button.dataset.screen === tabs.active());
  const startList = active ? listOf(active) : 'screen-list-screens';
  groups.select(startList.replace('screen-list-', ''));
  enableGroup(startList);
  return () => /** @type {ScreenId} */ (tabs.active());
}
