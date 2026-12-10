// @ts-check
/**
 * Grille de l'aperçu, en coordonnées du thème (écran virtuel 800×600) : magnétisme et dessin
 * sur un canvas transparent posé par-dessus l'aperçu (l'image de l'aperçu reste propre).
 * @module grid
 */

const USDX_WIDTH = 800;
const USDX_HEIGHT = 600;
/** Une ligne renforcée toutes les 5 cases. */
const MAJOR_EVERY = 5;
/** En dessous de cet écart (pixels CSS), des lignes ne sont plus dessinées. */
const MIN_GAP_PX = 4;
const MINOR_ALPHA = 0.25;
const MAJOR_ALPHA = 0.5;

/**
 * Multiple de `step` le plus proche (0 et jamais -0).
 * @param {number} value
 * @param {number} step
 */
export function snap(value, step) {
  return Math.round(value / step) * step || 0;
}

/**
 * Valeur de X (ou Y) à écrire après un glissement. `base` = décalage entre la valeur écrite et
 * la position à l'écran (position du bouton pour un texte de bouton, sinon 0) : c'est la
 * position à l'écran qui se cale sur la grille visible.
 * @param {object} o
 * @param {number} o.origin   Valeur écrite avant le glissement.
 * @param {number} o.delta    Déplacement de la souris (coordonnées du thème).
 * @param {number} o.base
 * @param {number} o.step
 * @param {boolean} o.enabled  Magnétisme actif (réglage, et Alt non enfoncé).
 * @returns {number}
 */
export function snapDrag({ origin, delta, base, step, enabled }) {
  if (!enabled) return origin + delta;
  return snap(base + origin + delta, step) - base;
}

/**
 * Lignes à dessiner selon l'écart à l'écran.
 * @param {number} step       Pas de la grille (coordonnées du thème).
 * @param {number} pxPerUnit  Pixels CSS par unité du thème (zoom × 1,28).
 * @returns {{ step: number, majorOnly: boolean, hidden: boolean }}
 */
export function gridPlan(step, pxPerUnit) {
  return {
    step,
    majorOnly: step * pxPerUnit < MIN_GAP_PX,
    hidden: MAJOR_EVERY * step * pxPerUnit < MIN_GAP_PX,
  };
}

/**
 * Dessine la grille sur tout le canvas (efface d'abord).
 * @param {HTMLCanvasElement} canvas  Même taille en pixels que l'aperçu.
 * @param {import('./settings.js').GridSettings} settings
 */
export function drawGrid(canvas, settings) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  if (!settings.show || canvas.clientWidth === 0) return;
  const plan = gridPlan(settings.step, canvas.clientWidth / USDX_WIDTH);
  if (plan.hidden) return;
  /** Pixels physiques par unité du thème. */
  const unit = canvas.width / USDX_WIDTH;
  const majorStep = settings.step * MAJOR_EVERY;
  ctx.strokeStyle = settings.color;
  ctx.lineWidth = 1;

  /**
   * @param {number} alpha
   * @param {(value: number) => boolean} keep  Lignes à tracer (par valeur du thème).
   */
  const strokeLines = (alpha, keep) => {
    ctx.globalAlpha = alpha;
    ctx.beginPath();
    for (let x = 0; x <= USDX_WIDTH; x += settings.step) {
      if (!keep(x)) continue;
      // Milieu du pixel : trait net d'un pixel physique.
      const px = Math.round(x * unit) + 0.5;
      ctx.moveTo(px, 0);
      ctx.lineTo(px, canvas.height);
    }
    for (let y = 0; y <= USDX_HEIGHT; y += settings.step) {
      if (!keep(y)) continue;
      const py = Math.round(y * unit) + 0.5;
      ctx.moveTo(0, py);
      ctx.lineTo(canvas.width, py);
    }
    ctx.stroke();
  };
  if (!plan.majorOnly) strokeLines(MINOR_ALPHA, (value) => value % majorStep !== 0);
  strokeLines(MAJOR_ALPHA, (value) => value % majorStep === 0);
  ctx.globalAlpha = 1;
}
