// @ts-check
/**
 * Routes de l'API. Règle : une route ne fait qu'associer une URL à un contrôleur.
 * @module routes/api
 */
import { Router } from 'express';
import { createColorSetsController } from '../controllers/colorSetsController.js';
import { createFontsController } from '../controllers/fontsController.js';
import { getHealth } from '../controllers/healthController.js';
import { createThemesController } from '../controllers/themesController.js';

/**
 * @param {object} deps
 * @param {import('../services/themeLibrary.js').ThemeLibrary} deps.library
 * @param {import('../services/languageLibrary.js').LanguageLibrary} deps.languages
 * @param {import('../services/gameFonts.js').GameFonts} deps.fonts
 * @param {import('../services/themeWriter.js').ThemeWriter} deps.writer
 * @param {import('../services/colorSets.js').ColorSets} deps.colorSets
 * @param {import('../services/gameDeploy.js').GameDeploy} deps.deployer
 * @param {import('../services/themeImages.js').ThemeImages} deps.themeImages
 * @param {import('../services/imageActions.js').ImageActions} deps.imageActions
 * @returns {import('express').Router}
 */
export function createApiRouter({
  library,
  languages,
  fonts,
  writer,
  colorSets,
  deployer,
  themeImages,
  imageActions,
}) {
  const router = Router();
  const themes = createThemesController(
    library,
    languages,
    fonts,
    writer,
    deployer,
    themeImages,
    imageActions,
  );
  const sets = createColorSetsController(colorSets);

  router.get('/health', getHealth);
  router.get('/languages', themes.languages);
  router.get('/themes', themes.list);
  router.get('/themes/:theme/colors', themes.colors);
  router.get('/themes/:theme/preview', themes.preview);
  router.post('/themes/:theme/preview', themes.preview);
  router.put('/themes/:theme', themes.save);
  router.post('/themes/:theme/copies', themes.saveAs);
  router.post('/themes/:theme/game-copy', themes.gameCopy);
  router.post('/themes/:theme/font-change', themes.fontChange);
  router.post('/themes/:theme/pinned-edit', themes.pinnedEdit);
  router.get('/themes/:theme/skins/:skin/backgrounds', themes.backgrounds);
  router.post('/themes/:theme/skins/:skin/backgrounds', themes.importBackground);
  router.post('/themes/:theme/skins/:skin/button-images', themes.importButtonImage);
  router.post('/themes/:theme/skins/:skin/icons', themes.icons);
  router.post('/themes/:theme/skins/:skin/images', themes.images);
  router.post('/themes/:theme/images/delete', themes.deleteImages);
  router.post('/themes/:theme/images/rename', themes.renameImage);
  router.post('/themes/:theme/images/keep', themes.keepImage);
  router.post('/themes/:theme/images/copy-in', themes.copyImagesIn);
  router.post('/themes/:theme/skins/:skin/icon-images', themes.importIcon);
  router.get('/themes/:theme/skins/:skin/textures/:texture', themes.texture);
  const fontRoutes = createFontsController(fonts);
  router.get('/color-sets', sets.list);
  router.put('/color-sets/:name', sets.save);
  router.delete('/color-sets/:name', sets.remove);
  router.get('/fonts', fontRoutes.list);
  router.get('/fonts/:index/:style', fontRoutes.file);
  router.post('/fonts', fontRoutes.importFont);
  return router;
}
