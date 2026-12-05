// @ts-check
/**
 * Polices du jeu (fonts.ini du dossier des polices, voir config.fontsDir) :
 * - noms, dans l'ordre (index = valeur de `Font =` dans un thème) ;
 * - fichiers et métriques de chaque style, pour dessiner l'aperçu avec la vraie police ;
 * - import d'une police (.ttf / .otf) : copie du fichier et section ajoutée À LA FIN de
 *   fonts.ini (les numéros des polices existantes ne changent pas). Seulement hors du
 *   dossier du jeu (config.fontsWritable), avec sauvegarde et écriture atomique.
 * @module services/gameFonts
 */
import { randomBytes } from 'node:crypto';
import { copyFile, mkdir, readFile, rename, rm, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import {
  FONT_STYLE_KEYS,
  parseFontFamilies,
  parseFontNames,
  sectionNames,
} from '../parsers/fontsFile.js';
import { decodeIniBuffer, parseIni } from '../parsers/iniFile.js';
import { decodeText, encodeText } from '../parsers/textEncoding.js';
import { isFontFile, readFontMetrics } from '../parsers/ttfMetrics.js';
import { resolveInside } from '../utils/safePath.js';

const FONTS_FILE = 'fonts.ini';
const FONT_EXTENSIONS = new Set(['.ttf', '.otf']);
/** Nom de police : lettres, chiffres, espace, tiret, souligné (40 caractères). */
const FONT_NAME_PATTERN = /^[A-Za-z0-9](?:[A-Za-z0-9 _-]{0,38}[A-Za-z0-9_-])?$/;
/** Taille maximale d'un fichier de police importé. */
export const MAX_FONT_BYTES = 20 * 1024 * 1024;
/** Police de secours pour les caractères absents (fournie avec USDX). */
const FALLBACK = Object.freeze({
  regular: 'NotoSans/GoNotoKurrent-Regular.ttf',
  bold: 'NotoSans/GoNotoKurrent-Bold.ttf',
});

/** Erreur d'import portant un code d'API et un statut HTTP. */
export class FontImportError extends Error {
  /**
   * @param {string} code
   * @param {number} status
   * @param {string} message
   */
  constructor(code, status, message) {
    super(message);
    this.name = 'FontImportError';
    this.code = code;
    this.status = status;
  }
}

/**
 * @typedef {object} FontStyleInfo
 * @property {number} unitsPerEm
 * @property {number} ascender
 * @property {number} descender
 * @property {number} outline  Épaisseur du contour (rapport à la taille), 0 sans contour.
 */

/**
 * @typedef {object} FontInfo
 * @property {string} name
 * @property {(FontStyleInfo | null)[]} styles  Styles 0 à 3 ; null : fichier absent.
 */

/**
 * @typedef {object} GameFonts
 * @property {() => Promise<string[]>} names  Noms des polices (index = valeur de `Font`).
 * @property {() => Promise<FontInfo[]>} info  Métriques de chaque style, pour l'aperçu.
 * @property {(index: number, style: number) => Promise<string | null>} file  Chemin du
 *   fichier d'un style (celui du style normal si le style n'a pas de fichier).
 * @property {boolean} canImport
 * @property {(font: { name: string, regular: Uint8Array, bold: Uint8Array | null }) =>
 *   Promise<{ index: number }>} importFont
 */

/**
 * @param {object} options
 * @param {string | null} options.fontsDir
 * @param {boolean} [options.writable]
 * @param {string} [options.backupDir]
 * @param {() => Date} [options.now]
 * @returns {GameFonts}
 */
export function createGameFonts({ fontsDir, writable = false, backupDir, now = () => new Date() }) {
  /** Métriques déjà lues, par chemin et date du fichier. */
  /** @type {Map<string, { mtimeMs: number, metrics: import('../parsers/ttfMetrics.js').FontMetrics | null }>} */
  const metricsCache = new Map();

  async function readIni() {
    if (!fontsDir) return null;
    try {
      return parseIni(decodeIniBuffer(await readFile(path.join(fontsDir, FONTS_FILE))));
    } catch {
      return null;
    }
  }

  /**
   * Chemin d'un fichier de police (FindFontFile : relatif au dossier de fonts.ini, ou absolu),
   * seulement s'il s'agit d'un .ttf / .otf.
   * @param {string | null} file
   */
  function resolveFont(file) {
    if (!fontsDir || !file || !FONT_EXTENSIONS.has(path.extname(file).toLowerCase())) return null;
    return path.isAbsolute(file) ? path.normalize(file) : path.resolve(fontsDir, file);
  }

  /** @param {string} file */
  async function metricsOf(file) {
    try {
      const { mtimeMs } = await stat(file);
      const cached = metricsCache.get(file);
      if (cached && cached.mtimeMs === mtimeMs) return cached.metrics;
      const metrics = readFontMetrics(await readFile(file));
      metricsCache.set(file, { mtimeMs, metrics });
      return metrics;
    } catch {
      return null;
    }
  }

  /**
   * @param {number} index
   * @param {number} style
   */
  async function fileOf(index, style) {
    const ini = await readIni();
    const family = ini ? parseFontFamilies(ini)[index] : undefined;
    if (!family || style < 0 || style >= FONT_STYLE_KEYS.length) return null;
    return resolveFont(family.files[style]) ?? resolveFont(family.files[0]);
  }

  /** @param {string} file */
  async function backup(file) {
    if (!backupDir) return;
    const stamp = now()
      .toISOString()
      .replace('T', '_')
      .replace(/:/g, '-')
      .replace(/\.\d+Z$/, '');
    const folder = path.join(backupDir, stamp, 'fonts');
    await mkdir(folder, { recursive: true });
    await copyFile(file, path.join(folder, path.basename(file)));
  }

  return {
    canImport: writable && fontsDir !== null,

    async names() {
      const ini = await readIni();
      return ini ? parseFontNames(ini) : [];
    },

    async info() {
      const ini = await readIni();
      if (!ini) return [];
      return Promise.all(
        parseFontFamilies(ini).map(async (family, index) => ({
          name: family.name,
          styles: await Promise.all(
            FONT_STYLE_KEYS.map(async (_, style) => {
              const file = await fileOf(index, style);
              const metrics = file ? await metricsOf(file) : null;
              return metrics ? { ...metrics, outline: family.outlines[style] } : null;
            }),
          ),
        })),
      );
    },

    file: fileOf,

    async importFont({ name, regular, bold }) {
      if (!writable || !fontsDir) {
        throw new FontImportError('FONTS_READ_ONLY', 403, 'Fonts folder is read-only');
      }
      if (!FONT_NAME_PATTERN.test(name)) {
        throw new FontImportError('INVALID_FONT_NAME', 400, 'Invalid font name');
      }
      for (const bytes of [regular, bold]) {
        if (bytes && (bytes.length > MAX_FONT_BYTES || !readFontMetrics(bytes))) {
          throw new FontImportError('INVALID_FONT_FILE', 400, 'Not a TrueType/OpenType font');
        }
      }
      if (!isFontFile(regular)) {
        throw new FontImportError('INVALID_FONT_FILE', 400, 'Not a TrueType/OpenType font');
      }
      const iniFile = path.join(fontsDir, FONTS_FILE);
      const { text, encoding } = decodeText(await readFile(iniFile));
      const ini = parseIni(text);
      const id = name.replace(/[^A-Za-z0-9]/g, '');
      const section = `Font_${id}`;
      const names = parseFontNames(ini).map((existing) => existing.toLowerCase());
      if (
        !id ||
        sectionNames(ini).has(section.toLowerCase()) ||
        names.includes(name.toLowerCase())
      ) {
        throw new FontImportError('FONT_ALREADY_EXISTS', 409, 'Font already exists');
      }
      const folder = resolveInside(fontsDir, id);
      if (!folder) throw new FontImportError('INVALID_FONT_NAME', 400, 'Invalid font name');
      try {
        await stat(folder);
        throw new FontImportError('FONT_ALREADY_EXISTS', 409, 'Font folder already exists');
      } catch (error) {
        if (error instanceof FontImportError) throw error;
      }

      const regularFile = `${id}/${id}-Regular.ttf`;
      const boldFile = bold ? `${id}/${id}-Bold.ttf` : regularFile;
      const eol = text.includes('\r\n') ? '\r\n' : '\n';
      const lines = [
        `[${section}]`,
        `Name=${name}`,
        `RegularFile=${regularFile}`,
        `RegularFallbackFile1=${FALLBACK.regular}`,
        `BoldFile=${boldFile}`,
        `BoldFallbackFile1=${FALLBACK.bold}`,
        `OutlineFile=${boldFile}`,
        'OutlineOutline=0.06',
        `OutlineFallbackFile1=${FALLBACK.bold}`,
        `BoldHighResFile=${boldFile}`,
        'BoldHighResMaxResolution=256',
        'BoldHighResPreCache=0',
        'BoldHighResOutline=0.02',
      ];
      const separator = text === '' || text.endsWith(eol) ? eol : `${eol}${eol}`;
      const updated = `${text}${separator}${lines.join(eol)}${eol}`;

      await mkdir(folder);
      await writeFile(path.join(fontsDir, regularFile), regular, { flag: 'wx' });
      if (bold) await writeFile(path.join(fontsDir, boldFile), bold, { flag: 'wx' });
      await backup(iniFile);
      const temporary = `${iniFile}.${randomBytes(6).toString('hex')}.tmp`;
      try {
        await writeFile(temporary, encodeText(updated, encoding), { flag: 'wx' });
        await rename(temporary, iniFile);
      } catch (error) {
        await rm(temporary, { force: true });
        throw error;
      }
      return { index: parseFontNames(parseIni(updated)).length - 1 };
    },
  };
}
