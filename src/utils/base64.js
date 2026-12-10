// @ts-check
/**
 * Décodage de fichiers envoyés en base64 dans un corps JSON.
 * @module utils/base64
 */

/**
 * Fichier envoyé en base64 → octets, ou null s'il est absent / invalide / trop gros.
 * @param {unknown} value
 * @param {number} maxBytes  Taille maximale du fichier décodé
 * @returns {Uint8Array | null}
 */
export function decodeBase64(value, maxBytes) {
  if (typeof value !== 'string' || value.length === 0) return null;
  if (value.length > Math.ceil((maxBytes * 4) / 3) + 4) return null;
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(value)) return null;
  return new Uint8Array(Buffer.from(value, 'base64'));
}
