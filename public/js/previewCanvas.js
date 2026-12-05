// @ts-check
/**
 * Zone d'aperçu 1024×768 : fond de l'écran (image du skin, teintée comme dans USDX), puis
 * ses éléments (images, textes, boutons) quand l'écran est dessiné en détail.
 * @module previewCanvas
 */
import { clearSceneCache, drawScene, loadImage } from './sceneRenderer.js';

/** Écran virtuel d'USDX et taille de l'aperçu. */
export const USDX_WIDTH = 800;
export const USDX_HEIGHT = 600;
export const PREVIEW_WIDTH = 1024;
export const PREVIEW_HEIGHT = 768;
/** Facteur d'échelle USDX → aperçu (1024 / 800 = 1,28). */
export const PREVIEW_SCALE = PREVIEW_WIDTH / USDX_WIDTH;

const EMPTY_BACKGROUND = '#000000';
const MESSAGE_COLOR = '#adb5bd';
const MESSAGE_FONT = '28px system-ui, sans-serif';

/** Numéro du dernier dessin demandé : un dessin plus ancien, encore en chargement, est abandonné. */
let drawId = 0;

/** Oublie les images chargées (après relecture des thèmes, un fichier a pu changer). */
export function clearImageCache() {
  clearSceneCache();
}

/**
 * Message centré sur fond noir.
 * @param {CanvasRenderingContext2D} ctx
 * @param {string} message  Texte déjà traduit.
 */
function drawMessage(ctx, message) {
  ctx.fillStyle = EMPTY_BACKGROUND;
  ctx.fillRect(0, 0, PREVIEW_WIDTH, PREVIEW_HEIGHT);
  ctx.fillStyle = MESSAGE_COLOR;
  ctx.font = MESSAGE_FONT;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(message, PREVIEW_WIDTH / 2, PREVIEW_HEIGHT / 2);
}

/**
 * Dessine un écran : fond étiré sur tout l'écran (multiplié par sa teinte), puis éléments.
 * @param {HTMLCanvasElement} canvas
 * @param {import('./api.js').ScreenPreview | null} screen  null : aucun thème.
 * @param {string} emptyMessage  Texte affiché s'il n'y a ni fond ni élément.
 * @returns {Promise<import('./sceneRenderer.js').HitBox[] | null>} Zones des textes
 *   modifiables, ou null si ce dessin a été remplacé par un plus récent.
 */
export async function drawPreview(canvas, screen, emptyMessage) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  const id = ++drawId;
  const isCurrent = () => id === drawId;
  if (!screen || (!screen.url && !screen.elements?.length)) {
    drawMessage(ctx, emptyMessage);
    return [];
  }
  /** @type {HTMLImageElement | null} */
  let image = null;
  if (screen.url) image = await loadImage(screen.url).catch(() => null);
  if (!isCurrent()) return null;
  ctx.save();
  ctx.fillStyle = EMPTY_BACKGROUND;
  ctx.fillRect(0, 0, PREVIEW_WIDTH, PREVIEW_HEIGHT);
  if (image) {
    ctx.globalAlpha = screen.alpha;
    ctx.drawImage(image, 0, 0, PREVIEW_WIDTH, PREVIEW_HEIGHT);
    const [r, g, b] = screen.tint;
    if (r < 1 || g < 1 || b < 1) {
      ctx.globalCompositeOperation = 'multiply';
      ctx.fillStyle = `rgb(${r * 255} ${g * 255} ${b * 255})`;
      ctx.fillRect(0, 0, PREVIEW_WIDTH, PREVIEW_HEIGHT);
    }
  }
  ctx.restore();
  const hits = screen.elements
    ? await drawScene(ctx, PREVIEW_SCALE, screen.elements, isCurrent)
    : [];
  return isCurrent() ? hits : null;
}
