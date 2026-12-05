// @ts-check
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { hsvToRgb, hueOf, processPixels } from '../../public/js/texturePixels.js';

/** @param {number[]} values */
const pixels = (values) => new Uint8ClampedArray(values);

describe('texturePixels', () => {
  it('hueOf / hsvToRgb : aller-retour', () => {
    assert.equal(hueOf(255, 0, 0), 0);
    assert.equal(hueOf(0, 255, 0), 2);
    assert.equal(hueOf(0, 0, 255), 4);
    assert.deepEqual(hsvToRgb(hueOf(212, 175, 55), 1, 1), [255, 195, 0]);
  });

  it('transparent : multiplie par la couleur, garde l’alpha', () => {
    const data = pixels([200, 100, 50, 128]);
    processPixels(data, 'transparent', [0.5, 1, 0]);
    assert.deepEqual([...data], [100, 100, 0, 128]);
  });

  it('plain : rend les pixels opaques', () => {
    const data = pixels([10, 20, 30, 0]);
    processPixels(data, 'plain', [1, 1, 1]);
    assert.deepEqual([...data], [10, 20, 30, 255]);
  });

  it('colorized : nouvelle teinte, saturation et luminosité conservées', () => {
    const data = pixels([255, 255, 255, 200, 255, 0, 0, 255, 0, 0, 0, 255]);
    processPixels(data, 'colorized', [0, 0, 1]);
    // blanc (saturation 0) reste blanc ; rouge pur devient bleu pur ; noir reste noir
    assert.deepEqual([...data], [255, 255, 255, 200, 0, 0, 255, 255, 0, 0, 0, 255]);
  });

  it('colorized avec une couleur grise : niveaux de gris', () => {
    const data = pixels([255, 0, 0, 255]);
    processPixels(data, 'colorized', [1, 1, 1]);
    assert.deepEqual([...data], [76, 76, 76, 255]);
  });
});
