// @ts-check
/**
 * Textes des images manquantes (Images du thème) : où une texture est utilisée. Fonction pure (testée sous
 * Node), la traduction est passée en paramètre.
 * @module imageCheckText
 */

/**
 * @typedef {object} TextureUse
 * @property {string} screen  Écran d'USDX (clé `gameScreens.<screen>`).
 * @property {string | null} section  Section du thème ; null : chargée par le code du jeu.
 */

/**
 * Usages groupés par écran, dans l'ordre d'arrivée :
 * « Menu principal : MainButtonSolo, MainButtonMulti ; Score ».
 * Un écran sans section (texture chargée par le code du jeu) est nommé seul.
 * @param {TextureUse[]} uses
 * @param {(key: string, params?: Record<string, string | number>) => string} t
 * @returns {string}
 */
export function describeUses(uses, t) {
  /** @type {Map<string, string[]>} */
  const byScreen = new Map();
  for (const { screen, section } of uses) {
    const sections = byScreen.get(screen) ?? [];
    if (section !== null) sections.push(section);
    byScreen.set(screen, sections);
  }
  return [...byScreen]
    .map(([screen, sections]) => {
      const name = t(`gameScreens.${screen}`);
      return sections.length > 0 ? `${name} : ${sections.join(', ')}` : name;
    })
    .join(' ; ');
}
