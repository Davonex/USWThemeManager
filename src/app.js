// @ts-check
/**
 * Construction de l'application Express (sans démarrer le serveur,
 * pour pouvoir la tester).
 * @module app
 */
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { allowedHostnames, apiGuard, createHostGuard } from './middlewares/requestGuard.js';
import { securityHeaders } from './middlewares/securityHeaders.js';
import { createApiRouter } from './routes/api.js';
import { createColorSets } from './services/colorSets.js';
import { createGameDeploy } from './services/gameDeploy.js';
import { createGameFonts } from './services/gameFonts.js';
import { createImageActions } from './services/imageActions.js';
import { createImageFiles } from './services/imageFiles.js';
import { createLanguageLibrary } from './services/languageLibrary.js';
import { createThemeImages } from './services/themeImages.js';
import { createThemeLibrary } from './services/themeLibrary.js';
import { createThemeWriter } from './services/themeWriter.js';

const publicDir = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'public');
/** Bootstrap est servi depuis node_modules (pas de CDN : CSP stricte, fonctionne hors ligne). */
const bootstrapDir = path.join(
  path.dirname(createRequire(import.meta.url).resolve('bootstrap/package.json')),
  'dist',
);

/**
 * @typedef {object} AppDependencies Services injectés (remplaçables dans les tests).
 * @property {import('./services/themeLibrary.js').ThemeLibrary} [library]  Par défaut :
 *   THEMES_DIR puis USDX_DIR\themes.
 * @property {import('./services/languageLibrary.js').LanguageLibrary} [languages]  Par défaut :
 *   USDX_DIR\languages.
 */

/**
 * @param {Readonly<import('./config/index.js').AppConfig>} config
 * @param {AppDependencies} [deps]
 * @returns {import('express').Express}
 */
export function createApp(config, deps = {}) {
  const library =
    deps.library ??
    createThemeLibrary({ themeDirs: config.themeDirs, writableDir: config.themesDir });
  const languages = deps.languages ?? createLanguageLibrary({ languagesDir: config.languagesDir });
  const fonts = createGameFonts({
    fontsDir: config.fontsDir,
    writable: config.fontsWritable,
    backupDir: config.backupDir,
  });
  const imageFiles = createImageFiles();
  const writer = createThemeWriter({
    library,
    themesDir: config.themesDir,
    backupDir: config.backupDir,
    imageFiles,
  });
  const colorSets = createColorSets({ dir: config.colorSetsDir, backupDir: config.backupDir });
  const deployer = createGameDeploy({
    library,
    gameThemesDir: config.gameThemesDir,
    backupDir: config.backupDir,
  });
  const themeImages = createThemeImages({ library, imageFiles });
  const imageActions = createImageActions({
    library,
    themeImages,
    imageFiles,
    backupDir: config.backupDir,
  });
  const app = express();
  app.disable('x-powered-by');

  // 1. Sécurité, pour toutes les requêtes
  app.use(securityHeaders);
  app.use(createHostGuard(allowedHostnames(config)));
  // Import de polices : fichiers en base64 (2 × 20 Mo au plus) ; ailleurs 100 ko suffisent.
  app.use('/api/fonts', express.json({ limit: '60mb' }));
  // Import d'une image de fond ou de bouton : base64 (20 Mo au plus une fois décodé, ~27 Mo).
  app.use(
    ['/api/themes/:theme/skins/:skin/backgrounds', '/api/themes/:theme/skins/:skin/button-images'],
    express.json({ limit: '30mb' }),
  );
  app.use(express.json({ limit: '100kb' }));

  // 2. API
  app.use(
    '/api',
    apiGuard,
    createApiRouter({
      library,
      languages,
      fonts,
      writer,
      colorSets,
      deployer,
      themeImages,
      imageActions,
    }),
  );
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: { code: 'ROUTE_NOT_FOUND', message: 'Unknown API route' } });
  });

  // 3. Interface
  app.use('/vendor/bootstrap', express.static(bootstrapDir, { maxAge: '7d' }));
  app.use(express.static(publicDir));

  app.use(errorHandler);

  return app;
}

/**
 * Gestionnaire d'erreurs central : journalise, puis répond sans détail technique.
 * Express 5 y transmet aussi les promesses rejetées des contrôleurs.
 *
 * @param {unknown} err
 * @param {import('express').Request} _req
 * @param {import('express').Response} res
 * @param {import('express').NextFunction} _next
 */
function errorHandler(err, _req, res, _next) {
  const status = /** @type {{ status?: number }} */ (err)?.status;
  if (status === 400 || status === 413) {
    // Corps JSON invalide ou trop gros (express.json)
    res
      .status(status)
      .json({ error: { code: 'INVALID_REQUEST', message: 'Invalid request body' } });
    return;
  }
  console.error(err);
  res.status(500).json({ error: { code: 'INTERNAL_ERROR', message: 'Internal server error' } });
}
