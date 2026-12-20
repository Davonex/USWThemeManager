// @ts-check
/**
 * « Images du thème » : les images du dossier du thème et de son BaseTheme, avec leur usage
 * (parsers/imageUsage.js), et les images manquantes de chaque skin avec leur gravité
 * (parsers/textureUsage.js, ancien « Vérifier les images »). Lecture seule.
 * @module services/themeImages
 */
import path from 'node:path';
import { borrowedImages, buildImageReport } from '../parsers/imageUsage.js';
import { checkSkinImages, textureUses } from '../parsers/textureUsage.js';

/**
 * @typedef {object} SkinImageReport
 * @property {string} skin  Nom du skin.
 * @property {import('../parsers/textureUsage.js').ImageCheckItem[]} images
 */

/**
 * @typedef {object} ImageReport
 * @property {import('../parsers/imageUsage.js').ThemeImage[]} images
 * @property {(import('../parsers/imageUsage.js').BorrowedImage & { found: boolean })[]} borrowed
 *   Images prises dans un autre thème que le sien et que son BaseTheme ; found : fichier
 *   trouvé (cherché comme le jeu).
 * @property {SkinImageReport[]} missing  Images manquantes, un bloc par skin (vide : toutes
 *   trouvées).
 */

/**
 * @typedef {object} ReportFiles
 * @property {import('../parsers/iniFile.js').IniFile} themeIni  Modifications en attente comprises.
 * @property {import('../parsers/iniFile.js').IniFile | null} baseIni
 * @property {import('../parsers/skinFile.js').SkinFile} skin  Le skin affiché, modifié.
 * @property {string} baseFolder  Dossier du BaseTheme ; '' : aucun.
 */

/**
 * @typedef {object} ThemeImages
 * @property {(theme: import('./themeLibrary.js').ThemeEntry,
 *   skinEntry: import('./themeLibrary.js').SkinEntry, files: ReportFiles) =>
 *   Promise<ImageReport>} report  Le skin affiché avec ses modifications, les autres skins du
 *   thème tels qu'enregistrés.
 */

/**
 * @param {object} options
 * @param {import('./themeLibrary.js').ThemeLibrary} options.library
 * @param {import('./imageFiles.js').ImageFiles} options.imageFiles
 * @returns {ThemeImages}
 */
export function createThemeImages({ library, imageFiles }) {
  /**
   * Images du BaseTheme : dossier de travail d'abord, puis le jeu (un nom trouvé gagne).
   * @param {string} baseFolder
   */
  async function baseImages(baseFolder) {
    /** @type {Map<string, import('./imageFiles.js').ImageFileInfo>} */
    const found = new Map();
    for (const dir of await library.themeFolders(baseFolder)) {
      for (const file of await imageFiles.list(dir)) {
        const key = file.name.toLowerCase();
        if (!found.has(key)) found.set(key, file);
      }
    }
    return [...found.values()].sort((a, b) => a.name.localeCompare(b.name, 'en'));
  }

  return {
    async report(theme, skinEntry, { themeIni, baseIni, skin, baseFolder }) {
      const uses = textureUses(themeIni, baseIni);
      const skins = theme.skins.map((entry) => ({
        entry,
        name: entry.name,
        skin: entry === skinEntry ? skin : entry.skin,
      }));
      const ownFolder = path.basename(skinEntry.dir);
      const images = buildImageReport({
        ownFolder,
        ownFiles: await imageFiles.list(skinEntry.dir),
        baseFolder,
        baseFiles: baseFolder ? await baseImages(baseFolder) : [],
        skins,
        uses,
      });

      /** @type {SkinImageReport[]} */
      const missing = [];
      for (const { entry, name, skin: skinFile } of skins) {
        /** @type {Set<string>} */
        const absent = new Set();
        const files = new Set(skinFile.textures.map(({ file }) => file).filter(Boolean));
        for (const file of files) {
          if ((await library.locateTexture(entry, file)) === null) absent.add(file);
        }
        missing.push({ skin: name, images: checkSkinImages(skinFile, uses, absent) });
      }
      const borrowed = [];
      for (const image of borrowedImages({ ownFolder, baseFolder, skins, uses })) {
        const entry = skins.find(({ name }) => name === image.skin)?.entry ?? skinEntry;
        borrowed.push({
          ...image,
          found: (await library.locateTexture(entry, image.value)) !== null,
        });
      }
      return { images, borrowed, missing };
    },
  };
}
