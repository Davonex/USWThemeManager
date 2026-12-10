// @ts-check
/**
 * Jeux de couleurs : signature de couleurs d'un thème et fichiers de la bibliothèque.
 *
 * - **Signature** d'un thème = ce qu'il change par rapport à son thème de base : les couleurs
 *   de sa section [Colors] dont le nom n'existe pas dans celle de la base, plus celles qui y
 *   existent avec une autre valeur. Sans thème de base : toutes ses couleurs.
 * - **Fichier de jeu** = un `.ini` avec une section [Colors] au format USDX (`Nom = R V B`).
 *
 * Les couleurs calculées par le jeu (ColorDark…, P1Dark…) n'entrent jamais dans un jeu.
 * @module parsers/colorSet
 */
import { COMPUTED_COLOR_NAMES } from './colorTable.js';
import { hasSection, parseIni, sectionEntries } from './iniFile.js';
import { COLOR_NAME_PATTERN } from './themeEdits.js';
import { themeWarning } from './themeWarning.js';

/** @typedef {Record<string, [number, number, number]>} ColorSet */

const RGB_PATTERN = /^(\d+)\s+(\d+)\s+(\d+)$/;
const MAX_COMPONENT = 255;
const COMPUTED = new Set(COMPUTED_COLOR_NAMES.map((name) => name.toLowerCase()));

/**
 * Nom utilisable dans un jeu : motif des noms USDX, et pas une couleur calculée par le jeu.
 * @param {string} name
 */
export function isColorName(name) {
  return COLOR_NAME_PATTERN.test(name) && !COMPUTED.has(name.toLowerCase());
}

/**
 * @param {string} value  « R V B »
 * @returns {[number, number, number] | null}
 */
function parseRgb(value) {
  const match = RGB_PATTERN.exec(value.trim());
  if (!match) return null;
  const [r, g, b] = match.slice(1).map(Number);
  return [r, g, b].every((c) => c <= MAX_COMPONENT) ? [r, g, b] : null;
}

/**
 * Couleurs valides de la section [Colors] d'un fichier, avec un avertissement par ligne
 * ignorée.
 * @param {import('./iniFile.js').IniFile} ini
 * @returns {{ colors: ColorSet, warnings: import('./themeWarning.js').ThemeWarning[] }}
 */
function readColors(ini) {
  /** @type {ColorSet} */
  const colors = {};
  const warnings = [];
  for (const { key, value } of sectionEntries(ini, 'Colors')) {
    if (!COLOR_NAME_PATTERN.test(key)) {
      warnings.push(themeWarning('INVALID_COLOR_NAME', 'Invalid color name', { color: key }));
      continue;
    }
    if (COMPUTED.has(key.toLowerCase())) {
      warnings.push(themeWarning('COMPUTED_COLOR', 'Color computed by the game', { color: key }));
      continue;
    }
    const rgb = parseRgb(value);
    if (!rgb) {
      warnings.push(themeWarning('INVALID_COLOR', 'Invalid color value', { color: key, value }));
      continue;
    }
    colors[key] = rgb;
  }
  return { colors, warnings };
}

/**
 * Signature de couleurs d'un thème (voir l'en-tête du module).
 * @param {import('./iniFile.js').IniFile} themeIni
 * @param {import('./iniFile.js').IniFile | null} baseIni
 * @returns {{ colors: ColorSet, warnings: import('./themeWarning.js').ThemeWarning[] }}
 */
export function colorSignature(themeIni, baseIni) {
  if (!hasSection(themeIni, 'Colors')) return { colors: {}, warnings: [] };
  const own = readColors(themeIni);
  if (!baseIni) return own;
  const base = new Map(
    Object.entries(readColors(baseIni).colors).map(([name, rgb]) => [name.toLowerCase(), rgb]),
  );
  /** @type {ColorSet} */
  const colors = {};
  for (const [name, rgb] of Object.entries(own.colors)) {
    const inherited = base.get(name.toLowerCase());
    if (!inherited || inherited.some((c, i) => c !== rgb[i])) colors[name] = rgb;
  }
  return { colors, warnings: own.warnings };
}

/**
 * Lit un fichier de jeu de couleurs (texte déjà décodé ; BOM et fins de ligne CRLF acceptés).
 * @param {string} text
 * @returns {{ colors: ColorSet, warnings: import('./themeWarning.js').ThemeWarning[] }}
 */
export function parseColorSet(text) {
  const ini = parseIni(text.replace(/^﻿/, ''));
  if (!hasSection(ini, 'Colors')) {
    return {
      colors: {},
      warnings: [themeWarning('MISSING_COLORS_SECTION', 'No [Colors] section')],
    };
  }
  return readColors(ini);
}

/**
 * Texte d'un fichier de jeu : section [Colors], une couleur par ligne, fins de ligne Windows.
 * @param {ColorSet} colors
 */
export function formatColorSet(colors) {
  const lines = Object.entries(colors).map(([name, rgb]) => `${name} = ${rgb.join(' ')}`);
  return `${['[Colors]', ...lines].join('\r\n')}\r\n`;
}
