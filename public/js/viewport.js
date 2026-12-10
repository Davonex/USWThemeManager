// @ts-check
/**
 * Zone centrale : taille de l'aperçu selon le zoom, Ctrl + molette, défilement.
 * Le canvas a autant de pixels que sa taille affichée × densité de l'écran : l'aperçu est
 * redessiné à cette taille (net à 400 %). Les calculs sont dans zoom.js.
 * @module viewport
 */
import { drawGrid } from './grid.js';
import { anchoredScroll, fitZoom, stepZoom } from './zoom.js';

/** Taille de l'aperçu à 100 % (pixels CSS). */
const BASE_WIDTH = 1024;
const BASE_HEIGHT = 768;
/** Marge autour de l'aperçu en mode Ajuster (pixels CSS, de chaque côté). */
const FIT_MARGIN = 16;

/**
 * @param {object} elements
 * @param {HTMLElement} elements.stage  Zone défilante.
 * @param {HTMLElement} elements.frame  Cadre de l'aperçu (canvas + cadres de sélection).
 * @param {HTMLCanvasElement} elements.canvas
 * @param {HTMLCanvasElement} elements.gridCanvas  Grille, posée sur l'aperçu, même taille.
 * @param {() => import('./settings.js').GridSettings} elements.gridSettings
 * @param {() => void} elements.onRedraw  Redessine l'aperçu (taille du canvas changée).
 */
export function createViewport({ stage, frame, canvas, gridCanvas, gridSettings, onRedraw }) {
  let zoom = 1;
  let isFit = true;
  /** @type {((zoom: number, isFit: boolean) => void)[]} */
  const listeners = [];
  let redrawPending = false;

  /** Un seul redessin par image affichée (Ctrl + molette rapide). */
  function scheduleRedraw() {
    if (redrawPending) return;
    redrawPending = true;
    requestAnimationFrame(() => {
      redrawPending = false;
      onRedraw();
    });
  }

  /** Applique `zoom` : taille affichée du cadre, pixels du canvas. */
  function apply() {
    const cssWidth = BASE_WIDTH * zoom;
    const cssHeight = BASE_HEIGHT * zoom;
    frame.style.width = `${cssWidth}px`;
    frame.style.height = `${cssHeight}px`;
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(cssWidth * ratio);
    const height = Math.round(cssHeight * ratio);
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
      scheduleRedraw();
    }
    if (gridCanvas.width !== width || gridCanvas.height !== height) {
      gridCanvas.width = width;
      gridCanvas.height = height;
      drawGrid(gridCanvas, gridSettings());
    }
    for (const listener of listeners) listener(zoom, isFit);
  }

  function applyFit() {
    zoom = fitZoom(stage.clientWidth - 2 * FIT_MARGIN, stage.clientHeight - 2 * FIT_MARGIN);
    apply();
  }

  /**
   * Nouveau zoom fixe ; avec `anchor`, le point sous la souris reste en place.
   * @param {number} value
   * @param {{ clientX: number, clientY: number }} [anchor]
   */
  function setZoom(value, anchor) {
    isFit = false;
    if (value === zoom) {
      apply();
      return;
    }
    // Lus avant le redimensionnement : en rétrécissant, le navigateur ramène tout de suite le
    // défilement dans ses nouvelles limites.
    const before = {
      left: frame.offsetLeft,
      top: frame.offsetTop,
      w: frame.offsetWidth,
      scrollLeft: stage.scrollLeft,
      scrollTop: stage.scrollTop,
    };
    const area = stage.getBoundingClientRect();
    const pointer = anchor
      ? { x: anchor.clientX - area.left, y: anchor.clientY - area.top }
      : { x: stage.clientWidth / 2, y: stage.clientHeight / 2 };
    const oldSize = before.w;
    zoom = value;
    apply();
    const newSize = frame.offsetWidth;
    stage.scrollLeft =
      anchoredScroll({
        scroll: before.scrollLeft,
        offset: before.left,
        pointer: pointer.x,
        oldSize,
        newSize,
      }) -
      before.left +
      frame.offsetLeft;
    stage.scrollTop =
      anchoredScroll({
        scroll: before.scrollTop,
        offset: before.top,
        pointer: pointer.y,
        oldSize: (oldSize * BASE_HEIGHT) / BASE_WIDTH,
        newSize: (newSize * BASE_HEIGHT) / BASE_WIDTH,
      }) -
      before.top +
      frame.offsetTop;
  }

  // Taille de la zone (fenêtre, zoom du navigateur) : Ajuster suit ; sinon seuls les pixels
  // du canvas peuvent changer (densité de l'écran).
  new ResizeObserver(() => (isFit ? applyFit() : apply())).observe(stage);

  // Ctrl + molette au-dessus de la zone centrale : zoom de l'aperçu (pas celui du navigateur).
  stage.addEventListener(
    'wheel',
    (event) => {
      if (!event.ctrlKey) return;
      event.preventDefault();
      setZoom(stepZoom(zoom, event.deltaY < 0 ? 1 : -1), event);
    },
    { passive: false },
  );

  applyFit();

  return {
    zoomIn: () => setZoom(stepZoom(zoom, 1)),
    zoomOut: () => setZoom(stepZoom(zoom, -1)),
    fit() {
      isFit = true;
      applyFit();
    },
    zoom: () => zoom,
    /** Redessine la grille (réglages changés). */
    redrawGrid: () => drawGrid(gridCanvas, gridSettings()),
    isFit: () => isFit,
    /** @param {(zoom: number, isFit: boolean) => void} listener */
    onChange(listener) {
      listeners.push(listener);
      listener(zoom, isFit);
    },
  };
}
