// @ts-check
/**
 * Encodage des fichiers INI d'USDX : lecture en détectant l'encodage (UTF-8 avec ou sans
 * BOM, sinon Windows-1252), et réécriture dans ce même encodage.
 * @module parsers/textEncoding
 */

const UTF8_BOM = Object.freeze([0xef, 0xbb, 0xbf]);
const BYTE_COUNT = 256;

/** @typedef {'utf8' | 'utf8-bom' | 'windows-1252'} TextEncodingName */

/**
 * @param {Uint8Array} buffer
 * @returns {{ text: string, encoding: TextEncodingName }}
 */
export function decodeText(buffer) {
  const hasBom = UTF8_BOM.every((byte, index) => buffer[index] === byte);
  if (hasBom) {
    return {
      text: new TextDecoder('utf-8').decode(buffer.subarray(UTF8_BOM.length)),
      encoding: 'utf8-bom',
    };
  }
  try {
    return { text: new TextDecoder('utf-8', { fatal: true }).decode(buffer), encoding: 'utf8' };
  } catch {
    return { text: new TextDecoder('windows-1252').decode(buffer), encoding: 'windows-1252' };
  }
}

/** Caractère → octet Windows-1252, construit une fois à partir du décodeur. */
const WINDOWS_1252 = (() => {
  const decoder = new TextDecoder('windows-1252');
  /** @type {Map<string, number>} */
  const map = new Map();
  for (let byte = 0; byte < BYTE_COUNT; byte++) {
    map.set(decoder.decode(new Uint8Array([byte])), byte);
  }
  return map;
})();

/**
 * Erreur : un caractère ne peut pas être écrit dans l'encodage d'origine du fichier.
 */
export class EncodingError extends Error {
  /** @param {string} character */
  constructor(character) {
    super(`Character cannot be encoded in Windows-1252: ${character}`);
    this.name = 'EncodingError';
    this.code = 'TEXT_NOT_ENCODABLE';
  }
}

/**
 * @param {string} text
 * @param {TextEncodingName} encoding
 * @returns {Uint8Array}
 */
export function encodeText(text, encoding) {
  if (encoding === 'windows-1252') {
    const bytes = new Uint8Array(text.length);
    for (let index = 0; index < text.length; index++) {
      const byte = WINDOWS_1252.get(text[index]);
      if (byte === undefined) throw new EncodingError(text[index]);
      bytes[index] = byte;
    }
    return bytes;
  }
  const utf8 = new TextEncoder().encode(text);
  if (encoding === 'utf8') return utf8;
  const withBom = new Uint8Array(UTF8_BOM.length + utf8.length);
  withBom.set(UTF8_BOM);
  withBom.set(utf8, UTF8_BOM.length);
  return withBom;
}
