// @ts-check
/**
 * Routes de l'API. Règle : une route ne fait qu'associer une URL à un contrôleur.
 * @module routes/api
 */
import { Router } from 'express';
import { createFontsController } from '../controllers/fontsController.js';
import { getHealth } from '../controllers/healthController.js';
import { createThemesController } from '../controllers/themesController.js';

/**
 * @param {object} deps
 * @param {import('../services/themeLibrary.js').ThemeLibrary} deps.library
 * @param {import('../services/languageLibrary.js').LanguageLibrary} deps.languages
 * @param {import('../services/gameFonts.js').GameFonts} deps.fonts
 * @param {import('../services/themeWriter.js').ThemeWriter} deps.writer
 * @returns {import('express').Router}
 */
export function createApiRouter({ library, languages, fonts, writer }) {
  const router = Router();
  const themes = createThemesController(library, languages, fonts, writer);

  router.get('/health', getHealth);
  router.get('/languages', themes.languages);
  router.get('/themes', themes.list);
  router.get('/themes/:theme/preview', themes.preview);
  router.post('/themes/:theme/preview', themes.preview);
  router.put('/themes/:theme', themes.save);
  router.post('/themes/:theme/copies', themes.saveAs);
  router.post('/themes/:theme/font-change', themes.fontChange);
  router.post('/themes/:theme/pinned-edit', themes.pinnedEdit);
  router.get('/themes/:theme/skins/:skin/backgrounds', themes.backgrounds);
  router.get('/themes/:theme/skins/:skin/textures/:texture', themes.texture);
  const fontRoutes = createFontsController(fonts);
  router.get('/fonts', fontRoutes.list);
  router.get('/fonts/:index/:style', fontRoutes.file);
  router.post('/fonts', fontRoutes.importFont);
  return router;
}
