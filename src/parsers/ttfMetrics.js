// @ts-check
/**
 * Lecture minimale d'un fichier de police TrueType / OpenType : vérifie l'en-tête et donne
 * les métriques utilisées par USDX pour la taille du texte (head.unitsPerEm,
 * hhea.ascender / descender). La taille USDX d'un texte vaut ascendante + descendante.
 * @module parsers/ttfMetrics
 */

/** Signatures acceptées : TrueType (0x00010000, « true ») et OpenType CFF (« OTTO »). */
const SIGNATURES = new Set([0x00010000, 0x74727565, 0x4f54544f]);
const TABLE_RECORD_SIZE = 16;
const MAX_TABLES = 512;

/**
 * @typedef {object} FontMetrics
 * @property {number} unitsPerEm
 * @property {number} ascender   Positif.
 * @property {number} descender  Positif (valeur absolue de hhea.descender).
 */

/**
 * @param {Uint8Array} bytes
 * @returns {boolean} true si le fichier ressemble à une police TrueType / OpenType.
 */
export function isFontFile(bytes) {
  if (bytes.length < 12) return false;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  return SIGNATURES.has(view.getUint32(0));
}

/**
 * @param {Uint8Array} bytes
 * @returns {FontMetrics | null} null si le fichier n'est pas lisible.
 */
export function readFontMetrics(bytes) {
  if (!isFontFile(bytes)) return null;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const count = view.getUint16(4);
  if (count === 0 || count > MAX_TABLES || 12 + count * TABLE_RECORD_SIZE > bytes.length) {
    return null;
  }
  /** @type {Map<string, number>} */
  const offsets = new Map();
  for (let index = 0; index < count; index++) {
    const record = 12 + index * TABLE_RECORD_SIZE;
    const tag = String.fromCharCode(
      view.getUint8(record),
      view.getUint8(record + 1),
      view.getUint8(record + 2),
      view.getUint8(record + 3),
    );
    offsets.set(tag, view.getUint32(record + 8));
  }
  const head = offsets.get('head');
  const hhea = offsets.get('hhea');
  if (head === undefined || hhea === undefined) return null;
  if (head + 20 > bytes.length || hhea + 8 > bytes.length) return null;
  const unitsPerEm = view.getUint16(head + 18);
  const ascender = view.getInt16(hhea + 4);
  const descender = Math.abs(view.getInt16(hhea + 6));
  if (unitsPerEm <= 0 || ascender + descender <= 0) return null;
  return { unitsPerEm, ascender, descender };
}
