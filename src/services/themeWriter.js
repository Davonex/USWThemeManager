// @ts-check
/**
 * Enregistrement des thèmes modifiés dans l'éditeur. Règles de sécurité :
 * - écriture uniquement dans le dossier de travail (THEMES_DIR), jamais dans le jeu ;
 * - sauvegarde datée du fichier d'origine (BACKUP_DIR) avant de le remplacer ;
 * - écriture atomique (fichier temporaire, puis renommage) ;
 * - refus (409) si le fichier a changé sur le disque depuis son ouverture dans l'éditeur ;
 * - encodage, fins de ligne et lignes non modifiées conservés (applyEdits).
 * @module services/themeWriter
 */
import { copyFile, mkdir, readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { backgroundWarnings, MAX_BACKGROUND_BYTES, readImageInfo } from '../parsers/imageFile.js';
import { parseIni, sectionEntries } from '../parsers/iniFile.js';
import { backgroundFileName, buttonImageFileName } from '../parsers/screenBackground.js';
import { decodeText, EncodingError, encodeText } from '../parsers/textEncoding.js';
import { applyEdits, isValidImageFile } from '../parsers/themeEdits.js';
import { backupStamp, isSafeFileName, writeAtomic } from '../utils/fileWrite.js';
import { resolveInside } from '../utils/safePath.js';
import { createImageFiles } from './imageFiles.js';

/** Fond importé (« [bg-main]… ») : seule image qu'un import peut réutiliser. */
const REUSABLE_BACKGROUND = /^\[bg-[^\]]+\]/i;

const PARENT_PREFIX = /^\.\.[\\/]/;

/** Erreur d'enregistrement portant un code d'API et un statut HTTP. */
export class ThemeWriteError extends Error {
  /**
   * @param {string} code
   * @param {number} status
   * @param {string} message
   * @param {Record<string, string | number>} [params]  Valeurs du message (traduction).
   */
  constructor(code, status, message, params = {}) {
    super(message);
    this.name = 'ThemeWriteError';
    this.code = code;
    this.status = status;
    this.params = params;
  }
}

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
 * @param {string} text
 * @param {import('../parsers/textEncoding.js').TextEncodingName} encoding
 */
export function encodeOrFail(text, encoding) {
  try {
    return encodeText(text, encoding);
  } catch (error) {
    if (error instanceof EncodingError) {
      throw new ThemeWriteError('TEXT_NOT_ENCODABLE', 422, error.message);
    }
    throw error;
  }
}

/**
 * Modification du skin affiché (fonds), enregistrée avec celles du thème.
 * @typedef {object} SkinChange
 * @property {import('./themeLibrary.js').SkinEntry} skin
 * @property {import('../parsers/themeEdits.js').ThemeEdits} edits
 * @property {number} [version]  Date du fichier lu (obligatoire pour « Enregistrer »).
 */

/**
 * @typedef {object} ThemeWriter
 * @property {(theme: import('./themeLibrary.js').ThemeEntry,
 *   edits: import('../parsers/themeEdits.js').ThemeEdits,
 *   version: number, skinChange?: SkinChange | null) => Promise<{ version: number,
 *   skinVersion: number | null }>} save
 * @property {(theme: import('./themeLibrary.js').ThemeEntry,
 *   edits: import('../parsers/themeEdits.js').ThemeEdits,
 *   name: string, skinChange?: SkinChange | null) => Promise<{ name: string }>} saveAs
 * @property {(skin: import('./themeLibrary.js').SkinEntry,
 *   screen: import('../parsers/screenBackground.js').ScreenId, name: string,
 *   bytes: Uint8Array) => Promise<{ value: string, width: number, height: number,
 *   reused: boolean, replaced: boolean, duplicateOf: string | null, warnings: string[] }>}
 *   importBackground  Image identique déjà dans le dossier : réutilisée (`duplicateOf`).
 * @property {(skin: import('./themeLibrary.js').SkinEntry,
 *   screen: import('../parsers/screenBackground.js').ScreenId, name: string,
 *   bytes: Uint8Array) => Promise<{ value: string, width: number, height: number,
 *   reused: boolean, replaced: boolean, duplicateOf: string | null }>} importButtonImage
 *   Un fichier de même nom au contenu différent est remplacé, après sauvegarde datée ; une
 *   image identique sous un autre nom est seulement signalée (`duplicateOf`).
 * @property {(skin: import('./themeLibrary.js').SkinEntry, name: string,
 *   bytes: Uint8Array) => Promise<{ value: string, width: number, height: number,
 *   reused: boolean, replaced: boolean, duplicateOf: string | null }>} importIcon  Icône `[icon]<nom>.png`, mêmes règles.
 */

/**
 * @param {object} options
 * @param {import('./themeLibrary.js').ThemeLibrary} options.library
 * @param {string | null} options.themesDir  Dossier de travail (THEMES_DIR).
 * @param {string} options.backupDir
 * @param {() => Date} [options.now]
 * @param {import('./imageFiles.js').ImageFiles} [options.imageFiles]  Empreintes des images.
 * @returns {ThemeWriter}
 */
export function createThemeWriter({
  library,
  themesDir,
  backupDir,
  now = () => new Date(),
  imageFiles = createImageFiles(),
}) {
  /** @param {import('./themeLibrary.js').ThemeEntry} theme */
  const baseIniOf = (theme) =>
    (theme.header.baseTheme && library.findTheme(theme.header.baseTheme)?.ini) || null;

  /**
   * Copie datée (un skin va dans un sous-dossier à son nom de thème : pas de collision).
   * @param {string} file
   * @param {string} [subfolder]
   */
  async function backup(file, subfolder = '') {
    const folder = path.join(backupDir, backupStamp(now()), subfolder);
    await mkdir(folder, { recursive: true });
    await copyFile(file, path.join(folder, path.basename(file)));
  }

  /**
   * Nouveau contenu d'un fichier, après vérification qu'il n'a pas changé sur le disque.
   * @param {string} file
   * @param {number} version
   * @param {(text: string) => string} change
   */
  async function prepare(file, version, change) {
    if ((await stat(file)).mtimeMs !== version) {
      throw new ThemeWriteError('THEME_CHANGED_ON_DISK', 409, 'Theme file changed on disk');
    }
    const { text, encoding } = decodeText(await readFile(file));
    return encodeOrFail(change(text), encoding);
  }

  return {
    async save(theme, edits, version, skinChange = null) {
      if (!theme.isWritable || (skinChange && !skinChange.skin.isWritable)) {
        throw new ThemeWriteError('THEME_READ_ONLY', 403, 'Theme is outside THEMES_DIR');
      }
      // Tout est vérifié et préparé avant la première écriture.
      const themeBytes = await prepare(theme.file, version, (text) =>
        applyEdits(text, edits, baseIniOf(theme)),
      );
      // Seul le fond a changé : le fichier du thème n'est pas réécrit.
      const writeTheme = Object.keys(edits).length > 0 || !skinChange;
      const skinBytes = skinChange
        ? await prepare(skinChange.skin.file, skinChange.version ?? Number.NaN, (text) =>
            applyEdits(text, skinChange.edits, null),
          )
        : null;
      if (writeTheme) await backup(theme.file);
      if (skinChange) await backup(skinChange.skin.file, path.basename(skinChange.skin.dir));
      if (writeTheme) await writeAtomic(theme.file, themeBytes);
      if (skinChange && skinBytes) await writeAtomic(skinChange.skin.file, skinBytes);
      await library.load();
      return {
        version: (await stat(theme.file)).mtimeMs,
        skinVersion: skinChange ? (await stat(skinChange.skin.file)).mtimeMs : null,
      };
    },

    async saveAs(theme, edits, name, skinChange = null) {
      if (!themesDir) throw new ThemeWriteError('EDITING_DISABLED', 403, 'THEMES_DIR is not set');
      if (!isSafeFileName(name)) {
        throw new ThemeWriteError('INVALID_THEME_NAME', 400, 'Invalid theme name');
      }
      const themeFile = resolveInside(themesDir, `${name}.ini`);
      const folder = resolveInside(themesDir, name);
      if (!themeFile || !folder) {
        throw new ThemeWriteError('INVALID_THEME_NAME', 400, 'Invalid theme name');
      }
      if (library.findTheme(name) || (await exists(themeFile)) || (await exists(folder))) {
        throw new ThemeWriteError('THEME_ALREADY_EXISTS', 409, 'Theme already exists');
      }

      const text = applyEdits(theme.text, { ...edits, Theme: { Name: name } }, baseIniOf(theme));
      const themeBytes = encodeOrFail(text, theme.encoding);
      await mkdir(folder);
      for (const skin of theme.skins) {
        const skinEdits = skinChange?.skin.file === skin.file ? skinChange.edits : {};
        await copySkin(skin, folder, name, skinEdits);
      }
      await writeAtomic(themeFile, themeBytes);
      await library.load();
      return { name };
    },

    async importBackground(skin, screen, name, bytes) {
      // Fond : un nom déjà pris est refusé (le nom vient du fichier choisi, pas de l'élément).
      // Une image identique déjà dans le dossier est réutilisée : un fond n'est jamais
      // remplacé sur place, le partager ne gêne personne.
      const { value, info, reused, replaced, duplicateOf } = await importImage(
        skin,
        name,
        bytes,
        (format) => backgroundFileName(screen, name, format),
        'refuse',
        'reuse',
      );
      return {
        value,
        width: info.width,
        height: info.height,
        reused,
        replaced,
        duplicateOf,
        warnings: backgroundWarnings(info),
      };
    },

    async importButtonImage(skin, screen, name, bytes) {
      // Image d'élément : le nom vient de l'élément (« [options]ButtonGameImg.png ») ; une
      // nouvelle image pour le même élément remplace l'ancienne, gardée dans les sauvegardes.
      return importPng(skin, name, bytes, buttonImageFileName(screen, name));
    },

    async importIcon(skin, name, bytes) {
      // Icône partagée (Thème → Icônes) : préfixe « [icon] » des icônes de Modern.
      return importPng(skin, name, bytes, `[icon]${name}.png`);
    },
  };

  /**
   * Image PNG d'élément ou d'icône : un fichier de même nom au contenu différent est
   * remplacé, après sauvegarde dans BACKUP_DIR/<date>/<dossier du skin>/.
   * @param {import('./themeLibrary.js').SkinEntry} skin
   * @param {string} name
   * @param {Uint8Array} bytes
   * @param {string} fileName
   */
  async function importPng(skin, name, bytes, fileName) {
    // Image d'élément : sa propre copie, même identique à une autre (elle peut être remplacée
    // sur place sans changer l'autre élément) ; l'image identique est seulement signalée.
    const { value, info, reused, replaced, duplicateOf } = await importImage(
      skin,
      name,
      bytes,
      (format) => {
        // PNG seulement : transparence, et seules images proposées dans la liste.
        if (format !== 'png') {
          throw new ThemeWriteError('PNG_REQUIRED', 400, 'Not a PNG image');
        }
        return fileName;
      },
      (target) => backup(target, path.basename(skin.dir)),
      'report',
    );
    return { value, width: info.width, height: info.height, reused, replaced, duplicateOf };
  }

  /**
   * Copie une image importée dans le dossier du skin.
   * Ordre des contrôles : droits, taille, contenu, nom, image identique, existence du fichier.
   * Un fichier de même nom et de contenu identique est réutilisé (`reused`) : réimporter la même
   * image n'est pas une erreur. Contenu différent : refusé (`'refuse'`), ou remplacé après
   * l'appel de `onExisting` (sauvegarde), `replaced` vaut alors true.
   * Image identique sous un autre nom dans le dossier : `duplicateOf` la nomme ; avec
   * `'reuse'`, elle est prise à la place et rien n'est écrit.
   * @param {import('./themeLibrary.js').SkinEntry} skin
   * @param {string} name  Nom choisi, sans préfixe ni extension.
   * @param {Uint8Array} bytes
   * @param {(format: 'png' | 'jpeg') => string} fileNameOf  Nom du fichier créé (peut refuser
   *   le format en levant une ThemeWriteError).
   * @param {'refuse' | ((target: string) => Promise<void>)} onExisting  Fichier de même nom au
   *   contenu différent : refus, ou fonction appelée avant de le remplacer (sauvegarde).
   * @param {'reuse' | 'report'} onDuplicate
   * @returns {Promise<{ value: string, info: import('../parsers/imageFile.js').ImageInfo,
   *   reused: boolean, replaced: boolean, duplicateOf: string | null }>}
   */
  async function importImage(skin, name, bytes, fileNameOf, onExisting, onDuplicate) {
    if (!skin.isWritable) {
      throw new ThemeWriteError('THEME_READ_ONLY', 403, 'Skin is outside THEMES_DIR');
    }
    if (bytes.byteLength > MAX_BACKGROUND_BYTES) {
      throw new ThemeWriteError('IMAGE_TOO_LARGE', 413, 'Image is too large');
    }
    const info = readImageInfo(bytes);
    if (!info) throw new ThemeWriteError('INVALID_IMAGE', 400, 'Not a PNG or JPEG image');
    if (!isSafeFileName(name)) {
      throw new ThemeWriteError('INVALID_FILE_NAME', 400, 'Invalid file name');
    }
    const value = fileNameOf(info.format);
    const target = resolveInside(skin.dir, value);
    if (!target) throw new ThemeWriteError('INVALID_FILE_NAME', 400, 'Invalid file name');
    const hash = imageFiles.hashOf(bytes);
    const duplicateOf =
      (await imageFiles.list(skin.dir)).find(
        (file) => file.hash === hash && file.name.toLowerCase() !== value.toLowerCase(),
      )?.name ?? null;
    // Réutilisée seulement si c'est un fond (jamais remplacé sur place) : une image
    // d'élément ou une icône l'est à son prochain import, le fond changerait avec elle.
    if (
      duplicateOf !== null &&
      onDuplicate === 'reuse' &&
      REUSABLE_BACKGROUND.test(duplicateOf) &&
      isValidImageFile(duplicateOf)
    ) {
      return { value: duplicateOf, info, reused: true, replaced: false, duplicateOf };
    }
    const isPresent = await exists(target);
    if (isPresent) {
      if (Buffer.compare(await readFile(target), bytes) === 0) {
        return { value, info, reused: true, replaced: false, duplicateOf: null };
      }
      if (onExisting === 'refuse') {
        throw new ThemeWriteError('BACKGROUND_EXISTS', 409, 'A file with this name exists');
      }
      await onExisting(target);
    }
    await writeAtomic(target, bytes);
    return { value, info, reused: false, replaced: isPresent, duplicateOf };
  }
}

/**
 * Copie un skin dans le dossier du nouveau thème, rattaché à ce thème.
 * Images locales du skin : copiées si le skin vient du dossier de travail ; sinon (skin du
 * jeu, en lecture seule) le chemin est réécrit vers le dossier d'origine (« ../Modern/… »),
 * qui sera à côté du nouveau thème dans le jeu. Les chemins « ../ » sont gardés tels quels.
 * @param {import('./themeLibrary.js').SkinEntry} skin
 * @param {string} folder  Dossier du nouveau thème.
 * @param {string} themeName
 * @param {import('../parsers/themeEdits.js').ThemeEdits} skinEdits  Fonds changés dans l'éditeur.
 */
async function copySkin(skin, folder, themeName, skinEdits) {
  const canCopyImages = skin.isWritable;
  const read = decodeText(await readFile(skin.file));
  const encoding = read.encoding;
  const text = applyEdits(read.text, skinEdits, null);
  /** @type {Record<string, string>} */
  const textures = {};
  for (const { key, value } of sectionEntries(parseIni(text), 'Textures')) {
    if (value === '' || PARENT_PREFIX.test(value)) continue;
    if (!canCopyImages) {
      textures[key] = `../${path.basename(skin.dir)}/${value}`;
      continue;
    }
    const source = resolveInside(skin.dir, value);
    const target = resolveInside(folder, value);
    if (!source || !target || !(await exists(source))) continue;
    await mkdir(path.dirname(target), { recursive: true });
    await copyFile(source, target);
  }
  const edits = {
    Skin: { Theme: themeName },
    ...(Object.keys(textures).length ? { Textures: textures } : {}),
  };
  const target = path.join(folder, path.basename(skin.file));
  await writeAtomic(target, encodeOrFail(applyEdits(text, edits, null), encoding));
}
