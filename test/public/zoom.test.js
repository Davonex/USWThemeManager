// @ts-check
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  anchoredScroll,
  fitZoom,
  isClickMove,
  stepZoom,
  usdxFromClient,
} from '../../public/js/zoom.js';

describe('zoom', () => {
  it('paliers', () => {
    assert.equal(stepZoom(1, 1), 1.25);
    assert.equal(stepZoom(1, -1), 0.75);
    assert.equal(stepZoom(4, 1), 4);
    assert.equal(stepZoom(0.25, -1), 0.25);
    assert.equal(stepZoom(0.9, 1), 1);
    assert.equal(stepZoom(0.9, -1), 0.75);
  });

  it('ajuster', () => {
    assert.equal(fitZoom(1024, 768), 1);
    assert.equal(fitZoom(2048, 768), 1);
    assert.equal(fitZoom(512, 2000), 0.5);
    assert.equal(fitZoom(100, 100), 0.25);
    assert.equal(fitZoom(10000, 10000), 4);
  });

  it('le point sous la souris reste fixe', () => {
    // Cadre à 0, 1024 px ; souris à 512 px ; zoom × 2 → le même point est à 1024 px.
    assert.equal(
      anchoredScroll({ scroll: 0, offset: 0, pointer: 512, oldSize: 1024, newSize: 2048 }),
      512,
    );
  });

  it('coordonnées du thème quel que soit le zoom', () => {
    assert.deepEqual(usdxFromClient(612, 500, { left: 100, top: 100, width: 1024, height: 768 }), {
      x: 400,
      y: 312.5,
    });
    assert.deepEqual(usdxFromClient(300, 300, { left: 100, top: 100, width: 512, height: 384 }), {
      x: 312.5,
      y: 312.5,
    });
  });
  it('un clic tremblé reste un clic, quel que soit le zoom (mesuré en pixels écran)', () => {
    assert.equal(isClickMove(1, 1), true);
    assert.equal(isClickMove(0, 2), true);
    assert.equal(isClickMove(3, 0), false);
    assert.equal(isClickMove(-2, -2), false);
  });
});
