// @ts-check
/**
 * Format et taille d'une image (PNG ou JPEG) lus dans ses premiers octets, sans la décoder.
 * @module parsers/imageFile
 */

/** Taille maximale d'une image de fond importée : 20 Mo. */
export const MAX_BACKGROUND_BYTES = 20 * 1024 * 1024;

/**
 * Nom de fichier d'une image de bouton importée : `[button]nom.png` (préfixe à la manière
 * des fichiers d'USDX, ex. « [main]button.png »).
 * @param {string} name
 * @returns {string}
 */
export function buttonImageFileName(name) {
  return `[button]${name}.png`;
}

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

/**
 * @typedef {object} ImageInfo
 * @property {'png' | 'jpeg'} format
 * @property {number} width
 * @property {number} height
 */

/**
 * Reconnaît l'image d'après son contenu (pas son extension).
 * @param {Uint8Array} bytes
 * @returns {ImageInfo | null}  null si ni PNG ni JPEG, tronquée ou de taille nulle.
 */
export function readImageInfo(bytes) {
  const info = isPng(bytes) ? readPng(bytes) : isJpeg(bytes) ? readJpeg(bytes) : null;
  return info && info.width > 0 && info.height > 0 ? info : null;
}

/**
 * Avertissements (non bloquants) sur la taille d'un fond.
 * @param {{ width: number, height: number }} info
 * @returns {('NOT_4_3' | 'TOO_SMALL')[]}
 */
export function backgroundWarnings({ width, height }) {
  /** @type {('NOT_4_3' | 'TOO_SMALL')[]} */
  const warnings = [];
  if (width * 3 !== height * 4) warnings.push('NOT_4_3');
  if (width < 800 || height < 600) warnings.push('TOO_SMALL');
  return warnings;
}

/** @param {Uint8Array} bytes */
function isPng(bytes) {
  return PNG_SIGNATURE.every((value, i) => bytes[i] === value);
}

/** @param {Uint8Array} bytes */
function isJpeg(bytes) {
  return bytes[0] === 0xff && bytes[1] === 0xd8;
}

/**
 * PNG : le bloc IHDR suit la signature (8) et la longueur + le type (8) ; largeur puis hauteur.
 * @param {Uint8Array} bytes
 * @returns {ImageInfo | null}
 */
function readPng(bytes) {
  if (bytes.length < 24) return null;
  const type = String.fromCharCode(bytes[12], bytes[13], bytes[14], bytes[15]);
  if (type !== 'IHDR') return null;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  return { format: 'png', width: view.getUint32(16), height: view.getUint32(20) };
}

/**
 * JPEG : parcourt les segments jusqu'au premier SOFn (hauteur puis largeur sur 2 octets).
 * @param {Uint8Array} bytes
 * @returns {ImageInfo | null}
 */
function readJpeg(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let pos = 2;
  while (pos + 4 <= bytes.length) {
    if (bytes[pos] !== 0xff) return null;
    const marker = bytes[pos + 1];
    if (marker === 0xff) {
      pos += 1; // octet de remplissage
      continue;
    }
    const isSof = marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker);
    if (isSof) {
      if (pos + 9 > bytes.length) return null;
      return { format: 'jpeg', height: view.getUint16(pos + 5), width: view.getUint16(pos + 7) };
    }
    pos += 2 + view.getUint16(pos + 2);
  }
  return null;
}
