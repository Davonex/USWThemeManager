// @ts-check
/**
 * Thèmes : liste, aperçu (palette + fonds) et images des skins.
 * @module controllers/themesController
 */
import path from 'node:path';
import { colorSignature } from '../parsers/colorSet.js';
import { listIcons } from '../parsers/iconTextures.js';
import { parseIni } from '../parsers/iniFile.js';
import { pinnedEdit } from '../parsers/pinnedEdits.js';
import { isScreenId } from '../parsers/screenBackground.js';
import { parseSkin, SKIN_COLOR_NAMES, skinColorIndex, textureFile } from '../parsers/skinFile.js';
import {
  applyEdits,
  isValidEdits,
  isValidImageFile,
  isValidSkinEdits,
} from '../parsers/themeEdits.js';
import { listTextFonts, planFontChange } from '../parsers/themeTextFonts.js';
import { DEFAULT_GAME_LANGUAGE } from '../services/languageLibrary.js';
import { buildPreview } from '../services/previewService.js';

/** Aide F1 montrée par le popup Aide : celle du menu principal (UScreenMain). */
const HELP_MAIN_MENU = 'ID_001';

import { ThemeWriteError } from '../services/themeWriter.js';
import { decodeBase64 } from '../utils/base64.js';

/** Taille maximale du corps d'un import de fond (identique à la limite du parseur JSON dans app.js). */
const MAX_BACKGROUND_BODY_BYTES = 30 * 1024 * 1024;

/**
 * @param {import('express').Response} res
 * @param {number} status
 * @param {string} code
 * @param {string} message
 * @param {Record<string, string | number>} [params]  Valeurs du message (traduction).
 */
function sendError(res, status, code, message, params) {
  res.status(status).json({ error: { code, message, ...(params ? { params } : {}) } });
}

/**
 * Thème résumé pour l'interface (sans chemin du disque).
 * @param {import('../services/themeLibrary.js').ThemeEntry} theme
 */
function themeSummary(theme) {
  return {
    name: theme.header.name,
    baseTheme: theme.header.baseTheme,
    creator: theme.header.creator,
    defaultSkin: theme.header.defaultSkin,
    isUsable: theme.header.isVersionSupported && theme.skins.length > 0,
    skins: theme.skins.map((entry) => ({
      name: entry.name,
      defaultColor: SKIN_COLOR_NAMES[entry.skin.defaultColor],
    })),
    warnings: theme.warnings,
  };
}

/** Plus grand numéro de police accepté (même limite que la clé « Font » des modifications). */
const MAX_FONT = 99;
/** Clés modifiables sans toucher aux sections qui en héritent (pinned-edit). */
const PINNED_KEYS = new Set([
  'X',
  'Y',
  'Tex',
  'Text',
  'Type',
  'Color',
  'DColor',
  'W',
  'H',
  'SelectW',
  'SelectH',
  'Fade',
  'Reflection',
  'ReflectionSpacing',
  'DeSelectReflectionSpacing',
  'Alpha',
  // Liste de choix : fond de la zone des choix.
  'TexSBG',
  'TypeSBG',
  'SBGColor',
  'SBGDColor',
  'SBGW',
  'TextSize',
  'STColor',
  // Menu principal : groupe de boutons (« Outils »).
  'Parent',
  // Bouton caché (Visible = 0) ; ceux qui en héritaient restent visibles.
  'Visible',
]);

/** Textes affichés tels quels quand aucun fichier de langue n'est disponible. */
const identity = (/** @type {string} */ id) => id;

/**
 * @param {import('../services/themeLibrary.js').ThemeLibrary} library
 * @param {import('../services/languageLibrary.js').LanguageLibrary} languages
 * @param {import('../services/gameFonts.js').GameFonts} fonts
 * @param {import('../services/themeWriter.js').ThemeWriter} writer
 * @param {import('../services/gameDeploy.js').GameDeploy} deployer
 * @param {import('../services/themeImages.js').ThemeImages} themeImages
 * @param {import('../services/imageActions.js').ImageActions} imageActions
 */
export function createThemesController(
  library,
  languages,
  fonts,
  writer,
  deployer,
  themeImages,
  imageActions,
) {
  /**
   * Exécute un enregistrement ; les refus prévus deviennent des réponses d'erreur.
   * @param {import('express').Response} res
   * @param {() => Promise<object>} action
   */
  async function runWrite(res, action) {
    try {
      res.json({ data: await action() });
    } catch (error) {
      if (!(error instanceof ThemeWriteError)) throw error;
      sendError(res, error.status, error.code, error.message, error.params);
    }
  }

  /**
   * Thème demandé dans l'URL, ou null après avoir répondu 404.
   * @param {import('express').Request} req
   * @param {import('express').Response} res
   */
  async function findTheme(req, res) {
    await library.ensureLoaded();
    const theme = library.findTheme(String(req.params.theme));
    if (!theme) sendError(res, 404, 'THEME_NOT_FOUND', 'Theme not found');
    return theme;
  }

  /**
   * Thème et skin demandés dans l'URL, ou null après avoir répondu 404.
   * @param {import('express').Request} req
   * @param {import('express').Response} res
   * @param {string | undefined} skinName
   */
  async function findThemeAndSkin(req, res, skinName) {
    await library.ensureLoaded();
    const theme = library.findTheme(String(req.params.theme));
    if (!theme) {
      sendError(res, 404, 'THEME_NOT_FOUND', 'Theme not found');
      return null;
    }
    const skin = library.findSkin(theme, skinName ?? theme.header.defaultSkin) ?? theme.skins[0];
    if (!skin || (skinName !== undefined && skin.name.toLowerCase() !== skinName.toLowerCase())) {
      sendError(res, 404, 'SKIN_NOT_FOUND', 'Skin not found');
      return null;
    }
    return { theme, skin };
  }

  /**
   * Skin indiqué dans le corps de la requête (enregistrement), sinon skin par défaut.
   * @param {import('express').Request} req
   */
  const skinParamOf = (req) => (typeof req.body?.skin === 'string' ? req.body.skin : undefined);

  /**
   * Fichier du thème (avec les modifications en attente) et de son BaseTheme, ou null après
   * avoir répondu 404.
   * @param {import('express').Request} req
   * @param {import('express').Response} res
   * @param {import('../parsers/themeEdits.js').ThemeEdits} edits
   */
  async function editedFiles(req, res, edits) {
    await library.ensureLoaded();
    const theme = library.findTheme(String(req.params.theme));
    if (!theme) {
      sendError(res, 404, 'THEME_NOT_FOUND', 'Theme not found');
      return null;
    }
    const base = theme.header.baseTheme ? library.findTheme(theme.header.baseTheme) : null;
    const baseIni = base?.ini ?? null;
    const themeIni =
      Object.keys(edits).length === 0
        ? theme.ini
        : parseIni(applyEdits(theme.text, edits, baseIni));
    return { themeIni, baseIni };
  }

  /**
   * Dossier du BaseTheme (celui de ses skins), '' sans BaseTheme ou s'il est introuvable.
   * @param {import('../services/themeLibrary.js').ThemeEntry} theme
   */
  function baseFolderOf(theme) {
    const base = theme.header.baseTheme ? library.findTheme(theme.header.baseTheme) : null;
    return base?.skins[0] ? path.basename(base.skins[0].dir) : '';
  }

  return {
    /**
     * GET /api/themes — relit les dossiers (un thème modifié est pris en compte).
     * @param {import('express').Request} _req
     * @param {import('express').Response} res
     */
    async list(_req, res) {
      await library.load();
      res.json({ data: library.list().map(themeSummary) });
    },

    /**
     * GET /api/languages — langues du jeu disponibles.
     * @param {import('express').Request} _req
     * @param {import('express').Response} res
     */
    async languages(_req, res) {
      res.json({ data: await languages.list() });
    },

    /**
     * GET /api/themes/:theme/preview?skin=&color=&lang=
     * POST /api/themes/:theme/preview { skin, color, lang, edits } — aperçu avec modifications
     * @param {import('express').Request} req
     * @param {import('express').Response} res
     */
    /**
     * GET /api/themes/:theme/colors : signature de couleurs du thème (jeu de couleurs).
     * @param {import('express').Request} req
     * @param {import('express').Response} res
     */
    async colors(req, res) {
      const files = await editedFiles(req, res, {});
      if (!files) return;
      const { colors, warnings } = colorSignature(files.themeIni, files.baseIni);
      res.json({ data: { colors, warnings } });
    },

    async preview(req, res) {
      // GET : paramètres dans l'URL. POST : dans le corps, avec les modifications de l'éditeur.
      const params = req.method === 'POST' ? (req.body ?? {}) : req.query;
      const { skin: skinParam, color, lang } = params;
      const edits = req.method === 'POST' ? (params.edits ?? {}) : {};
      const skinEdits = req.method === 'POST' ? (params.skinEdits ?? {}) : {};
      if (!isValidEdits(edits) || !isValidSkinEdits(skinEdits)) {
        sendError(res, 400, 'INVALID_EDITS', 'Invalid edits');
        return;
      }
      if (lang !== undefined && typeof lang !== 'string') {
        sendError(res, 400, 'INVALID_REQUEST', 'Invalid language');
        return;
      }
      if (skinParam !== undefined && typeof skinParam !== 'string') {
        sendError(res, 400, 'INVALID_REQUEST', 'Invalid skin');
        return;
      }
      if (color !== undefined && (typeof color !== 'string' || !isColorName(color))) {
        sendError(res, 400, 'INVALID_COLOR_NAME', 'Unknown color name');
        return;
      }
      const found = await findThemeAndSkin(req, res, skinParam);
      if (!found) return;
      const colorIndex = color === undefined ? found.skin.skin.defaultColor : skinColorIndex(color);
      const translate = await languages.translator(lang ?? DEFAULT_GAME_LANGUAGE);
      if (lang !== undefined && !translate) {
        sendError(res, 404, 'LANGUAGE_NOT_FOUND', 'Language not found');
        return;
      }
      const preview = await buildPreview(
        library,
        found.theme,
        found.skin,
        colorIndex,
        translate ?? identity,
        edits,
        skinEdits,
        // Écran Score : note et nombre de joueurs ; valeur invalide ou absente = valeur par
        // défaut (ratingIndex, playerCount). Menu principal : groupe montré ouvert (openGroup)
        // ou bouton sélectionné (selectedButton, prioritaire) ; aucun si invalide. Popup Aide :
        // aide du menu principal (ID_001).
        {
          rating: params.rating,
          players: params.players,
          group: params.group,
          button: params.button,
          stat: params.stat,
          help: await languages.help(lang ?? DEFAULT_GAME_LANGUAGE, HELP_MAIN_MENU),
        },
      );
      res.json({ data: { ...preview, fontNames: await fonts.names() } });
    },

    /**
     * POST /api/themes/:theme/font-change { edits, font, from } — modifications qui passent
     * tous les textes du thème (ou seulement ceux en police `from`) à la police `font`.
     * Rien n'est écrit : l'éditeur ajoute ces modifications à celles en attente.
     * @param {import('express').Request} req
     * @param {import('express').Response} res
     */
    async fontChange(req, res) {
      const { edits = {}, font, from = null } = req.body ?? {};
      const isFontNumber = (/** @type {unknown} */ value) =>
        Number.isInteger(value) && Number(value) >= 0 && Number(value) <= MAX_FONT;
      if (!isValidEdits(edits) || !isFontNumber(font) || (from !== null && !isFontNumber(from))) {
        sendError(res, 400, 'INVALID_REQUEST', 'Invalid font change');
        return;
      }
      const files = await editedFiles(req, res, edits);
      if (!files) return;
      res.json({ data: planFontChange(listTextFonts(files.themeIni, files.baseIni), font, from) });
    },

    /**
     * POST /api/themes/:theme/pinned-edit { edits, section, key, value } — change une clé
     * d'un bouton ou d'une image fixe (image, couleurs, position, tailles…) ou le texte d'un
     * bouton, pour cette section
     * seulement : celles qui en héritaient gardent leur valeur. Rien n'est écrit : l'éditeur ajoute ces modifications aux siennes.
     * @param {import('express').Request} req
     * @param {import('express').Response} res
     */
    async pinnedEdit(req, res) {
      const { edits = {}, section, key, value } = req.body ?? {};
      if (
        !isValidEdits(edits) ||
        !PINNED_KEYS.has(key) ||
        typeof section !== 'string' ||
        typeof value !== 'string' ||
        !isValidEdits({ [section]: { [key]: value } })
      ) {
        sendError(res, 400, 'INVALID_EDITS', 'Invalid edits');
        return;
      }
      const files = await editedFiles(req, res, edits);
      if (!files) return;
      res.json({ data: pinnedEdit(files.themeIni, files.baseIni, section, key, value) });
    },

    /**
     * POST /api/themes/:theme/skins/:skin/icons { edits, skinEdits } — icônes du skin
     * (Thème → Icônes), avec les modifications en attente : fichier, écrans qui les
     * affichent, sections qui ont leur propre image à la place.
     * @param {import('express').Request} req
     * @param {import('express').Response} res
     */
    async icons(req, res) {
      const { edits = {}, skinEdits = {} } = req.body ?? {};
      if (!isValidEdits(edits) || !isValidSkinEdits(skinEdits)) {
        sendError(res, 400, 'INVALID_EDITS', 'Invalid edits');
        return;
      }
      const found = await findThemeAndSkin(req, res, String(req.params.skin));
      if (!found) return;
      const files = await editedFiles(req, res, edits);
      if (!files) return;
      const skin =
        Object.keys(skinEdits).length === 0
          ? found.skin.skin
          : parseSkin(parseIni(applyEdits(found.skin.text, skinEdits, null)));
      res.json({ data: listIcons(files.themeIni, files.baseIni, skin) });
    },

    /**
     * POST /api/themes/:theme/skins/:skin/icon-images { name, data } — copie une image PNG
     * (base64) dans le dossier du skin sous `[icon]<nom>.png`.
     * @param {import('express').Request} req
     * @param {import('express').Response} res
     */
    async importIcon(req, res) {
      const { name, data } = req.body ?? {};
      const bytes = decodeBase64(data, MAX_BACKGROUND_BODY_BYTES);
      if (typeof name !== 'string' || !bytes) {
        sendError(res, 400, 'INVALID_REQUEST', 'Invalid icon import request');
        return;
      }
      const found = await findThemeAndSkin(req, res, String(req.params.skin));
      if (!found) return;
      await runWrite(res, () => writer.importIcon(found.skin, name, bytes));
    },

    /**
     * GET /api/themes/:theme/skins/:skin/backgrounds?kind=screen|popup|button|icon — images
     * proposées dans l'éditeur (fonds d'écran ou de fenêtre, images de bouton, icônes).
     * @param {import('express').Request} req
     * @param {import('express').Response} res
     */
    async backgrounds(req, res) {
      const found = await findThemeAndSkin(req, res, String(req.params.skin));
      if (!found) return;
      const { kind: asked } = req.query;
      const kind = asked === 'popup' || asked === 'button' || asked === 'icon' ? asked : 'screen';
      res.json({
        data: await library.listBackgrounds(found.skin, kind, baseFolderOf(found.theme)),
      });
    },

    /**
     * POST /api/themes/:theme/skins/:skin/backgrounds { screen, name, data } — copie une image
     * (base64) dans le dossier du skin. La limite de 20 Mo est contrôlée par le writer (413).
     * @param {import('express').Request} req
     * @param {import('express').Response} res
     */
    async importBackground(req, res) {
      const { screen, name, data } = req.body ?? {};
      const bytes = decodeBase64(data, MAX_BACKGROUND_BODY_BYTES);
      if (typeof screen !== 'string' || !isScreenId(screen) || typeof name !== 'string' || !bytes) {
        sendError(res, 400, 'INVALID_REQUEST', 'Invalid background import request');
        return;
      }
      const found = await findThemeAndSkin(req, res, String(req.params.skin));
      if (!found) return;
      await runWrite(res, () => writer.importBackground(found.skin, screen, name, bytes));
    },

    /**
     * POST /api/themes/:theme/skins/:skin/button-images { screen, name, data } — copie une
     * image PNG (base64) dans le dossier du skin, pour un bouton ou une image fixe de l'écran
     * (le préfixe du fichier dépend de l'écran ou du popup).
     * @param {import('express').Request} req
     * @param {import('express').Response} res
     */
    async importButtonImage(req, res) {
      const { screen, name, data } = req.body ?? {};
      const bytes = decodeBase64(data, MAX_BACKGROUND_BODY_BYTES);
      if (typeof screen !== 'string' || !isScreenId(screen) || typeof name !== 'string' || !bytes) {
        sendError(res, 400, 'INVALID_REQUEST', 'Invalid image import request');
        return;
      }
      const found = await findThemeAndSkin(req, res, String(req.params.skin));
      if (!found) return;
      await runWrite(res, () => writer.importButtonImage(found.skin, screen, name, bytes));
    },

    /**
     * PUT /api/themes/:theme { edits, version, skin, skinEdits, skinVersion } — enregistre
     * dans le fichier du thème et, si un fond a changé, dans celui du skin.
     * @param {import('express').Request} req
     * @param {import('express').Response} res
     */
    async save(req, res) {
      const { edits, version, skinEdits = {}, skinVersion } = req.body ?? {};
      const hasSkinEdits = isValidSkinEdits(skinEdits) && Object.keys(skinEdits).length > 0;
      if (
        !isValidEdits(edits) ||
        !isValidSkinEdits(skinEdits) ||
        typeof version !== 'number' ||
        (hasSkinEdits && typeof skinVersion !== 'number')
      ) {
        sendError(res, 400, 'INVALID_EDITS', 'Invalid edits');
        return;
      }
      const found = await findThemeAndSkin(req, res, skinParamOf(req));
      if (!found) return;
      const skinChange = hasSkinEdits
        ? { skin: found.skin, edits: skinEdits, version: skinVersion }
        : null;
      await runWrite(res, () => writer.save(found.theme, edits, version, skinChange));
    },

    /**
     * POST /api/themes/:theme/copies { name, edits } — nouveau thème complet (« Enregistrer sous »).
     * @param {import('express').Request} req
     * @param {import('express').Response} res
     */
    async saveAs(req, res) {
      const { edits = {}, name, skinEdits = {} } = req.body ?? {};
      if (!isValidEdits(edits) || !isValidSkinEdits(skinEdits)) {
        sendError(res, 400, 'INVALID_EDITS', 'Invalid edits');
        return;
      }
      if (typeof name !== 'string') {
        sendError(res, 400, 'INVALID_THEME_NAME', 'Invalid theme name');
        return;
      }
      const found = await findThemeAndSkin(req, res, skinParamOf(req));
      if (!found) return;
      const skinChange = Object.keys(skinEdits).length
        ? { skin: found.skin, edits: skinEdits }
        : null;
      await runWrite(res, () => writer.saveAs(found.theme, edits, name.trim(), skinChange));
    },

    /**
     * POST /api/themes/:theme/game-copy { replace } — « Tester dans le jeu » : copie le thème
     * enregistré dans le dossier des thèmes du jeu (replace : remplacer celui déjà présent).
     * @param {import('express').Request} req
     * @param {import('express').Response} res
     */
    async gameCopy(req, res) {
      const { replace = false } = req.body ?? {};
      if (typeof replace !== 'boolean') {
        sendError(res, 400, 'INVALID_REQUEST', 'Invalid replace flag');
        return;
      }
      const found = await findThemeAndSkin(req, res, undefined);
      if (!found) return;
      await runWrite(res, () => deployer.deploy(found.theme, replace));
    },

    /**
     * POST /api/themes/:theme/skins/:skin/images { edits, skinEdits } — images du thème et de
     * son BaseTheme avec leur usage, doublons, et images manquantes de chaque skin.
     * Modifications en attente comprises (le skin affiché et le thème).
     * @param {import('express').Request} req
     * @param {import('express').Response} res
     */
    async images(req, res) {
      const { edits = {}, skinEdits = {} } = req.body ?? {};
      if (!isValidEdits(edits) || !isValidSkinEdits(skinEdits)) {
        sendError(res, 400, 'INVALID_EDITS', 'Invalid edits');
        return;
      }
      const found = await findThemeAndSkin(req, res, String(req.params.skin));
      if (!found) return;
      const files = await editedFiles(req, res, edits);
      if (!files) return;
      const skin =
        Object.keys(skinEdits).length === 0
          ? found.skin.skin
          : parseSkin(parseIni(applyEdits(found.skin.text, skinEdits, null)));
      res.json({
        data: await themeImages.report(found.theme, found.skin, {
          ...files,
          skin,
          baseFolder: baseFolderOf(found.theme),
        }),
      });
    },

    /**
     * POST /api/themes/:theme/images/delete { files } — supprime des images inutilisées du
     * dossier du thème (version enregistrée), avec sauvegarde ; lignes [Textures] qui les
     * nommaient retirées des skins.
     * @param {import('express').Request} req
     * @param {import('express').Response} res
     */
    async deleteImages(req, res) {
      const theme = await findTheme(req, res);
      if (!theme) return;
      await runWrite(res, () => imageActions.deleteImages(theme, req.body?.files));
    },

    /**
     * POST /api/themes/:theme/images/rename { file, name } — renomme une image du dossier du
     * thème (version enregistrée), avec sauvegarde ; les lignes [Textures] des skins qui la
     * nommaient sont réécrites.
     * @param {import('express').Request} req
     * @param {import('express').Response} res
     */
    async renameImage(req, res) {
      const theme = await findTheme(req, res);
      if (!theme) return;
      await runWrite(res, () => imageActions.renameImage(theme, req.body?.file, req.body?.name));
    },

    /**
     * POST /api/themes/:theme/images/copy-in { values } — images prises dans un autre thème
     * (chemins tels qu'écrits dans les skins) copiées dans ce thème, lignes réécrites.
     * @param {import('express').Request} req
     * @param {import('express').Response} res
     */
    async copyImagesIn(req, res) {
      const theme = await findTheme(req, res);
      if (!theme) return;
      await runWrite(res, () => imageActions.copyIntoTheme(theme, req.body?.values));
    },

    /**
     * POST /api/themes/:theme/images/keep { file, deleteCopies } — doublons : les skins
     * nomment cette image à la place de ses copies ; copies supprimées si demandé.
     * @param {import('express').Request} req
     * @param {import('express').Response} res
     */
    async keepImage(req, res) {
      const theme = await findTheme(req, res);
      if (!theme) return;
      await runWrite(res, () =>
        imageActions.keepImage(theme, req.body?.file, req.body?.deleteCopies),
      );
    },

    /**
     * GET /api/themes/:theme/skins/:skin/textures/:texture — image d'un skin.
     * @param {import('express').Request} req
     * @param {import('express').Response} res
     */
    async texture(req, res) {
      const found = await findThemeAndSkin(req, res, String(req.params.skin));
      if (!found) return;
      const texture = String(req.params.texture);
      // ?file= : image choisie dans l'éditeur, pas encore enregistrée, ou vignette de la fenêtre
      // Images du thème. Seul le fichier est vérifié (mêmes règles que l'enregistrement) : la
      // texture de l'élément peut être partagée (« Button »), elle ne sert pas à le trouver.
      const proposed = req.query.file;
      if (proposed !== undefined && !isValidImageFile(proposed)) {
        sendError(res, 400, 'INVALID_REQUEST', 'Invalid background file');
        return;
      }
      const file = typeof proposed === 'string' ? proposed : textureFile(found.skin.skin, texture);
      const absolute = file === null ? null : await library.locateTexture(found.skin, file);
      if (!absolute) {
        sendError(res, 404, 'TEXTURE_NOT_FOUND', 'Texture not found');
        return;
      }
      res.sendFile(absolute, { dotfiles: 'deny', maxAge: 0 });
    },
  };
}

/** @param {string} color */
function isColorName(color) {
  return SKIN_COLOR_NAMES.some((name) => name.toLowerCase() === color.toLowerCase());
}
