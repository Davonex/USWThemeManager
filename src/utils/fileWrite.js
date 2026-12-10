// @ts-check
/**
 * Écriture sûre des fichiers produits par l'outil (thèmes, jeux de couleurs) : noms de
 * fichiers acceptés, écriture atomique, horodatage des sauvegardes.
 * @module utils/fileWrite
 */
import { randomBytes } from 'node:crypto';
import { rename, rm, writeFile } from 'node:fs/promises';

/**
 * Nom choisi par l'utilisateur : lettres, chiffres, espace, tiret, souligné (nom de fichier
 * sûr sous Windows : pas d'espace final, pas de nom réservé comme CON ou COM1).
 */
const SAFE_NAME_PATTERN = /^[A-Za-z0-9](?:[A-Za-z0-9 _-]{0,38}[A-Za-z0-9_-])?$/;
const WINDOWS_RESERVED = /^(?:CON|PRN|AUX|NUL|COM\d|LPT\d)$/i;

/** @param {string} name */
export function isSafeFileName(name) {
  return SAFE_NAME_PATTERN.test(name) && !WINDOWS_RESERVED.test(name);
}

/**
 * Horodatage des dossiers de sauvegarde (ex. « 2026-12-03_09-41-07 »).
 * @param {Date} date
 */
export const backupStamp = (date) =>
  date
    .toISOString()
    .replace('T', '_')
    .replace(/:/g, '-')
    .replace(/\.\d+Z$/, '');

/**
 * Écrit un fichier de façon atomique : fichier temporaire dans le même dossier, puis renommage.
 * @param {string} file
 * @param {Uint8Array | string} bytes
 */
export async function writeAtomic(file, bytes) {
  const temporary = `${file}.${randomBytes(6).toString('hex')}.tmp`;
  try {
    await writeFile(temporary, bytes, { flag: 'wx' });
    await rename(temporary, file);
  } catch (error) {
    await rm(temporary, { force: true });
    throw error;
  }
}
