// @ts-check
/**
 * Fichiers image d'un dossier de thème : taille, dimensions et empreinte (SHA-256), pour la
 * fenêtre « Images du thème » (inutilisées, doublons) et l'import (image déjà présente).
 * Résultats gardés en cache par chemin, tant que la taille et la date du fichier ne changent
 * pas : Modern compte plusieurs centaines d'images.
 * @module services/imageFiles
 */
import { createHash } from 'node:crypto';
import { readdir, readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { readImageInfo } from '../parsers/imageFile.js';

const IMAGE_FILE = /\.(?:png|jpe?g)$/i;

/**
 * @typedef {object} ImageFileInfo
 * @property {string} name  Nom du fichier dans le dossier.
 * @property {number} size  Octets.
 * @property {number} width  0 si l'image est illisible.
 * @property {number} height
 * @property {string} hash  SHA-256 du contenu, en hexadécimal ; '' : fichier impossible à lire
 *   (verrouillé, interdit, disparu), jamais compté comme doublon.
 */

/**
 * @typedef {object} ImageFiles
 * @property {(dir: string) => Promise<ImageFileInfo[]>} list  Images du dossier (pas des
 *   sous-dossiers), triées par nom ; dossier absent : liste vide.
 * @property {(bytes: Uint8Array) => string} hashOf
 */

/**
 * @param {{ readFile?: (file: string) => Promise<Uint8Array> }} [options]  Lecture des
 *   fichiers (remplaçable dans les tests).
 * @returns {ImageFiles}
 */
export function createImageFiles({ readFile: readBytes = readFile } = {}) {
  /** @type {Map<string, { size: number, mtimeMs: number, info: ImageFileInfo }>} */
  const cache = new Map();

  /** @param {Uint8Array} bytes */
  const hashOf = (bytes) => createHash('sha256').update(bytes).digest('hex');

  /**
   * @param {string} dir
   * @param {string} name
   * @returns {Promise<ImageFileInfo | null>}  null : fichier disparu entre-temps.
   */
  async function read(dir, name) {
    const file = path.join(dir, name);
    let stats;
    try {
      stats = await stat(file);
    } catch {
      return null;
    }
    const cached = cache.get(file);
    if (cached && cached.size === stats.size && cached.mtimeMs === stats.mtimeMs) {
      return cached.info;
    }
    let bytes;
    try {
      bytes = await readBytes(file);
    } catch {
      // Un fichier verrouillé ne doit bloquer ni la fenêtre ni un import : listé sans
      // empreinte, pas mis en cache (relu la fois suivante).
      return { name, size: stats.size, width: 0, height: 0, hash: '' };
    }
    const image = readImageInfo(bytes);
    /** @type {ImageFileInfo} */
    const info = {
      name,
      size: stats.size,
      width: image?.width ?? 0,
      height: image?.height ?? 0,
      hash: hashOf(bytes),
    };
    cache.set(file, { size: stats.size, mtimeMs: stats.mtimeMs, info });
    return info;
  }

  return {
    hashOf,
    async list(dir) {
      let entries;
      try {
        entries = await readdir(dir, { withFileTypes: true });
      } catch {
        return [];
      }
      const names = entries
        .filter((entry) => entry.isFile() && IMAGE_FILE.test(entry.name))
        .map((entry) => entry.name)
        .sort((a, b) => a.localeCompare(b, 'en'));
      /** @type {ImageFileInfo[]} */
      const list = [];
      for (const name of names) {
        const info = await read(dir, name);
        if (info) list.push(info);
      }
      return list;
    },
  };
}
