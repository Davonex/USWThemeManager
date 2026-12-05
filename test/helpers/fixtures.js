// @ts-check
/**
 * Lecture des fichiers d'exemple de test/fixtures/.
 */
import { readFile } from 'node:fs/promises';
import { decodeIniBuffer, parseIni } from '../../src/parsers/iniFile.js';

/**
 * Fichier INI d'exemple, décodé et analysé.
 * @param {string} relativePath  Chemin depuis test/fixtures/ (ex. « themes/Modern.ini »).
 * @returns {Promise<import('../../src/parsers/iniFile.js').IniFile>}
 */
export async function loadIniFixture(relativePath) {
  const buffer = await readFile(new URL(`../fixtures/${relativePath}`, import.meta.url));
  return parseIni(decodeIniBuffer(buffer));
}
