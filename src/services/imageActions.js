// @ts-check
/**
 * Actions de la fenêtre « Images du thème » qui écrivent sur le disque : supprimer des
 * images inutilisées. Dossier de travail seulement ; tout est vérifié avant la première
 * écriture ; chaque fichier modifié ou supprimé est d'abord copié dans BACKUP_DIR.
 * @module services/imageActions
 */
import { copyFile, mkdir, rm, stat } from 'node:fs/promises';
import path from 'node:path';
import { pathKey } from '../parsers/imageUsage.js';
import { isValidImageFile, removeTextureFiles } from '../parsers/themeEdits.js';
import { backupStamp, writeAtomic } from '../utils/fileWrite.js';
import { resolveInside } from '../utils/safePath.js';
import { encodeOrFail, ThemeWriteError } from './themeWriter.js';

/**
 * Même dossier (casse ignorée, comme le disque de Windows).
 * @param {string} a
 * @param {string} b
 */
const sameDir = (a, b) => path.resolve(a).toLowerCase() === path.resolve(b).toLowerCase();

/** Nombre d'images au plus par demande. */
const MAX_FILES = 500;

/**
 * @typedef {object} DeleteResult
 * @property {string[]} deleted  Images supprimées.
 * @property {{ skin: string, texture: string }[]} removedTextures  Lignes [Textures]
 *   retirées des skins.
 */

/**
 * @typedef {object} ImageActions
 * @property {(theme: import('./themeLibrary.js').ThemeEntry, files: string[]) =>
 *   Promise<DeleteResult>} deleteImages  Images inutilisées du dossier du thème ; refus
 *   ({@link ThemeWriteError}) si l'une est utilisée, absente ou nommée par un autre thème.
 */

/**
 * @param {object} options
 * @param {import('./themeLibrary.js').ThemeLibrary} options.library
 * @param {import('./themeImages.js').ThemeImages} options.themeImages
 * @param {string} options.backupDir
 * @param {() => Date} [options.now]
 * @param {(file: string) => Promise<void>} [options.removeFile]  Suppression d'un fichier
 *   (remplaçable dans les tests).
 * @returns {ImageActions}
 */
export function createImageActions({
  library,
  themeImages,
  backupDir,
  now = () => new Date(),
  removeFile = rm,
}) {
  /**
   * Noms reçus du navigateur : images du dossier du thème lui-même, jamais un chemin.
   * @param {string} dir
   * @param {unknown} files
   * @returns {string[]}
   */
  function checkNames(dir, files) {
    const isValid =
      Array.isArray(files) &&
      files.length > 0 &&
      files.length <= MAX_FILES &&
      files.every(
        (file) =>
          typeof file === 'string' &&
          isValidImageFile(file) &&
          !/[/\\]/.test(file) &&
          resolveInside(dir, file) !== null,
      );
    if (!isValid) throw new ThemeWriteError('INVALID_FILE_NAME', 400, 'Invalid image name');
    return /** @type {string[]} */ (files);
  }

  /**
   * Autres thèmes dont un skin nomme un de ces fichiers : par « ../<dossier>/<fichier> »
   * (cherché par le jeu dans chaque dossier de thèmes), ou par un chemin qui y mène depuis
   * le dossier du skin (skin rangé dans le dossier de ce thème).
   * @param {import('./themeLibrary.js').ThemeEntry} theme
   * @param {string} folder
   * @param {Set<string>} keys  Fichiers, en pathKey.
   * @param {Set<string>} targets  Chemins absolus des fichiers, en minuscules.
   */
  function otherThemesUsing(theme, folder, keys, targets) {
    const prefix = `../${folder.toLowerCase()}/`;
    const names = new Set();
    for (const other of library.list()) {
      if (other === theme) continue;
      for (const entry of other.skins) {
        const isUsing = entry.skin.textures.some(({ file }) => {
          if (!file) return false;
          const key = pathKey(file);
          return (
            (key.startsWith(prefix) && keys.has(key.slice(prefix.length))) ||
            targets.has(path.resolve(entry.dir, file).toLowerCase())
          );
        });
        if (isUsing) names.add(other.header.name);
      }
    }
    return [...names].sort((a, b) => a.localeCompare(b, 'en'));
  }

  return {
    async deleteImages(given, files) {
      // Thèmes relus : on décide d'après le disque, pas d'après une lecture ancienne (un skin
      // changé dans un éditeur de texte peut s'être mis à utiliser l'image).
      await library.load();
      const theme = library.findTheme(given.header.name);
      if (!theme) throw new ThemeWriteError('THEME_NOT_FOUND', 404, 'Theme not found');
      if (!theme.isWritable) {
        throw new ThemeWriteError('THEME_READ_ONLY', 403, 'Theme is outside THEMES_DIR');
      }
      const first = theme.skins[0];
      if (!first) throw new ThemeWriteError('THEME_NOT_FOUND', 404, 'Theme has no skin');
      const dir = first.dir;
      // Tous les skins dans le dossier du thème, côté dossier de travail : jamais d'écriture
      // dans le jeu, et « inutilisée » vaut pour tous les skins qui partagent ces images.
      if (theme.skins.some((entry) => !entry.isWritable || !sameDir(entry.dir, dir))) {
        throw new ThemeWriteError('THEME_READ_ONLY', 403, 'A skin is outside the theme folder');
      }
      const folder = path.basename(dir);
      const names = checkNames(dir, files);
      // Une ligne de skin peut nommer le fichier tel quel ou par « ../<dossier>/<fichier> ».
      const keys = new Set(
        names.flatMap((name) => [pathKey(name), pathKey(`../${folder}/${name}`)]),
      );

      // Usage d'après la version enregistrée (celle que l'on modifie).
      const base = theme.header.baseTheme ? library.findTheme(theme.header.baseTheme) : null;
      const { images } = await themeImages.report(theme, first, {
        themeIni: theme.ini,
        baseIni: base?.ini ?? null,
        skin: first.skin,
        baseFolder: base?.skins[0] ? path.basename(base.skins[0].dir) : '',
      });
      const ownImages = new Map(
        images
          .filter((image) => image.group === 'theme')
          .map((image) => [pathKey(image.value), image]),
      );
      /** Noms tels qu'ils sont sur le disque. */
      const values = names.map((name) => {
        const image = ownImages.get(pathKey(name));
        if (!image) {
          throw new ThemeWriteError('IMAGE_NOT_FOUND', 404, 'Image not found', { file: name });
        }
        if (image.uses.length > 0) {
          throw new ThemeWriteError('IMAGE_IN_USE', 409, 'Image is used', { file: name });
        }
        return image.value;
      });
      const targets = values.map((value) => /** @type {string} */ (resolveInside(dir, value)));
      const others = otherThemesUsing(
        theme,
        folder,
        keys,
        new Set(targets.map((target) => path.resolve(target).toLowerCase())),
      );
      if (others.length > 0) {
        throw new ThemeWriteError('IMAGE_USED_BY_OTHER_THEME', 409, 'Image used by a theme', {
          themes: others.join(', '),
        });
      }

      // Skins à réécrire : vérifiés inchangés sur le disque, nouveau contenu préparé.
      /** @type {{ entry: import('./themeLibrary.js').SkinEntry, bytes: Uint8Array }[]} */
      const skinWrites = [];
      /** @type {DeleteResult['removedTextures']} */
      const removedTextures = [];
      for (const entry of theme.skins) {
        const { text, removed } = removeTextureFiles(entry.text, keys);
        if (removed.length === 0) continue;
        if ((await stat(entry.file)).mtimeMs !== entry.mtimeMs) {
          throw new ThemeWriteError('THEME_CHANGED_ON_DISK', 409, 'Skin changed on disk');
        }
        skinWrites.push({ entry, bytes: encodeOrFail(text, entry.encoding) });
        removedTextures.push(...removed.map((texture) => ({ skin: entry.name, texture })));
      }

      // Écritures : sauvegardes, skins, puis images (le nom exact du disque). Même en cas
      // d'échec en route, les thèmes sont relus : un skin déjà réécrit a une nouvelle date.
      try {
        const saved = path.join(backupDir, backupStamp(now()), folder);
        await mkdir(saved, { recursive: true });
        for (const file of [...targets, ...skinWrites.map(({ entry }) => entry.file)]) {
          await copyFile(file, path.join(saved, path.basename(file)));
        }
        for (const { entry, bytes } of skinWrites) await writeAtomic(entry.file, bytes);
        for (const file of targets) await removeFile(file);
      } finally {
        await library.load();
      }
      return { deleted: values, removedTextures };
    },
  };
}
