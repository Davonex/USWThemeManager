// @ts-check
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { colorChanges, toColorEdits } from '../../public/js/colorSets.js';

describe('différences de couleurs (par nom)', () => {
  it('par nom, casse du thème gardée, identiques exclues, nouvelles à la fin', () => {
    /** @type {Record<string, [number, number, number]>} */
    const current = { White: [255, 255, 255], Gold: [255, 223, 31] };
    /** @type {Record<string, [number, number, number]>} */
    const source = { white: [250, 250, 250], Gold: [255, 223, 31], NA_Bleu: [0, 0, 200] };
    assert.deepEqual(colorChanges(current, source), [
      { name: 'White', from: [255, 255, 255], to: [250, 250, 250] },
      { name: 'NA_Bleu', from: null, to: [0, 0, 200] },
    ]);
  });

  it('aucune différence : liste vide', () => {
    assert.deepEqual(colorChanges({ Or: [1, 2, 3] }, { or: [1, 2, 3] }), []);
  });

  it('toColorEdits : valeurs « R V B » pour la section [Colors]', () => {
    assert.deepEqual(
      toColorEdits([
        { name: 'White', from: [255, 255, 255], to: [250, 250, 250] },
        { name: 'NA_Bleu', from: null, to: [0, 0, 200] },
      ]),
      { White: '250 250 250', NA_Bleu: '0 0 200' },
    );
  });
});
