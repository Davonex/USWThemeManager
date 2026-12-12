// @ts-check
/**
 * Configuration de l'application, lue depuis les variables d'environnement
 * (fichier .env chargé par `node --env-file-if-exists=.env`).
 * @module config
 */

import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

/** Racine du projet. */
const PROJECT_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

/** Version de l'application (package.json). */
export const APP_VERSION = /** @type {string} */ (
  JSON.parse(readFileSync(path.join(PROJECT_ROOT, 'package.json'), 'utf8')).version
);

/** Port par défaut : 3001, pour tourner à côté d'UltraStarWebManager (3000). */
const DEFAULT_PORT = 3001;
/** Noms d'hôte qui désignent ce PC uniquement. */
const LOOPBACK_HOSTS = new Set(['127.0.0.1', 'localhost', '::1']);

/**
 * @typedef {object} AppConfig
 * @property {number} port
 * @property {string} host
 * @property {string | null} usdxDir  Racine USDX (themes, fonts, languages), USDX_DIR.
 * @property {readonly string[]} themeDirs  Dossiers de thèmes, par ordre de priorité :
 *   THEMES_DIR puis USDX_DIR\themes (sans doublon).
 * @property {string | null} themesDir  Dossier de travail (THEMES_DIR) : seul dossier où
 *   l'éditeur peut écrire. null = édition impossible (lecture seule).
 * @property {string} backupDir  Sauvegardes datées avant chaque enregistrement (BACKUP_DIR,
 *   défaut : dossier « backups » du projet).
 * @property {string} colorSetsDir  Bibliothèque des jeux de couleurs (COLOR_SETS_DIR, défaut :
 *   dossier « color-sets » du projet).
 * @property {string | null} fontsDir  Dossier du fonts.ini utilisé, comme le jeu : FONTS_DIR,
 *   sinon %APPDATA%\ultrastardx\fonts s'il contient un fonts.ini, sinon USDX_DIR\fonts.
 * @property {boolean} fontsWritable  Import de polices possible : dossier hors du jeu.
 * @property {string | null} gameThemesDir  Dossier des thèmes lu par le jeu installé, où
 *   « Tester dans le jeu » copie un thème : GAME_THEMES_DIR, sinon
 *   %APPDATA%\ultrastardx\themes. null : jamais dans USDX_DIR ni THEMES_DIR.
 * @property {string | null} languagesDir  USDX_DIR\languages
 * @property {readonly string[]} allowedHosts  Noms d'hôte supplémentaires autorisés (en-tête Host).
 */

/**
 * @param {string} host
 * @returns {boolean} true si le serveur n'écoute que sur ce PC.
 */
export function isLoopbackHost(host) {
  return LOOPBACK_HOSTS.has(host.replace(/^\[|\]$/g, '').toLowerCase());
}

/**
 * Chemin absolu d'une variable de dossier, ou null si elle est vide.
 * @param {string | undefined} value
 * @returns {string | null}
 */
function optionalDir(value) {
  const trimmed = value?.trim();
  return trimmed ? path.resolve(trimmed) : null;
}

/**
 * Dossier des polices, dans l'ordre de recherche du jeu installé (UPathUtils.FindPaths) :
 * %APPDATA%\ultrastardx\fonts, puis USDX_DIR\fonts. Le premier qui a un fonts.ini gagne.
 * FONTS_DIR (optionnel) l'impose.
 * @param {NodeJS.ProcessEnv} env
 * @param {string | null} usdxDir
 * @returns {string | null}
 */
function findFontsDir(env, usdxDir) {
  const explicit = optionalDir(env.FONTS_DIR);
  if (explicit) return explicit;
  const appData = optionalDir(env.APPDATA);
  const userFonts = appData ? path.join(appData, 'ultrastardx', 'fonts') : null;
  if (userFonts && existsSync(path.join(userFonts, 'fonts.ini'))) return userFonts;
  return usdxDir ? path.join(usdxDir, 'fonts') : null;
}

/**
 * Le dossier est-il dans (ou égal à) un autre ? Casse ignorée (Windows).
 * @param {string} dir
 * @param {string} parent
 */
const isInside = (dir, parent) => {
  const relative = path.relative(parent.toLowerCase(), dir.toLowerCase());
  return relative === '' || (!relative.startsWith('..') && !path.isAbsolute(relative));
};

/**
 * Dossier des thèmes du jeu installé (UPlatformWindows.GetModifiableAssetPaths : APPDATA
 * d'abord). Interdit dans le jeu (lecture seule) et dans le dossier de travail ou autour
 * (ce serait copier un thème sur lui-même) : erreur si GAME_THEMES_DIR l'impose, sinon null.
 * @param {NodeJS.ProcessEnv} env
 * @param {string | null} usdxDir
 * @param {string | null} themesDir
 * @returns {string | null}
 */
function findGameThemesDir(env, usdxDir, themesDir) {
  const explicit = optionalDir(env.GAME_THEMES_DIR);
  const appData = optionalDir(env.APPDATA);
  const dir = explicit ?? (appData ? path.join(appData, 'ultrastardx', 'themes') : null);
  if (!dir) return null;
  const conflict =
    (usdxDir && isInside(dir, usdxDir) && 'USDX_DIR') ||
    (themesDir && (isInside(dir, themesDir) || isInside(themesDir, dir)) && 'THEMES_DIR');
  if (!conflict) return dir;
  if (explicit) throw new Error(`GAME_THEMES_DIR must not be inside or around ${conflict}: ${dir}`);
  return null;
}

/**
 * Dossiers de thèmes dans l'ordre de recherche, sans doublon (Windows : casse ignorée).
 * @param {string | null} themesDir
 * @param {string | null} usdxDir
 * @returns {readonly string[]}
 */
function themeSearchDirs(themesDir, usdxDir) {
  const dirs = [themesDir, usdxDir ? path.join(usdxDir, 'themes') : null].filter(
    (dir) => dir !== null,
  );
  const seen = new Set();
  return Object.freeze(
    dirs.filter((dir) => {
      const key = dir.toLowerCase();
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    }),
  );
}

/**
 * @param {NodeJS.ProcessEnv} [env]
 * @returns {Readonly<AppConfig>}
 */
export function loadConfig(env = process.env) {
  const port = Number(env.PORT ?? DEFAULT_PORT);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error(`Invalid PORT: ${env.PORT}`);
  }
  const host = env.HOST || '127.0.0.1';
  if (!isLoopbackHost(host)) {
    throw new Error(`HOST=${host}: this version only listens on this PC (127.0.0.1, localhost)`);
  }

  const usdxDir = optionalDir(env.USDX_DIR);
  const themesDir = optionalDir(env.THEMES_DIR);
  const inUsdx = (/** @type {string} */ name) => (usdxDir ? path.join(usdxDir, name) : null);
  const fontsDir = findFontsDir(env, usdxDir);
  const colorSetsDir = path.resolve(PROJECT_ROOT, env.COLOR_SETS_DIR?.trim() || 'color-sets');
  // La bibliothèque écrit et supprime des fichiers : jamais dans le jeu ni dans les thèmes.
  for (const [name, dir] of [
    ['USDX_DIR', usdxDir],
    ['THEMES_DIR', themesDir],
  ]) {
    if (dir && isInside(colorSetsDir, dir)) {
      throw new Error(`COLOR_SETS_DIR must not be inside ${name}: ${colorSetsDir}`);
    }
  }

  return Object.freeze({
    port,
    host,
    usdxDir,
    themeDirs: themeSearchDirs(themesDir, usdxDir),
    themesDir,
    backupDir: path.resolve(PROJECT_ROOT, env.BACKUP_DIR?.trim() || 'backups'),
    colorSetsDir,
    fontsDir,
    // Le dossier du jeu reste en lecture seule : import seulement ailleurs (%APPDATA%…).
    fontsWritable: fontsDir !== null && !(usdxDir && isInside(fontsDir, usdxDir)),
    gameThemesDir: findGameThemesDir(env, usdxDir, themesDir),
    languagesDir: inUsdx('languages'),
    allowedHosts: Object.freeze(
      (env.ALLOWED_HOSTS ?? '')
        .split(',')
        .map((h) => h.trim().toLowerCase())
        .filter(Boolean),
    ),
  });
}
