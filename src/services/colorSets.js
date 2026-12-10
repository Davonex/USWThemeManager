// @ts-check
/**
 * Bibliothèque des jeux de couleurs : un fichier `<Nom>.ini` (section [Colors] au format
 * USDX, UTF-8) par jeu, dans COLOR_SETS_DIR. Jamais dans le jeu ni dans les thèmes.
 * Avant de remplacer ou de supprimer un jeu, copie datée dans BACKUP_DIR/<date>/color-sets.
 * @module services/colorSets
 */
import { copyFile, mkdir, readdir, readFile, rm, stat } from 'node:fs/promises';
import path from 'node:path';
import { formatColorSet, isColorName, parseColorSet } from '../parsers/colorSet.js';
import { themeWarning } from '../parsers/themeWarning.js';
import { backupStamp, isSafeFileName, writeAtomic } from '../utils/fileWrite.js';
import { resolveInside } from '../utils/safePath.js';

const EXTENSION = '.ini';
const MAX_COLORS = 500;
const MAX_COMPONENT = 255;

/** Erreur de la bibliothèque portant un code d'API et un statut HTTP. */
export class ColorSetError extends Error {
  /**
   * @param {string} code
   * @param {number} status
   * @param {string} message
   */
  constructor(code, status, message) {
    super(message);
    this.name = 'ColorSetError';
    this.code = code;
    this.status = status;
  }
}

/**
 * Couleurs reçues du navigateur : objet `nom → [r, v, b]`, au moins une, au plus 500.
 * @param {unknown} colors
 * @returns {colors is import('../parsers/colorSet.js').ColorSet}
 */
export function isValidColorSet(colors) {
  if (typeof colors !== 'object' || colors === null || Array.isArray(colors)) return false;
  const entries = Object.entries(colors);
  if (entries.length === 0 || entries.length > MAX_COLORS) return false;
  return entries.every(
    ([name, rgb]) =>
      isColorName(name) &&
      Array.isArray(rgb) &&
      rgb.length === 3 &&
      rgb.every((c) => Number.isInteger(c) && c >= 0 && c <= MAX_COMPONENT),
  );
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
 * @typedef {object} ColorSets
 * @property {() => Promise<{ sets: { name: string,
 *   colors: import('../parsers/colorSet.js').ColorSet }[],
 *   warnings: import('../parsers/themeWarning.js').ThemeWarning[] }>} list
 * @property {(name: string, colors: import('../parsers/colorSet.js').ColorSet) => Promise<void>} save
 * @property {(name: string) => Promise<void>} remove
 */

/**
 * @param {object} options
 * @param {string} options.dir  COLOR_SETS_DIR.
 * @param {string} options.backupDir
 * @param {() => Date} [options.now]
 * @returns {ColorSets}
 */
export function createColorSets({ dir, backupDir, now = () => new Date() }) {
  /**
   * Chemin du fichier d'un jeu, après vérification du nom.
   * @param {string} name
   */
  function fileOf(name) {
    const file = isSafeFileName(name) ? resolveInside(dir, `${name}${EXTENSION}`) : null;
    if (!file) throw new ColorSetError('INVALID_NAME', 400, 'Invalid color set name');
    return file;
  }

  /** @param {string} file */
  async function backup(file) {
    const folder = path.join(backupDir, backupStamp(now()), 'color-sets');
    await mkdir(folder, { recursive: true });
    await copyFile(file, path.join(folder, path.basename(file)));
  }

  return {
    async list() {
      /** @type {string[]} */
      let names;
      try {
        names = await readdir(dir);
      } catch {
        return { sets: [], warnings: [] };
      }
      const sets = [];
      const warnings = [];
      const files = names
        .filter((file) => file.toLowerCase().endsWith(EXTENSION))
        .sort((a, b) => a.localeCompare(b));
      for (const file of files) {
        const name = file.slice(0, -EXTENSION.length);
        try {
          const parsed = parseColorSet(await readFile(path.join(dir, file), 'utf8'));
          sets.push({ name, colors: parsed.colors });
          for (const warning of parsed.warnings) {
            warnings.push({ ...warning, params: { ...warning.params, colorSet: name } });
          }
        } catch {
          warnings.push(
            themeWarning('UNREADABLE_COLOR_SET', 'Unreadable color set', { colorSet: name }),
          );
        }
      }
      return { sets, warnings };
    },

    async save(name, colors) {
      const file = fileOf(name);
      if (!isValidColorSet(colors)) {
        throw new ColorSetError('INVALID_COLORS', 400, 'Invalid colors');
      }
      await mkdir(dir, { recursive: true });
      if (await exists(file)) await backup(file);
      await writeAtomic(file, formatColorSet(colors));
    },

    async remove(name) {
      const file = fileOf(name);
      if (!(await exists(file))) {
        throw new ColorSetError('COLOR_SET_NOT_FOUND', 404, 'Color set not found');
      }
      await backup(file);
      await rm(file);
    },
  };
}
