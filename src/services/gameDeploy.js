// @ts-check
/**
 * « Tester dans le jeu » : copie un thème du dossier de travail (version enregistrée) dans le
 * dossier des thèmes lu par USDX installé (%APPDATA%\ultrastardx\themes, voir
 * UPlatformWindows.GetModifiableAssetPaths). Règles :
 * - seulement un thème du dossier de travail (THEMES_DIR) ; jamais d'écriture dans le jeu ;
 * - un thème déjà présent n'est remplacé qu'avec `replace`, après une sauvegarde datée de
 *   l'ancien (fichier .ini et dossiers) dans BACKUP_DIR ;
 * - chaque dossier de skin est remplacé en entier (copie complète puis échange) : le jeu voit
 *   exactement ce que montre l'outil ;
 * - les images « ../Modern/… » du skin absentes à côté du thème copié y sont ajoutées (USDX
 *   les cherche par rapport au dossier du skin).
 * @module services/gameDeploy
 */
import { randomBytes } from 'node:crypto';
import { copyFile, cp, mkdir, readFile, rename, rm, stat } from 'node:fs/promises';
import path from 'node:path';
import { parseIni, sectionEntries } from '../parsers/iniFile.js';
import { decodeText } from '../parsers/textEncoding.js';
import { textureUses, verdictFor } from '../parsers/textureUsage.js';
import { backupStamp, writeAtomic } from '../utils/fileWrite.js';
import { resolveInside } from '../utils/safePath.js';
import { ThemeWriteError } from './themeWriter.js';

const PARENT_PREFIX = /^\.\.[\\/]/;
/** Sous-dossier de BACKUP_DIR pour ce qui est remplacé dans le dossier du jeu. */
const BACKUP_SUBFOLDER = 'jeu';

/** @param {string} file */
async function exists(file) {
  try {
    await stat(file);
    return true;
  } catch {
    return false;
  }
}

/**
 * @typedef {object} DeployResult
 * @property {string} theme  Nom du fichier du thème copié, sans « .ini ».
 * @property {boolean} replaced  Un thème du même nom a été remplacé (et sauvegardé).
 * @property {string[]} addedImages  Images « ../… » ajoutées à côté du thème copié.
 * @property {MissingImage[]} missingImages  Images « ../… » introuvables (ou hors des
 *   dossiers), triées par fichier.
 */

/**
 * Image introuvable et sa gravité : « fix » si un élément du thème ou le code du jeu
 * l'utilise (parsers/textureUsage.js).
 * @typedef {object} MissingImage
 * @property {string} file  Chemin écrit dans le skin.
 * @property {import('../parsers/textureUsage.js').ImageVerdict} verdict
 * @property {import('../parsers/textureUsage.js').TextureUse[]} uses
 */

/**
 * @typedef {object} GameDeploy
 * @property {boolean} isEnabled  Un dossier des thèmes du jeu est configuré et autorisé.
 * @property {(theme: import('./themeLibrary.js').ThemeEntry, replace: boolean)
 *   => Promise<DeployResult>} deploy
 */

/**
 * @param {object} options
 * @param {import('./themeLibrary.js').ThemeLibrary} options.library
 * @param {string | null} options.gameThemesDir  Dossier des thèmes du jeu (null : désactivé).
 * @param {string} options.backupDir
 * @param {() => Date} [options.now]
 * @returns {GameDeploy}
 */
export function createGameDeploy({ library, gameThemesDir, backupDir, now = () => new Date() }) {
  return {
    isEnabled: gameThemesDir !== null,

    async deploy(theme, replace) {
      if (!gameThemesDir) {
        throw new ThemeWriteError('DEPLOY_DISABLED', 403, 'No game themes folder');
      }
      if (!theme.isWritable) {
        throw new ThemeWriteError('THEME_READ_ONLY', 403, 'Theme is outside THEMES_DIR');
      }

      // Ce qui sera copié : le fichier du thème et les dossiers de ses skins (chemins relatifs
      // au dossier des thèmes, identiques des deux côtés).
      const themeRoot = path.dirname(theme.file);
      const themeFileName = path.basename(theme.file);
      const themeTarget = resolveInside(gameThemesDir, themeFileName);
      /** @type {Map<string, { source: string, target: string }>} */
      const folders = new Map();
      /** @type {import('./themeLibrary.js').SkinEntry[]} */
      const skins = [];
      for (const skin of theme.skins) {
        // Un skin du jeu (thème de base) est déjà vu par USDX : rien à copier.
        if (!skin.isWritable) continue;
        const relative = path.relative(themeRoot, skin.dir);
        const target = relative === '' ? null : resolveInside(gameThemesDir, relative);
        if (!target || !resolveInside(themeRoot, relative)) continue;
        skins.push(skin);
        folders.set(relative.toLowerCase(), { source: skin.dir, target });
      }
      if (!themeTarget) {
        throw new ThemeWriteError('INVALID_THEME_NAME', 400, 'Invalid theme name');
      }

      const targets = [themeTarget, ...[...folders.values()].map(({ target }) => target)];
      const found = await Promise.all(targets.map(exists));
      const isPresent = found.some(Boolean);
      if (isPresent && !replace) {
        throw new ThemeWriteError('GAME_THEME_EXISTS', 409, 'Theme already in the game folder');
      }

      await mkdir(gameThemesDir, { recursive: true });
      const backupRoot = path.join(backupDir, backupStamp(now()), BACKUP_SUBFOLDER);
      /** @param {string} target */
      const backup = async (target) => {
        if (!(await exists(target))) return;
        const copy = path.join(backupRoot, path.relative(gameThemesDir, target));
        await mkdir(path.dirname(copy), { recursive: true });
        await cp(target, copy, { recursive: true });
      };

      // Dossiers des skins : copie complète à côté, sauvegarde de l'ancien, puis échange.
      for (const { source, target } of folders.values()) {
        const temporary = `${target}.uswtm-${randomBytes(4).toString('hex')}.tmp`;
        try {
          await cp(source, temporary, { recursive: true });
          await backup(target);
          await rm(target, { recursive: true, force: true });
          await rename(temporary, target);
        } finally {
          await rm(temporary, { recursive: true, force: true });
        }
      }
      // Fichier du thème en dernier : USDX ne voit le thème qu'avec son .ini.
      await backup(themeTarget);
      await writeAtomic(themeTarget, await readFile(theme.file));

      const { addedImages, missingImages } = await addParentImages(theme, skins, themeRoot);
      return {
        theme: themeFileName.replace(/\.ini$/i, ''),
        replaced: isPresent,
        addedImages,
        missingImages,
      };
    },
  };

  /**
   * Images « ../… » des skins copiés : ajoutées dans le dossier du jeu si elles n'y sont pas.
   * @param {import('./themeLibrary.js').ThemeEntry} theme
   * @param {import('./themeLibrary.js').SkinEntry[]} skins
   * @param {string} themeRoot
   */
  async function addParentImages(theme, skins, themeRoot) {
    const root = /** @type {string} */ (gameThemesDir);
    /** @type {Set<string>} */
    const added = new Set();
    /** @type {Map<string, string[]>} Fichier introuvable → noms de texture qui le désignent. */
    const missing = new Map();
    /** @param {string} file @param {string} texture */
    const addMissing = (file, texture) =>
      missing.set(file, [...(missing.get(file) ?? []), texture]);
    for (const skin of skins) {
      const { text } = decodeText(await readFile(skin.file));
      for (const { key, value } of sectionEntries(parseIni(text), 'Textures')) {
        if (!PARENT_PREFIX.test(value)) continue;
        const relative = path.join(path.relative(themeRoot, skin.dir), value);
        const target = resolveInside(root, relative);
        // Chemin qui sort du dossier des thèmes : jamais suivi.
        if (!target) {
          addMissing(value, key);
          continue;
        }
        if (await exists(target)) continue;
        const source = await library.locateTexture(skin, value);
        if (!source) {
          addMissing(value, key);
          continue;
        }
        await mkdir(path.dirname(target), { recursive: true });
        await copyFile(source, target);
        added.add(path.relative(root, target).replaceAll('\\', '/'));
      }
    }
    const { baseTheme } = theme.header;
    const baseIni = baseTheme ? (library.findTheme(baseTheme)?.ini ?? null) : null;
    const uses = textureUses(theme.ini, baseIni);
    const missingImages = [...missing.keys()]
      .sort()
      .map((file) => ({ file, ...verdictFor(missing.get(file) ?? [], uses) }));
    return { addedImages: [...added].sort(), missingImages };
  }
}
