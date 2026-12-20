// @ts-check
/**
 * Actions de la fenêtre « Images du thème » qui écrivent sur le disque : supprimer des
 * images inutilisées, renommer une image, garder une image parmi ses doublons. Dossier de
 * travail seulement ; tout est vérifié avant la première écriture ; chaque fichier modifié
 * ou supprimé est d'abord copié dans BACKUP_DIR.
 * @module services/imageActions
 */
import { constants, copyFile, mkdir, readdir, readFile, rm, stat } from 'node:fs/promises';
import path from 'node:path';
import { pathKey } from '../parsers/imageUsage.js';
import {
  isValidImageFile,
  removeTextureFiles,
  retargetTextureFiles,
} from '../parsers/themeEdits.js';
import { backupStamp, isSafeFileName, writeAtomic } from '../utils/fileWrite.js';
import { resolveInside } from '../utils/safePath.js';
import { encodeOrFail, ThemeWriteError } from './themeWriter.js';

/**
 * Même dossier (casse ignorée, comme le disque de Windows).
 * @param {string} a
 * @param {string} b
 */
const sameDir = (a, b) => path.resolve(a).toLowerCase() === path.resolve(b).toLowerCase();

/**
 * Même contenu (octet par octet).
 * @param {string} a
 * @param {string} b
 */
async function sameContent(a, b) {
  const [left, right] = await Promise.all([readFile(a), readFile(b)]);
  return left.equals(right);
}

/** « ../<dossier>/<fichier> » : image d'un autre dossier de thème. */
const OTHER_FOLDER_FILE = /^\.\.[\\/][^\\/]+[\\/][^\\/]+$/;

/** Nombre d'images au plus par demande. */
const MAX_FILES = 500;

/**
 * Nouveau nom d'une image : préfixe de l'écran entre crochets (facultatif, « [bg-load] »),
 * nom (mêmes règles qu'un import), extension d'image.
 */
const IMAGE_NAME = /^(\[[A-Za-z0-9_-]{1,40}\])?([^[\]]+)\.(png|jpe?g)$/i;

/**
 * Extension en minuscules (« .JPG » → « jpg ») ; « jpeg » et « jpg » restent distinctes : le
 * fichier garde son extension.
 * @param {string} name
 */
const extensionOf = (name) => path.extname(name).slice(1).toLowerCase();

/**
 * @typedef {object} DeleteResult
 * @property {string[]} deleted  Images supprimées.
 * @property {{ skin: string, texture: string }[]} removedTextures  Lignes [Textures]
 *   retirées des skins.
 */

/**
 * @typedef {object} RenameResult
 * @property {string} file  Ancien nom.
 * @property {string} renamed  Nouveau nom.
 * @property {{ skin: string, texture: string }[]} updatedTextures  Lignes [Textures] réécrites.
 */

/**
 * @typedef {object} KeepResult
 * @property {string} kept  Image gardée.
 * @property {string[]} copies  Ses copies (même contenu), dont les lignes pointent désormais
 *   vers l'image gardée.
 * @property {string[]} deleted  Copies supprimées.
 * @property {{ file: string, themes: string }[]} spared  Copies gardées sur le disque : un
 *   autre thème les nomme.
 * @property {{ skin: string, texture: string }[]} updatedTextures
 */

/**
 * @typedef {object} CopyResult
 * @property {{ value: string, file: string }[]} copied  Chemin d'origine → copie dans le thème.
 * @property {{ value: string, file: string }[]} reused  Même contenu déjà dans le thème.
 * @property {{ skin: string, texture: string }[]} updatedTextures
 */

/**
 * @typedef {object} ImageActions
 * @property {(theme: import('./themeLibrary.js').ThemeEntry, files: string[]) =>
 *   Promise<DeleteResult>} deleteImages  Images inutilisées du dossier du thème ; refus
 *   ({@link ThemeWriteError}) si l'une est utilisée, absente ou nommée par un autre thème.
 * @property {(theme: import('./themeLibrary.js').ThemeEntry, file: string, name: string) =>
 *   Promise<RenameResult>} renameImage  Renomme une image du dossier du thème et réécrit les
 *   lignes des skins qui la nomment ; refus si le nom est pris ou si un autre thème la nomme.
 * @property {(theme: import('./themeLibrary.js').ThemeEntry, file: string,
 *   deleteCopies: boolean) => Promise<KeepResult>} keepImage  Les lignes des skins qui
 *   nomment une copie de l'image (même contenu) la nomment à sa place ; copies supprimées si
 *   demandé, sauf celles qu'un autre thème nomme.
 * @property {(theme: import('./themeLibrary.js').ThemeEntry, values: string[]) =>
 *   Promise<CopyResult>} copyIntoTheme  Images prises dans un autre thème (chemins tels
 *   qu'écrits dans les skins) copiées dans le dossier du thème ; lignes réécrites vers la copie.
 */

/**
 * @param {object} options
 * @param {import('./themeLibrary.js').ThemeLibrary} options.library
 * @param {import('./themeImages.js').ThemeImages} options.themeImages
 * @param {import('./imageFiles.js').ImageFiles} options.imageFiles  Empreintes (doublons).
 * @param {string} options.backupDir
 * @param {() => Date} [options.now]
 * @param {(file: string) => Promise<void>} [options.removeFile]  Suppression d'un fichier
 *   (remplaçable dans les tests).
 * @returns {ImageActions}
 */
export function createImageActions({
  library,
  themeImages,
  imageFiles,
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

  /**
   * Thème relu sur le disque (on décide d'après le disque, pas d'après une lecture ancienne :
   * un skin changé dans un éditeur de texte peut s'être mis à utiliser l'image), modifiable,
   * avec tous ses skins dans son dossier, côté dossier de travail : jamais d'écriture dans le
   * jeu, et « inutilisée » vaut pour tous les skins qui partagent ces images.
   * @param {import('./themeLibrary.js').ThemeEntry} given
   */
  async function openTheme(given) {
    await library.load();
    const theme = library.findTheme(given.header.name);
    if (!theme) throw new ThemeWriteError('THEME_NOT_FOUND', 404, 'Theme not found');
    if (!theme.isWritable) {
      throw new ThemeWriteError('THEME_READ_ONLY', 403, 'Theme is outside THEMES_DIR');
    }
    const first = theme.skins[0];
    if (!first) throw new ThemeWriteError('THEME_NOT_FOUND', 404, 'Theme has no skin');
    const dir = first.dir;
    if (theme.skins.some((entry) => !entry.isWritable || !sameDir(entry.dir, dir))) {
      throw new ThemeWriteError('THEME_READ_ONLY', 403, 'A skin is outside the theme folder');
    }
    return { theme, first, dir, folder: path.basename(dir) };
  }

  /**
   * Images du dossier du thème et leur usage, d'après la version enregistrée (celle que l'on
   * modifie), par `pathKey`.
   * @param {import('./themeLibrary.js').ThemeEntry} theme
   * @param {import('./themeLibrary.js').SkinEntry} first
   */
  async function ownImages(theme, first) {
    const { images } = await savedReport(theme, first);
    return new Map(
      images
        .filter((image) => image.group === 'theme')
        .map((image) => [pathKey(image.value), image]),
    );
  }

  /**
   * Rapport d'images de la version enregistrée du thème.
   * @param {import('./themeLibrary.js').ThemeEntry} theme
   * @param {import('./themeLibrary.js').SkinEntry} first
   */
  async function savedReport(theme, first) {
    const base = theme.header.baseTheme ? library.findTheme(theme.header.baseTheme) : null;
    return themeImages.report(theme, first, {
      themeIni: theme.ini,
      baseIni: base?.ini ?? null,
      skin: first.skin,
      baseFolder: base?.skins[0] ? path.basename(base.skins[0].dir) : '',
    });
  }

  /**
   * Image du dossier du thème, ou refus 404.
   * @param {Map<string, import('../parsers/imageUsage.js').ThemeImage>} images
   * @param {string} name
   */
  function findImage(images, name) {
    const image = images.get(pathKey(name));
    if (!image) {
      throw new ThemeWriteError('IMAGE_NOT_FOUND', 404, 'Image not found', { file: name });
    }
    return image;
  }

  /**
   * Formes sous lesquelles une ligne de skin peut nommer un fichier du dossier du thème : tel
   * quel ou par « ../<dossier>/<fichier> ».
   * @param {string} folder
   * @param {string} name
   */
  const keysOf = (folder, name) => [pathKey(name), pathKey(`../${folder}/${name}`)];

  /**
   * Refus 409 si un autre thème nomme un de ces fichiers.
   * @param {import('./themeLibrary.js').ThemeEntry} theme
   * @param {string} dir
   * @param {string} folder
   * @param {string[]} values  Noms des fichiers dans le dossier du thème.
   */
  function refuseIfOtherThemes(theme, dir, folder, values) {
    const others = themesUsing(theme, dir, folder, values);
    if (others.length > 0) {
      throw new ThemeWriteError('IMAGE_USED_BY_OTHER_THEME', 409, 'Image used by a theme', {
        themes: others.join(', '),
      });
    }
  }

  /**
   * Autres thèmes qui nomment un de ces fichiers, triés.
   * @param {import('./themeLibrary.js').ThemeEntry} theme
   * @param {string} dir
   * @param {string} folder
   * @param {string[]} values
   */
  function themesUsing(theme, dir, folder, values) {
    return otherThemesUsing(
      theme,
      folder,
      new Set(values.map(pathKey)),
      new Set(values.map((value) => path.resolve(dir, value).toLowerCase())),
    );
  }

  /**
   * Skins du thème à réécrire : ceux que `transform` change, vérifiés inchangés sur le
   * disque, nouveau contenu encodé comme lu.
   * @param {import('./themeLibrary.js').ThemeEntry} theme
   * @param {(text: string) => { text: string, textures: string[] }} transform
   */
  /**
   * Un skin du thème nomme encore ce fichier par un chemin que la réécriture ne reconnaît pas
   * (`../NouvelAn/./a.png`, chemin absolu…) : le jeu, lui, le résout. Les lignes de `keys`
   * (réécrites ou retirées) ne comptent pas.
   * @param {import('./themeLibrary.js').ThemeEntry} theme
   * @param {string} target  Chemin absolu du fichier.
   * @param {Set<string>} keys  Formes traitées, en pathKey.
   */
  function stillNamedByTheme(theme, target, keys) {
    const wanted = path.resolve(target).toLowerCase();
    return theme.skins.some((entry) =>
      entry.skin.textures.some(
        ({ file }) =>
          Boolean(file) &&
          !keys.has(pathKey(file)) &&
          path.resolve(entry.dir, file).toLowerCase() === wanted,
      ),
    );
  }

  async function skinRewrites(theme, transform) {
    /** @type {{ entry: import('./themeLibrary.js').SkinEntry, bytes: Uint8Array }[]} */
    const writes = [];
    /** @type {{ skin: string, texture: string }[]} */
    const textures = [];
    for (const entry of theme.skins) {
      const result = transform(entry.text);
      if (result.textures.length === 0) continue;
      if ((await stat(entry.file)).mtimeMs !== entry.mtimeMs) {
        throw new ThemeWriteError('THEME_CHANGED_ON_DISK', 409, 'Skin changed on disk');
      }
      writes.push({ entry, bytes: encodeOrFail(result.text, entry.encoding) });
      textures.push(...result.textures.map((texture) => ({ skin: entry.name, texture })));
    }
    return { writes, textures };
  }

  /**
   * Copie des fichiers dans BACKUP_DIR/<date>/<dossier du thème>/.
   * @param {string} folder
   * @param {string[]} files  Chemins absolus.
   */
  async function backup(folder, files) {
    const saved = path.join(backupDir, backupStamp(now()), folder);
    await mkdir(saved, { recursive: true });
    for (const file of files) await copyFile(file, path.join(saved, path.basename(file)));
  }

  /**
   * Écrit les skins, après leur sauvegarde (et celle des `extraBackups`).
   * @param {string} folder
   * @param {{ entry: import('./themeLibrary.js').SkinEntry, bytes: Uint8Array }[]} writes
   * @param {string[]} extraBackups
   */
  async function backupAndWriteSkins(folder, writes, extraBackups) {
    await backup(folder, [...extraBackups, ...writes.map(({ entry }) => entry.file)]);
    for (const { entry, bytes } of writes) await writeAtomic(entry.file, bytes);
  }

  return {
    async deleteImages(given, files) {
      const { theme, first, dir, folder } = await openTheme(given);
      const names = checkNames(dir, files);
      const keys = new Set(names.flatMap((name) => keysOf(folder, name)));
      const images = await ownImages(theme, first);
      /** Noms tels qu'ils sont sur le disque. */
      const values = names.map((name) => {
        const image = findImage(images, name);
        if (image.uses.length > 0) {
          throw new ThemeWriteError('IMAGE_IN_USE', 409, 'Image is used', { file: name });
        }
        return image.value;
      });
      refuseIfOtherThemes(theme, dir, folder, values);
      for (const value of values) {
        if (stillNamedByTheme(theme, path.join(dir, value), keys)) {
          throw new ThemeWriteError('IMAGE_IN_USE', 409, 'Image is used', { file: value });
        }
      }
      const { writes, textures } = await skinRewrites(theme, (text) => {
        const result = removeTextureFiles(text, keys);
        return { text: result.text, textures: result.removed };
      });

      // Écritures : sauvegardes, skins, puis images (le nom exact du disque). Même en cas
      // d'échec en route, les thèmes sont relus : un skin déjà réécrit a une nouvelle date.
      const targets = values.map((value) => path.join(dir, value));
      try {
        await backupAndWriteSkins(folder, writes, targets);
        for (const file of targets) await removeFile(file);
      } finally {
        await library.load();
      }
      return { deleted: values, removedTextures: textures };
    },

    async renameImage(given, file, name) {
      const { theme, first, dir, folder } = await openTheme(given);
      const [source] = checkNames(dir, [file]);
      const match = typeof name === 'string' ? IMAGE_NAME.exec(name) : null;
      if (
        !match ||
        !isSafeFileName(match[2]) ||
        extensionOf(name) !== extensionOf(source) ||
        resolveInside(dir, name) === null
      ) {
        throw new ThemeWriteError('INVALID_IMAGE_NAME', 400, 'Invalid image name');
      }
      const image = findImage(await ownImages(theme, first), source);
      // Sous Windows, changer la casse seule ne change rien pour le jeu.
      if (pathKey(name) === pathKey(image.value)) {
        throw new ThemeWriteError('IMAGE_NAME_UNCHANGED', 400, 'Same image name');
      }
      // Nom pris par n'importe quel fichier du dossier (casse ignorée, comme le disque).
      if ((await readdir(dir)).some((entry) => entry.toLowerCase() === name.toLowerCase())) {
        throw new ThemeWriteError('IMAGE_NAME_TAKEN', 409, 'Image name taken', { file: name });
      }
      refuseIfOtherThemes(theme, dir, folder, [image.value]);
      // Ligne que la réécriture ne reconnaît pas : elle nommerait un fichier absent.
      if (
        stillNamedByTheme(theme, path.join(dir, image.value), new Set(keysOf(folder, image.value)))
      ) {
        throw new ThemeWriteError('IMAGE_NAMED_BY_PATH', 409, 'Image named by an unusual path', {
          file: image.value,
        });
      }
      const targets = new Map(keysOf(folder, image.value).map((key) => [key, name]));
      const { writes, textures } = await skinRewrites(theme, (text) => {
        const result = retargetTextureFiles(text, targets);
        return { text: result.text, textures: result.changed };
      });

      // Copie sous le nouveau nom, skins, puis ancien fichier retiré : à chaque instant, les
      // skins nomment un fichier qui existe.
      const from = path.join(dir, image.value);
      const to = path.join(dir, name);
      try {
        await backup(folder, [from, ...writes.map(({ entry }) => entry.file)]);
        await copyFile(from, to, constants.COPYFILE_EXCL);
        for (const { entry, bytes } of writes) await writeAtomic(entry.file, bytes);
        await removeFile(from);
      } finally {
        await library.load();
      }
      return { file: image.value, renamed: name, updatedTextures: textures };
    },

    async copyIntoTheme(given, values) {
      const { theme, first, dir, folder } = await openTheme(given);
      if (
        !Array.isArray(values) ||
        values.length === 0 ||
        values.length > MAX_FILES ||
        values.some((value) => typeof value !== 'string')
      ) {
        throw new ThemeWriteError('INVALID_FILE_NAME', 400, 'Invalid image list');
      }
      const { borrowed } = await savedReport(theme, first);
      // Première ligne qui nomme chaque fichier (même chemin à la casse et aux barres près).
      const byKey = new Map();
      for (const image of borrowed) {
        const key = pathKey(image.value);
        if (image.found && !byKey.has(key)) byKey.set(key, image);
      }
      const taken = new Set((await readdir(dir)).map((name) => name.toLowerCase()));
      /** Fichier copié ou réutilisé, par chemin d'origine (pathKey). */
      const targets = new Map();
      /** @type {{ source: string, file: string }[]} */
      const copies = [];
      /** Nom prévu dans cette demande (minuscules) → fichier source. */
      const planned = new Map();
      /** @type {CopyResult['copied']} */
      const copied = [];
      /** @type {CopyResult['reused']} */
      const reused = [];
      for (const value of values) {
        const key = pathKey(value);
        if (targets.has(key)) continue;
        const image = byKey.get(key);
        const entry = theme.skins.find(({ name }) => name === image?.skin);
        const source = image && entry ? await library.locateTexture(entry, image.value) : null;
        if (!image || !source) {
          throw new ThemeWriteError('IMAGE_NOT_FOUND', 404, 'Image not found', { file: value });
        }
        // Même nom libre : copié ; pris au même contenu : réutilisé ; sinon nom suffixé du
        // thème d'origine. Jamais d'écrasement.
        let [file] = checkNames(dir, [image.file]);
        let isCopy = !taken.has(file.toLowerCase());
        // Nom déjà prévu par cette même demande : on compare à sa source (pas encore copiée).
        const existing = planned.get(file.toLowerCase()) ?? path.join(dir, file);
        if (!isCopy && !(await sameContent(source, existing))) {
          const dot = file.lastIndexOf('.');
          [file] = checkNames(dir, [`${file.slice(0, dot)}-${image.folder}${file.slice(dot)}`]);
          if (taken.has(file.toLowerCase())) {
            throw new ThemeWriteError('IMAGE_NAME_TAKEN', 409, 'Image name taken', { file });
          }
          isCopy = true;
        }
        targets.set(key, file);
        if (isCopy) {
          taken.add(file.toLowerCase());
          planned.set(file.toLowerCase(), source);
          copies.push({ source, file });
          copied.push({ value: image.value, file });
        } else {
          reused.push({ value: image.value, file });
        }
      }
      const { writes, textures } = await skinRewrites(theme, (text) => {
        const result = retargetTextureFiles(text, targets, { wholeValue: true });
        return { text: result.text, textures: result.changed };
      });

      // Copies d'abord, puis skins : les skins nomment toujours un fichier qui existe. Le
      // thème d'origine n'est que lu.
      try {
        for (const { source, file } of copies) {
          await copyFile(source, path.join(dir, file), constants.COPYFILE_EXCL);
        }
        await backupAndWriteSkins(folder, writes, []);
      } finally {
        await library.load();
      }
      return { copied, reused, updatedTextures: textures };
    },

    async keepImage(given, file, deleteCopies) {
      const { theme, first, dir, folder } = await openTheme(given);
      if (typeof deleteCopies !== 'boolean') {
        throw new ThemeWriteError('INVALID_REQUEST', 400, 'deleteCopies must be a boolean');
      }
      const files = await imageFiles.list(dir);
      // Image gardée : une du thème, ou une du BaseTheme (« ../Modern/<fichier> », jamais
      // modifiée : les lignes y pointeront).
      const fromBase = typeof file === 'string' && OTHER_FOLDER_FILE.test(file);
      let kept = '';
      let hash = '';
      if (fromBase) {
        const { images } = await savedReport(theme, first);
        const image = images.find(
          (candidate) => candidate.group === 'base' && pathKey(candidate.value) === pathKey(file),
        );
        const located = image ? await library.locateTexture(first, image.value) : null;
        if (!image || !located) {
          throw new ThemeWriteError('IMAGE_NOT_FOUND', 404, 'Image not found', { file });
        }
        kept = image.value;
        const name = path.basename(located).toLowerCase();
        const infos = await imageFiles.list(path.dirname(located));
        hash = infos.find((info) => info.name.toLowerCase() === name)?.hash ?? '';
      } else {
        const [name] = checkNames(dir, [file]);
        kept = findImage(await ownImages(theme, first), name).value;
        hash = files.find((info) => pathKey(info.name) === pathKey(kept))?.hash ?? '';
      }
      // Copies : même contenu (empreinte), dans le dossier du thème ; fichier illisible
      // (empreinte vide) : contenu inconnu, jamais une copie.
      const copies = files
        .filter(
          (info) =>
            hash !== '' && info.hash === hash && (fromBase || pathKey(info.name) !== pathKey(kept)),
        )
        .map((info) => info.name);
      if (copies.length === 0) {
        throw new ThemeWriteError('IMAGE_NO_COPY', 409, 'Image has no copy', { file: kept });
      }
      const targets = new Map(
        copies.flatMap((copy) => keysOf(folder, copy)).map((key) => [key, kept]),
      );
      const { writes, textures } = await skinRewrites(theme, (text) => {
        const result = retargetTextureFiles(text, targets, { wholeValue: fromBase });
        return { text: result.text, textures: result.changed };
      });
      // Copies plus nommées par ce thème ; celles qu'un autre thème nomme restent.
      /** @type {KeepResult['spared']} */
      const spared = [];
      /** @type {string[]} */
      const deleted = [];
      if (deleteCopies) {
        for (const copy of copies) {
          const themes = themesUsing(theme, dir, folder, [copy]);
          if (stillNamedByTheme(theme, path.join(dir, copy), new Set(keysOf(folder, copy)))) {
            themes.unshift(theme.header.name);
          }
          if (themes.length > 0) spared.push({ file: copy, themes: themes.join(', ') });
          else deleted.push(copy);
        }
      }

      const removed = deleted.map((copy) => path.join(dir, copy));
      try {
        await backupAndWriteSkins(folder, writes, removed);
        for (const target of removed) await removeFile(target);
      } finally {
        await library.load();
      }
      return { kept, copies, deleted, spared, updatedTextures: textures };
    },
  };
}
