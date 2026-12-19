// @ts-check
/**
 * Dessin d'une scène (liste de primitives calculée par le serveur) dans le canvas de
 * l'aperçu, en coordonnées USDX 800×600 mises à l'échelle 1024×768.
 * Reproduit le rendu d'USDX : images teintées, reflets en fondu sous les éléments,
 * textes dans la vraie police du jeu (fonts.ini, Noto Sans intégrée en secours) avec ligne
 * de base à y + ascendante.
 * @module sceneRenderer
 */
import { fontSpec, loadFonts } from './fontRegistry.js';
import { HELP_BOX, layoutHelp } from './helpLayout.js';
import { splitLineBreaks } from './textLines.js';
import { processPixels } from './texturePixels.js';

/** Métriques de Noto Sans (hhea) : la taille USDX = ascendante + descendante. */
const FONT_UNITS = Object.freeze({ ascender: 1069, descender: 293, perEm: 1000 });
const FONT_HEIGHT_UNITS = FONT_UNITS.ascender + FONT_UNITS.descender;
const FONT_FAMILY = '"Noto Sans USDX", "Noto Sans", sans-serif';
/** Styles USDX : 0 normal, 1 gras, 2 contour (gras + contour noir), 3 gras haute résolution. */
const BOLD_STYLES = new Set([1, 2, 3]);
const OUTLINE_STYLE = 2;
const OUTLINE_RATIO = 0.06;
/** Reflets : alpha de départ diminué de 0,3 ; image : demi-hauteur ; texte : 60 % de la hauteur. */
const REFLECTION_ALPHA_DIFF = 0.3;
const IMAGE_REFLECTION_HEIGHT = 0.5;
const TEXT_REFLECTION_CUTOFF = 0.6;

/** @typedef {import('./api.js').ScenePrimitive} ScenePrimitive */
/**
 * Zone occupée par un texte ou un bouton modifiable, en coordonnées USDX (sélection dans
 * l'éditeur).
 * @typedef {{ section: string, x: number, y: number, w: number, h: number }} HitBox
 */

/** @type {Map<string, Promise<HTMLImageElement>>} */
const images = new Map();
/** @type {Map<string, HTMLCanvasElement>} */
const processed = new Map();

/** Oublie les images chargées (après relecture des thèmes, un fichier a pu changer). */
export function clearSceneCache() {
  images.clear();
  processed.clear();
}

/**
 * @param {string} url
 * @returns {Promise<HTMLImageElement>}
 */
export function loadImage(url) {
  const cached = images.get(url);
  if (cached) return cached;
  /** @type {Promise<HTMLImageElement>} */
  const promise = new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error(`Image not loaded: ${url}`));
    image.src = url;
  });
  images.set(url, promise);
  return promise;
}

/**
 * Texture préparée (type + couleur appliqués), mémorisée.
 * @param {HTMLImageElement} image
 * @param {string} url
 * @param {ScenePrimitive & { kind: 'image' }} primitive
 * @returns {HTMLCanvasElement}
 */
function preparedTexture(image, url, primitive) {
  const key = JSON.stringify([url, primitive.type, primitive.color]);
  const cached = processed.get(key);
  if (cached) return cached;
  const canvas = document.createElement('canvas');
  canvas.width = image.naturalWidth;
  canvas.height = image.naturalHeight;
  const ctx = /** @type {CanvasRenderingContext2D} */ (
    canvas.getContext('2d', { willReadFrequently: true })
  );
  ctx.drawImage(image, 0, 0);
  const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height);
  processPixels(pixels.data, primitive.type, primitive.color);
  ctx.putImageData(pixels, 0, 0);
  processed.set(key, canvas);
  return canvas;
}

/**
 * Dessine `draw` dans une zone, puis l'efface en fondu vers le bas (reflets).
 * @param {CanvasRenderingContext2D} ctx  Contexte déjà mis à l'échelle USDX.
 * @param {number} scale
 * @param {{ x: number, y: number, w: number, h: number }} area
 * @param {number} topAlpha
 * @param {(local: CanvasRenderingContext2D) => void} draw  Dessin en coordonnées de la zone.
 */
function drawFaded(ctx, scale, area, topAlpha, draw) {
  if (area.w <= 0 || area.h <= 0 || topAlpha <= 0) return;
  const layer = document.createElement('canvas');
  layer.width = Math.max(1, Math.ceil(area.w * scale));
  layer.height = Math.max(1, Math.ceil(area.h * scale));
  const local = /** @type {CanvasRenderingContext2D} */ (layer.getContext('2d'));
  local.scale(scale, scale);
  // Le dessin peut retourner le repère : le fondu doit se faire dans le repère d'origine.
  local.save();
  draw(local);
  local.restore();
  local.globalCompositeOperation = 'destination-in';
  const gradient = local.createLinearGradient(0, 0, 0, area.h);
  gradient.addColorStop(0, `rgb(0 0 0 / ${topAlpha})`);
  gradient.addColorStop(1, 'rgb(0 0 0 / 0)');
  local.fillStyle = gradient;
  local.fillRect(0, 0, area.w, area.h);
  ctx.drawImage(layer, area.x, area.y, area.w, area.h);
}

/**
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} scale
 * @param {ScenePrimitive & { kind: 'image', url: string }} primitive
 */
async function drawImagePrimitive(ctx, scale, primitive) {
  const texture = preparedTexture(await loadImage(primitive.url), primitive.url, primitive);
  const [x1, y1, x2, y2] = primitive.crop;
  const { width, height } = texture;
  const { x, y, alpha } = primitive;
  // Taille du fichier (dégradé d'un bouton que le jeu ne place pas, voir drawList.js).
  const w = primitive.nativeSize ? width : primitive.w;
  const h = primitive.nativeSize ? height : primitive.h;
  ctx.globalAlpha = alpha;
  ctx.drawImage(
    texture,
    x1 * width,
    y1 * height,
    (x2 - x1) * width,
    (y2 - y1) * height,
    x,
    y,
    w,
    h,
  );
  ctx.globalAlpha = 1;
  if (!primitive.reflection) return;

  // Reflet : bas de l'image retourné (de TexY2 à TexY1 + 0,5), sur une demi-hauteur.
  const area = { x, y: y + h + primitive.reflection.spacing, w, h: h * IMAGE_REFLECTION_HEIGHT };
  const sourceTop = (y1 + IMAGE_REFLECTION_HEIGHT) * height;
  const sourceHeight = y2 * height - sourceTop;
  drawFaded(ctx, scale, area, alpha - REFLECTION_ALPHA_DIFF, (local) => {
    local.translate(0, area.h);
    local.scale(1, -1);
    local.drawImage(
      texture,
      x1 * width,
      sourceTop,
      (x2 - x1) * width,
      sourceHeight,
      0,
      0,
      w,
      area.h,
    );
  });
}

/**
 * @param {ScenePrimitive & { kind: 'text' }} primitive
 * @returns {{ font: string, pixelSize: number, ascent: number, descent: number }}
 */
function textMetrics(primitive) {
  // Vraie police du jeu (fichier de ce style) si elle est chargée ; sinon Noto intégrée.
  const spec = fontSpec(primitive.font, primitive.style);
  if (spec) {
    const { unitsPerEm, ascender, descender } = spec.metrics;
    const height = ascender + descender;
    const pixelSize = (primitive.size * unitsPerEm) / height;
    return {
      font: `400 ${pixelSize}px "${spec.family}", ${FONT_FAMILY}`,
      pixelSize,
      ascent: (primitive.size * ascender) / height,
      descent: (primitive.size * descender) / height,
    };
  }
  const pixelSize = (primitive.size * FONT_UNITS.perEm) / FONT_HEIGHT_UNITS;
  const weight = BOLD_STYLES.has(primitive.style) ? 700 : 400;
  return {
    font: `${weight} ${pixelSize}px ${FONT_FAMILY}`,
    pixelSize,
    ascent: (primitive.size * FONT_UNITS.ascender) / FONT_HEIGHT_UNITS,
    descent: (primitive.size * FONT_UNITS.descender) / FONT_HEIGHT_UNITS,
  };
}

/**
 * Épaisseur du contour (rapport à la taille) : celle de fonts.ini (OutlineOutline,
 * BoldHighResOutline…) si la police est chargée, sinon 0,06 pour le style contour.
 * @param {{ font: number, style: number }} primitive
 */
function outlineRatio(primitive) {
  const spec = fontSpec(primitive.font, primitive.style);
  if (spec) return spec.metrics.outline;
  return primitive.style === OUTLINE_STYLE ? OUTLINE_RATIO : 0;
}

/**
 * Écrit le texte avec sa ligne de base en (x, baseline).
 * @param {CanvasRenderingContext2D} ctx
 * @param {ScenePrimitive & { kind: 'text' }} primitive
 * @param {number} x
 * @param {number} baseline
 * @param {number} pixelSize
 */
function writeText(ctx, primitive, x, baseline, pixelSize) {
  const [r, g, b] = primitive.color.map((c) => Math.round(c * 255));
  const outline = outlineRatio(primitive);
  if (outline > 0) {
    ctx.lineJoin = 'round';
    ctx.lineWidth = pixelSize * outline * 2;
    ctx.strokeStyle = `rgb(0 0 0 / ${primitive.alpha})`;
    ctx.strokeText(primitive.text, x, baseline);
  }
  ctx.fillStyle = `rgb(${r} ${g} ${b} / ${primitive.alpha})`;
  ctx.fillText(primitive.text, x, baseline);
}

/** Interligne du jeu (TText.Draw) : 0,93 × taille en gras, 0,85 × taille sinon. */
const BOLD_STYLE = 1;
/** @param {number} style @param {number} size */
const lineStep = (style, size) => size * (style === BOLD_STYLE ? 0.93 : 0.85);

/**
 * Découpe en lignes d'un texte à largeur fixe (TText.SetText) : retour à la ligne entre deux
 * mots quand la ligne dépasse W ; si une hauteur H est donnée et dépassée, la taille diminue
 * de 1 jusqu'à ce que les lignes tiennent (Lignes × Taille ≤ H).
 * @param {CanvasRenderingContext2D} ctx
 * @param {ScenePrimitive & { kind: 'text' }} primitive
 * @returns {{ lines: string[], size: number }}
 */
export function wrapText(ctx, primitive) {
  // Sauts de ligne `\n` d'abord (un morceau vide reste une ligne vide), puis retour à la
  // ligne entre deux mots si une largeur est donnée.
  const parts = splitLineBreaks(primitive.text);
  const width = primitive.w ?? 0;
  let size = primitive.size;
  for (;;) {
    ctx.font = textMetrics({ ...primitive, size }).font;
    /** @type {string[]} */
    const lines = [];
    for (const part of parts) {
      if (width <= 0) {
        lines.push(part);
        continue;
      }
      const words = part.split(' ').filter((word) => word !== '');
      let line = '';
      for (const word of words) {
        const candidate = line ? `${line} ${word}` : word;
        if (line && ctx.measureText(candidate).width > width) {
          lines.push(line);
          line = word;
        } else {
          line = candidate;
        }
      }
      // Un morceau vide entre deux sauts de ligne compte comme une ligne.
      if (line || parts.length > 1) lines.push(line);
    }
    const height = primitive.h ?? 0;
    if (height <= 0 || lines.length * size <= height || size <= 1) return { lines, size };
    size -= 1;
  }
}

/**
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} scale
 * @param {ScenePrimitive & { kind: 'text' }} primitive
 * @returns {{ x: number, y: number, w: number, h: number }} Zone du texte (hors reflet).
 */
function drawTextPrimitive(ctx, scale, primitive) {
  const hasBreak = splitLineBreaks(primitive.text).length > 1;
  if ((!primitive.w || primitive.w <= 0) && !hasBreak) return drawTextLine(ctx, scale, primitive);
  const { lines, size } = wrapText(ctx, primitive);
  const boxes = lines.map((text, index) =>
    drawTextLine(ctx, scale, {
      ...primitive,
      text,
      size,
      y: primitive.y + index * lineStep(primitive.style, size),
    }),
  );
  if (boxes.length === 0) return { x: primitive.x, y: primitive.y, w: 0, h: 0 };
  const left = Math.min(...boxes.map((box) => box.x));
  const top = Math.min(...boxes.map((box) => box.y));
  const right = Math.max(...boxes.map((box) => box.x + box.w));
  const bottom = Math.max(...boxes.map((box) => box.y + box.h));
  return { x: left, y: top, w: right - left, h: bottom - top };
}

/**
 * Une ligne de texte (et son reflet).
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} scale
 * @param {ScenePrimitive & { kind: 'text' }} primitive
 * @returns {{ x: number, y: number, w: number, h: number }} Zone du texte (hors reflet).
 */
function drawTextLine(ctx, scale, primitive) {
  const { font, pixelSize, ascent, descent } = textMetrics(primitive);
  ctx.font = font;
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'left';
  const width = ctx.measureText(primitive.text).width;
  const x =
    primitive.align === 1
      ? primitive.x - width / 2
      : primitive.align === 2
        ? primitive.x - width
        : primitive.x;
  const baseline = primitive.y + ascent;
  writeText(ctx, primitive, x, baseline, pixelSize);
  const box = { x, y: primitive.y, w: width, h: primitive.size };
  if (!primitive.reflection) return box;

  // Reflet : texte retourné, ligne de base à « baseline + spacing », 60 % de la hauteur.
  const reflectedBaseline = baseline + primitive.reflection.spacing;
  const area = {
    x,
    y: reflectedBaseline - descent,
    w: width + pixelSize,
    h: primitive.size * TEXT_REFLECTION_CUTOFF,
  };
  drawFaded(ctx, scale, area, primitive.alpha - REFLECTION_ALPHA_DIFF, (local) => {
    local.font = font;
    local.textBaseline = 'alphabetic';
    local.translate(0, descent);
    local.scale(1, -1);
    writeText(local, { ...primitive, alpha: 1 }, 0, 0, pixelSize);
  });
  return box;
}

/**
 * Ligne de paroles (TLyricEngine) : centrée dans sa zone, taille réduite si elle est plus
 * large que la zone ; chaque morceau garde sa couleur (chanté, à chanter…).
 * @param {CanvasRenderingContext2D} ctx
 * @param {ScenePrimitive & { kind: 'lyric' }} primitive
 */
function drawLyricPrimitive(ctx, primitive) {
  const text = primitive.parts.map((part) => part.text).join('');
  let size = primitive.size;
  ctx.font = textMetrics({ ...primitive, size }).font;
  const width = ctx.measureText(text).width;
  if (width > primitive.w) size = Math.max(1, Math.trunc((size * primitive.w) / width));
  const { font, pixelSize, ascent } = textMetrics({ ...primitive, size });
  ctx.font = font;
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'left';
  let x = primitive.x + (primitive.w - ctx.measureText(text).width) / 2;
  const baseline = primitive.y + (primitive.h - size) / 2 + ascent;
  for (const part of primitive.parts) {
    writeText(
      ctx,
      /** @type {any} */ ({
        text: part.text,
        color: part.color,
        font: primitive.font,
        style: primitive.style,
        alpha: 1,
      }),
      x,
      baseline,
      pixelSize,
    );
    x += ctx.measureText(part.text).width;
  }
}

/**
 * Rectangle de couleur unie (voile d'un popup).
 * @param {CanvasRenderingContext2D} ctx
 * @param {ScenePrimitive & { kind: 'rect' }} primitive
 */
function drawRectPrimitive(ctx, primitive) {
  const [r, g, b] = primitive.color.map((c) => Math.round(c * 255));
  ctx.fillStyle = `rgb(${r} ${g} ${b} / ${primitive.alpha})`;
  ctx.fillRect(primitive.x, primitive.y, primitive.w, primitive.h);
}

/** Textes du popup Aide : police 0, gras (style 1), blancs. */
const HELP_TEXT = Object.freeze({ font: 0, style: 1 });

/**
 * Popup Aide (TScreenPopupHelp.Draw) : fond gris à 80 %, tableau mis en page comme le jeu
 * (helpLayout.js), limité au cadre (pas de défilement : le début de l'aide), et la barre de
 * défilement quand l'aide est plus haute que le cadre.
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} scale
 * @param {ScenePrimitive & { kind: 'help' }} primitive
 */
function drawHelpPrimitive(ctx, scale, primitive) {
  const measure = (/** @type {string} */ text, /** @type {number} */ size) => {
    ctx.font = textMetrics(/** @type {any} */ ({ ...HELP_TEXT, size })).font;
    return ctx.measureText(text).width;
  };
  const { rows, maxHigh } = layoutHelp(primitive.title, primitive.entry, measure);
  const { left, right, top, bottom } = HELP_BOX;
  const height = bottom - top;
  const scrolls = maxHigh > height;
  const margin = scrolls ? 20 : 5;
  ctx.fillStyle = 'rgb(51 51 51 / 0.8)';
  ctx.fillRect(left - 5, top - 5, right + margin - left + 5, height + 10);

  ctx.save();
  ctx.beginPath();
  ctx.rect(left - 1, top - 1, right - left + 2, height + 2);
  ctx.clip();
  ctx.strokeStyle = 'rgb(255 255 255)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  for (const row of rows) {
    for (const line of row.lines) {
      ctx.moveTo(line.fX, line.fY);
      ctx.lineTo(line.tX, line.tY);
    }
  }
  ctx.stroke();
  for (const row of rows) {
    for (const text of row.texts) {
      drawTextLine(ctx, scale, {
        kind: 'text',
        ...HELP_TEXT,
        text: text.text,
        x: text.x,
        y: text.y,
        size: text.size,
        align: 0,
        color: [1, 1, 1],
        alpha: 1,
        reflection: null,
        section: null,
        colorName: '',
      });
    }
  }
  ctx.restore();

  if (scrolls) {
    // DrawScroll : cadre blanc, curseur en haut (position 0), long de cadre / aide.
    const x = right + 5;
    ctx.lineWidth = 1;
    ctx.strokeStyle = 'rgb(255 255 255)';
    ctx.strokeRect(x, top, 10, height);
    ctx.fillStyle = 'rgb(255 255 255)';
    ctx.fillRect(x, top, 10, (height * height) / maxHigh);
  }
}

/** Attend que la police du jeu soit chargée (sinon le premier dessin utiliserait une autre). */
async function fontsReady() {
  await Promise.all([
    document.fonts.load(`400 16px ${FONT_FAMILY}`),
    document.fonts.load(`700 16px ${FONT_FAMILY}`),
  ]);
}

/** Opacité d'un élément masqué dessiné par l'éditeur. */
const HIDDEN_ALPHA = 0.35;

/**
 * Pointillés autour d'un élément masqué.
 * @param {CanvasRenderingContext2D} ctx  Déjà à l'échelle de l'écran USDX.
 * @param {number} scale
 * @param {{ x: number, y: number, w: number, h: number }} box
 */
function outlineHidden(ctx, scale, box) {
  ctx.save();
  ctx.lineWidth = 1.5 / scale;
  ctx.setLineDash([6 / scale, 4 / scale]);
  ctx.strokeStyle = 'rgb(255 255 255 / 0.8)';
  ctx.strokeRect(box.x, box.y, box.w, box.h);
  ctx.restore();
}

/**
 * Dessine les primitives par-dessus le contenu actuel du canvas.
 * Les images sont chargées avant de commencer, pour dessiner dans l'ordre exact du jeu.
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} scale  Facteur USDX → canvas (1,28).
 * @param {ScenePrimitive[]} primitives
 * @param {() => boolean} isCurrent  false : un dessin plus récent a été demandé, abandonner.
 * @returns {Promise<HitBox[]>} Zones des textes modifiables (section du thème), dans l'ordre
 *   de dessin : la dernière est au-dessus.
 */
export async function drawScene(ctx, scale, primitives, isCurrent) {
  await fontsReady();
  await loadFonts(
    primitives.flatMap((p) =>
      p.kind === 'text' || p.kind === 'lyric'
        ? [{ font: p.font, style: p.style }]
        : p.kind === 'help'
          ? [HELP_TEXT]
          : [],
    ),
  );
  const urls = primitives.flatMap((p) => (p.kind === 'image' && p.url ? [p.url] : []));
  await Promise.all(urls.map((url) => loadImage(url).catch(() => null)));
  /** @type {HitBox[]} */
  const hits = [];
  if (!isCurrent()) return hits;
  ctx.save();
  ctx.scale(scale, scale);
  for (const primitive of primitives) {
    // Élément masqué dans le jeu : estompé, entouré de pointillés.
    if (primitive.hidden) {
      ctx.save();
      ctx.globalAlpha *= HIDDEN_ALPHA;
    }
    try {
      if (primitive.kind === 'image') {
        // Bouton ou image fixe : zone cliquable même si son image est introuvable (non dessinée).
        if (primitive.editable) {
          const { x, y, w, h } = primitive;
          hits.push({ section: primitive.editable.section, x, y, w, h });
        }
        if (primitive.url)
          await drawImagePrimitive(ctx, scale, { ...primitive, url: primitive.url });
      } else if (primitive.kind === 'rect') drawRectPrimitive(ctx, primitive);
      else if (primitive.kind === 'lyric') drawLyricPrimitive(ctx, primitive);
      else if (primitive.kind === 'help') drawHelpPrimitive(ctx, scale, primitive);
      else {
        const box = drawTextPrimitive(ctx, scale, primitive);
        if (primitive.section) hits.push({ section: primitive.section, ...box });
      }
    } catch (error) {
      console.error(error);
    }
    if (primitive.hidden) {
      ctx.restore();
      const box = hits.at(-1);
      if (box) outlineHidden(ctx, scale, box);
    }
  }
  ctx.restore();
  return hits;
}
