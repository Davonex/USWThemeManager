// @ts-check
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { summarizeTypography } from '../../public/js/typographyInfo.js';

/** @param {number} size @param {number} [style] @param {number} [font] */
const text = (size, style = 0, font = 0) =>
  /** @type {import('../../public/js/api.js').ScenePrimitive} */ ({
    kind: 'text',
    text: 'x',
    x: 0,
    y: 0,
    size,
    font,
    style,
    align: 0,
    color: [1, 1, 1],
    alpha: 1,
    reflection: null,
  });

describe('summarizeTypography', () => {
  it('regroupe par police et style, tailles distinctes décroissantes, ignore les images', () => {
    const image = /** @type {any} */ ({ kind: 'image' });
    assert.deepEqual(summarizeTypography([text(24), image, text(54), text(24), text(30, 1)]), [
      { font: 0, style: 0, sizes: [54, 24] },
      { font: 0, style: 1, sizes: [30] },
    ]);
  });

  it('aucun texte : liste vide', () => {
    assert.deepEqual(summarizeTypography([]), []);
  });
});
