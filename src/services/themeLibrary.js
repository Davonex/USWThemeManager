// @ts-check
/**
 * Bibliothèque des thèmes : recherche sur disque des thèmes (.ini à la racine des dossiers
 * de thèmes) et des skins (.ini dans leurs sous-dossiers), comme USDX au démarrage.
 * Lecture seule. Les dossiers sont parcourus dans l'ordre de `themeDirs` : un thème ou un
 * skin déjà trouvé masque ceux de même nom trouvés ensuite.
 * @module services/themeLibrary
 */
import { access, readdir, readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { parseIni } from '../parsers/iniFile.js';
import { parseSkin } from '../parsers/skinFile.js';
import { decodeText } from '../parsers/textEncoding.js';
import { parseThemeHeader } from '../parsers/themeHeader.js';
import { themeWarning } from '../parsers/themeWarning.js';
import { resolveInside } from '../utils/safePath.js';

const INI_EXTENSION = '.ini';

/**
 * @typedef {object} SkinEntry
 * @property {string} name
 * @property {string} dir  Dossier du fichier de skin (base des chemins de textures).
 * @property {number} rootIndex  Index du dossier de thèmes qui le contient.
 * @property {string} file  Chemin du fichier de skin.
 * @property {string} text  Contenu tel que lu (base des modifications de l'éditeur).
 * @property {import('../parsers/textEncoding.js').TextEncodingName} encoding
 * @property {number} mtimeMs  Date de modification lue : détecte un fichier changé entre-temps.
 * @property {boolean} isWritable  Fichier dans le dossier de travail (THEMES_DIR).
 * @property {import('../parsers/skinFile.js').SkinFile} skin
 */

/**
 * Image de fond proposée dans l'éditeur.
 * @typedef {object} BackgroundChoice
 * @property {string} value  Chemin à écrire dans le skin, relatif à son dossier
 *   (« [bg-main]2026.jpg », « ../Modern/[bg-main]blue.jpg »).
 * @property {string} folder  Dossier de thème qui le contient.
 * @property {'theme' | 'base'} group  Dossier du thème lui-même, ou de son BaseTheme.
 */

/**
 * @typedef {object} ThemeEntry
 * @property {import('../parsers/themeHeader.js').ThemeHeader} header
 * @property {import('../parsers/iniFile.js').IniFile} ini
 * @property {number} rootIndex  Index du dossier de thèmes qui le contient.
 * @property {string} file  Chemin du fichier de thème (jamais envoyé au navigateur).
 * @property {string} text  Contenu tel que lu (base des modifications de l'éditeur).
 * @property {import('../parsers/textEncoding.js').TextEncodingName} encoding
 * @property {number} mtimeMs  Date de modification lue : détecte un fichier changé entre-temps.
 * @property {boolean} isWritable  Fichier dans le dossier de travail (THEMES_DIR) : modifiable.
 * @property {SkinEntry[]} skins
 * @property {import('../parsers/themeWarning.js').ThemeWarning[]} warnings
 */

/**
 * @typedef {object} ThemeLibrary
 * @property {() => Promise<void>} load  (Re)lit tous les dossiers.
 * @property {() => Promise<void>} ensureLoaded  Lit les dossiers s'ils ne l'ont jamais été.
 * @property {() => ThemeEntry[]} list
 * @property {(name: string) => ThemeEntry | null} findTheme  Casse ignorée.
 * @property {(theme: ThemeEntry, name: string) => SkinEntry | null} findSkin  Casse ignorée.
 * @property {(skin: SkinEntry, file: string) => Promise<string | null>} locateTexture
 *   Chemin absolu d'un fichier de texture, ou null s'il est introuvable ou hors des dossiers.
 * @property {(skin: SkinEntry, kind?: BackgroundKind, baseFolder?: string) =>
 *   Promise<BackgroundChoice[]>} listBackgrounds  Images utilisables par le skin : son dossier,
 *   puis celui du BaseTheme (`baseFolder`, '' : aucun). Les autres thèmes ne sont pas
 *   proposés : un thème ne doit pas dépendre d'un thème qui peut changer ou manquer.
 * @property {(folder: string) => Promise<string[]>} themeFolders  Dossiers de thème de ce nom
 *   (casse ignorée) : dossier de travail d'abord, puis le jeu.
 */

/**
 * « screen » : fonds d'écran ; « popup » : fond des fenêtres (Quitter, erreurs…) ;
 * « button » : images de bouton ; « icon » : icônes partagées (Thème → Icônes).
 * @typedef {'screen' | 'popup' | 'button' | 'icon'} BackgroundKind
 */

/**
 * Noms de fichiers proposés. Écrans : convention USDX « [bg-main]…, [bg-load]… ».
 * Fenêtres : « [popup…]… », les « [interface]dialog_background… » d'USDX, et les fonds.
 * Images fixes seulement.
 * @type {Record<BackgroundKind, RegExp>}
 */
const BACKGROUND_FILES = {
  screen: /^\[bg[^\]]*\].+\.(?:jpe?g|png)$/i,
  popup: /^(?:\[(?:bg|popup)[^\]]*\]|\[interface\]dialog_background).*\.(?:jpe?g|png)$/i,
  // Boutons : toute image PNG (transparence), sauf les fonds d'écran.
  button: /^(?!\[bg).+\.png$/i,
  // Icônes : PNG ou JPEG (des thèmes comme Blue Sensation ont des icônes JPEG).
  icon: /^(?!\[bg).+\.(?:png|jpe?g)$/i,
};

/** @typedef {Pick<Console, 'warn'>} Logger */

/**
 * @param {string} dir
 * @param {Logger} logger
 * @returns {Promise<import('node:fs').Dirent[]>}
 */
async function listDir(dir, logger) {
  try {
    return await readdir(dir, { withFileTypes: true });
  } catch (error) {
    logger.warn(`Cannot read themes folder ${dir}: ${/** @type {Error} */ (error).message}`);
    return [];
  }
}

/** @param {string} name */
const isIni = (name) => path.extname(name).toLowerCase() === INI_EXTENSION;

/**
 * @typedef {object} IniRead
 * @property {import('../parsers/iniFile.js').IniFile} ini
 * @property {string} text
 * @property {import('../parsers/textEncoding.js').TextEncodingName} encoding
 * @property {number} mtimeMs
 */

/**
 * @param {string} file
 * @param {Logger} logger
 * @returns {Promise<IniRead | null>}
 */
async function readIni(file, logger) {
  try {
    const [buffer, info] = await Promise.all([readFile(file), stat(file)]);
    const { text, encoding } = decodeText(buffer);
    return { ini: parseIni(text), text, encoding, mtimeMs: info.mtimeMs };
  } catch (error) {
    logger.warn(`Cannot read ${file}: ${/** @type {Error} */ (error).message}`);
    return null;
  }
}

/** @param {string} file */
async function exists(file) {
  try {
    await access(file);
    return true;
  } catch {
    return false;
  }
}

/**
 * @param {string} a
 * @param {string} b
 * @returns {boolean} Même dossier (casse ignorée, comme sous Windows).
 */
const sameDir = (a, b) => path.resolve(a).toLowerCase() === path.resolve(b).toLowerCase();

/**
 * @param {object} options
 * @param {readonly string[]} options.themeDirs  Par ordre de priorité.
 * @param {string | null} [options.writableDir]  Seul dossier où l'éditeur peut écrire (THEMES_DIR).
 * @param {Logger} [options.logger]
 * @returns {ThemeLibrary}
 */
export function createThemeLibrary({ themeDirs, writableDir = null, logger = console }) {
  /** @type {ThemeEntry[]} */
  let themes = [];
  /** @type {Promise<void> | null} */
  let firstLoad = null;

  /**
   * Skins de tous les dossiers : sous-dossiers de chaque dossier de thèmes.
   * @param {import('node:fs').Dirent[][]} listings  Contenu de chaque dossier de thèmes.
   */
  async function loadSkins(listings) {
    /** @type {SkinEntry[]} */
    const skins = [];
    for (const [rootIndex, root] of themeDirs.entries()) {
      for (const sub of listings[rootIndex]) {
        if (!sub.isDirectory()) continue;
        const dir = path.join(root, sub.name);
        for (const file of await listDir(dir, logger)) {
          if (!file.isFile() || !isIni(file.name)) continue;
          const skinFile = path.join(dir, file.name);
          const read = await readIni(skinFile, logger);
          if (!read) continue;
          const skin = parseSkin(read.ini);
          const isDuplicate = skins.some(
            (other) =>
              other.name.toLowerCase() === skin.name.toLowerCase() &&
              other.skin.theme.toLowerCase() === skin.theme.toLowerCase(),
          );
          if (!isDuplicate) {
            skins.push({
              name: skin.name,
              dir,
              rootIndex,
              file: skinFile,
              text: read.text,
              encoding: read.encoding,
              mtimeMs: read.mtimeMs,
              isWritable: writableDir !== null && sameDir(root, writableDir),
              skin,
            });
          }
        }
      }
    }
    return skins;
  }

  /**
   * @param {import('node:fs').Dirent[][]} listings
   * @param {SkinEntry[]} skins
   */
  async function loadThemes(listings, skins) {
    /** @type {ThemeEntry[]} */
    const found = [];
    for (const [rootIndex, root] of themeDirs.entries()) {
      for (const file of listings[rootIndex]) {
        if (!file.isFile() || !isIni(file.name)) continue;
        const themeFile = path.join(root, file.name);
        const read = await readIni(themeFile, logger);
        if (!read) continue;
        const header = parseThemeHeader(read.ini, file.name);
        if (found.some((t) => t.header.name.toLowerCase() === header.name.toLowerCase())) continue;
        const themeSkins = skins.filter(
          (entry) => entry.skin.theme.toLowerCase() === header.name.toLowerCase(),
        );
        found.push({
          header,
          ini: read.ini,
          text: read.text,
          encoding: read.encoding,
          mtimeMs: read.mtimeMs,
          file: themeFile,
          rootIndex,
          isWritable: writableDir !== null && sameDir(root, writableDir),
          skins: themeSkins,
          warnings: [],
        });
      }
    }
    return found;
  }

  /** Avertissements qui ne se voient qu'une fois tous les thèmes connus. */
  function checkThemes() {
    for (const theme of themes) {
      const { header, warnings } = theme;
      if (!header.isVersionSupported) {
        warnings.push(
          themeWarning('THEME_VERSION_UNSUPPORTED', 'Theme ignored by USDX: wrong US_Version', {
            version: header.version,
          }),
        );
      }
      if (theme.skins.length === 0) {
        warnings.push(themeWarning('THEME_WITHOUT_SKIN', 'Theme ignored by USDX: no skin'));
      }
      if (header.baseTheme === null) continue;
      const base = findTheme(header.baseTheme);
      if (!base) {
        warnings.push(
          themeWarning('BASE_THEME_NOT_FOUND', 'Base theme not found', {
            baseTheme: header.baseTheme,
          }),
        );
      } else if (base.header.baseTheme !== null) {
        warnings.push(
          themeWarning('NESTED_BASE_THEME', 'A base theme cannot have its own base theme', {
            baseTheme: header.baseTheme,
          }),
        );
      }
    }
  }

  /** @param {string} name */
  function findTheme(name) {
    return themes.find((t) => t.header.name.toLowerCase() === name.toLowerCase()) ?? null;
  }

  async function load() {
    // Chaque dossier de thèmes n'est listé qu'une fois (un seul avertissement s'il manque).
    const listings = await Promise.all(themeDirs.map((dir) => listDir(dir, logger)));
    const skins = await loadSkins(listings);
    themes = await loadThemes(listings, skins);
    checkThemes();
  }

  /**
   * Dossiers de thème d'un nom donné (casse ignorée) : dossier de travail d'abord, puis le jeu.
   * @param {string} folder
   * @returns {Promise<string[]>}
   */
  async function themeFolders(folder) {
    /** @type {string[]} */
    const dirs = [];
    for (const root of themeDirs) {
      const entry = (await listDir(root, logger)).find(
        (item) => item.isDirectory() && item.name.toLowerCase() === folder.toLowerCase(),
      );
      if (entry) dirs.push(path.join(root, entry.name));
    }
    return dirs;
  }

  return {
    load,
    ensureLoaded() {
      firstLoad ??= load();
      return firstLoad;
    },
    list: () => themes,
    findTheme,
    findSkin: (theme, name) =>
      theme.skins.find((s) => s.name.toLowerCase() === name.toLowerCase()) ?? null,

    /**
     * Le chemin est relatif au dossier du skin (« ../Modern/… » compris). S'il n'existe pas,
     * il est cherché au même endroit relatif dans les autres dossiers de thèmes : un skin du
     * dossier de travail peut ainsi utiliser les images de Modern installées avec le jeu.
     */
    async locateTexture(skin, file) {
      const skinRoot = themeDirs[skin.rootIndex];
      const relativeDir = path.relative(skinRoot, skin.dir);
      const inSkinRoot = resolveInside(skinRoot, path.join(relativeDir, file));
      if (inSkinRoot === null) return null;
      const relative = path.relative(skinRoot, inSkinRoot);
      const roots = [skinRoot, ...themeDirs.filter((_, index) => index !== skin.rootIndex)];
      for (const root of roots) {
        const candidate = resolveInside(root, relative);
        if (candidate && (await exists(candidate))) return candidate;
      }
      return null;
    },

    async listBackgrounds(skin, kind = 'screen', baseFolder = '') {
      const pattern = BACKGROUND_FILES[kind];
      const ownFolder = path.basename(skin.dir);
      /** @type {Map<string, BackgroundChoice>} */
      const found = new Map();
      /** @param {string} value @param {string} folder @param {BackgroundChoice['group']} group */
      const add = (value, folder, group) => {
        const key = value.toLowerCase();
        if (!found.has(key)) found.set(key, { value, folder, group });
      };
      /** @param {import('node:fs').Dirent[]} entries */
      const images = (entries) =>
        entries
          .filter((entry) => entry.isFile() && pattern.test(entry.name))
          .map((entry) => entry.name)
          .sort((a, b) => a.localeCompare(b));
      // Dossier du skin : chemins courts, comme dans les skins d'USDX.
      for (const file of images(await listDir(skin.dir, logger))) add(file, ownFolder, 'theme');
      if (baseFolder && baseFolder.toLowerCase() !== ownFolder.toLowerCase()) {
        // Dossier de travail d'abord, puis le jeu : le premier fichier trouvé gagne.
        for (const dir of await themeFolders(baseFolder)) {
          const name = path.basename(dir);
          for (const file of images(await listDir(dir, logger))) {
            add(`../${name}/${file}`, name, 'base');
          }
        }
      }
      return [...found.values()];
    },

    themeFolders,
  };
}
