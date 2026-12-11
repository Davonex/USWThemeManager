// @ts-check
/**
 * Bibliothèque des jeux de couleurs : lister, enregistrer (créer ou remplacer), supprimer.
 * @module controllers/colorSetsController
 */
import { ColorSetError } from '../services/colorSets.js';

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
 * Exécute une écriture ; les refus prévus deviennent des réponses d'erreur.
 * @param {import('express').Response} res
 * @param {() => Promise<object>} action
 */
async function run(res, action) {
  try {
    res.json({ data: await action() });
  } catch (error) {
    if (!(error instanceof ColorSetError)) throw error;
    sendError(res, error.status, error.code, error.message);
  }
}

/** @param {import('../services/colorSets.js').ColorSets} colorSets */
export function createColorSetsController(colorSets) {
  return {
    /**
     * GET /api/color-sets
     * @param {import('express').Request} _req
     * @param {import('express').Response} res
     */
    async list(_req, res) {
      res.json({ data: await colorSets.list() });
    },

    /**
     * PUT /api/color-sets/:name  corps { colors } (le service vérifie nom et couleurs).
     * @param {import('express').Request} req
     * @param {import('express').Response} res
     */
    async save(req, res) {
      const name = String(req.params.name);
      await run(res, async () => {
        await colorSets.save(name, req.body?.colors);
        return { name };
      });
    },

    /**
     * DELETE /api/color-sets/:name
     * @param {import('express').Request} req
     * @param {import('express').Response} res
     */
    async remove(req, res) {
      const name = String(req.params.name);
      await run(res, async () => {
        await colorSets.remove(name);
        return { name };
      });
    },
  };
}
