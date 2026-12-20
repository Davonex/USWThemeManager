// @ts-check
/**
 * « Vérifier les images » : pour chaque skin d'un thème, les images introuvables et les
 * textures demandées mais absentes du skin, avec leur gravité (parsers/textureUsage.js).
 * Lecture seule ; porte sur la version enregistrée du thème et des skins.
 * @module services/imageCheck
 */
import { checkSkinImages, textureUses } from '../parsers/textureUsage.js';

/**
 * @typedef {object} SkinImageReport
 * @property {string} skin  Nom du skin.
 * @property {import('../parsers/textureUsage.js').ImageCheckItem[]} images
 */

/**
 * @typedef {object} ImageCheck
 * @property {(theme: import('./themeLibrary.js').ThemeEntry) => Promise<SkinImageReport[]>} check
 */

/**
 * @param {object} options
 * @param {import('./themeLibrary.js').ThemeLibrary} options.library
 * @returns {ImageCheck}
 */
export function createImageCheck({ library }) {
  return {
    async check(theme) {
      const { baseTheme } = theme.header;
      // BaseTheme introuvable : le thème seul (l'avertissement est déjà dans la liste des thèmes).
      const baseIni = baseTheme ? (library.findTheme(baseTheme)?.ini ?? null) : null;
      const uses = textureUses(theme.ini, baseIni);

      /** @type {SkinImageReport[]} */
      const reports = [];
      for (const entry of theme.skins) {
        /** @type {Set<string>} */
        const missing = new Set();
        const files = new Set(entry.skin.textures.map(({ file }) => file).filter(Boolean));
        for (const file of files) {
          if ((await library.locateTexture(entry, file)) === null) missing.add(file);
        }
        reports.push({ skin: entry.name, images: checkSkinImages(entry.skin, uses, missing) });
      }
      return reports;
    },
  };
}
