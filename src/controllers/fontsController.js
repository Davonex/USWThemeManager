// @ts-check
/**
 * Polices du jeu : liste avec métriques (aperçu), fichier d'un style, import.
 * @module controllers/fontsController
 */
import { FontImportError, MAX_FONT_BYTES } from '../services/gameFonts.js';

/**
 * @param {import('express').Response} res
 * @param {number} status
 * @param {string} code
 * @param {string} message
 */
function sendError(res, status, code, message) {
  res.status(status).json({ error: { code, message } });
}

/**
 * Fichier envoyé en base64 → octets, ou null s'il est absent / invalide / trop gros.
 * @param {unknown} value
 * @returns {Uint8Array | null}
 */
function decodeFile(value) {
  if (typeof value !== 'string' || value.length === 0) return null;
  if (value.length > Math.ceil((MAX_FONT_BYTES * 4) / 3) + 4) return null;
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(value)) return null;
  return new Uint8Array(Buffer.from(value, 'base64'));
}

/**
 * @param {import('../services/gameFonts.js').GameFonts} fonts
 */
export function createFontsController(fonts) {
  return {
    /**
     * GET /api/fonts — polices dans l'ordre (index = `Font =`), métriques de chaque style.
     * @param {import('express').Request} _req
     * @param {import('express').Response} res
     */
    async list(_req, res) {
      res.json({ data: { fonts: await fonts.info(), canImport: fonts.canImport } });
    },

    /**
     * GET /api/fonts/:index/:style — fichier .ttf / .otf d'un style (0 à 3).
     * @param {import('express').Request} req
     * @param {import('express').Response} res
     */
    async file(req, res) {
      const index = Number(req.params.index);
      const style = Number(req.params.style);
      const file =
        Number.isInteger(index) && Number.isInteger(style) ? await fonts.file(index, style) : null;
      if (!file) {
        sendError(res, 404, 'FONT_NOT_FOUND', 'Font not found');
        return;
      }
      res.sendFile(file, { dotfiles: 'deny', maxAge: 0 }, (error) => {
        if (error && !res.headersSent) sendError(res, 404, 'FONT_NOT_FOUND', 'Font not found');
      });
    },

    /**
     * POST /api/fonts { name, regular, bold? } — fichiers en base64.
     * @param {import('express').Request} req
     * @param {import('express').Response} res
     */
    async importFont(req, res) {
      const { name, regular, bold } = req.body ?? {};
      const regularBytes = decodeFile(regular);
      const boldBytes = bold === undefined || bold === null ? null : decodeFile(bold);
      if (typeof name !== 'string' || !regularBytes || (bold && !boldBytes)) {
        sendError(res, 400, 'INVALID_FONT_FILE', 'Missing or invalid font file');
        return;
      }
      try {
        const result = await fonts.importFont({
          name: name.trim(),
          regular: regularBytes,
          bold: boldBytes,
        });
        res.json({ data: result });
      } catch (error) {
        if (!(error instanceof FontImportError)) throw error;
        sendError(res, error.status, error.code, error.message);
      }
    },
  };
}
