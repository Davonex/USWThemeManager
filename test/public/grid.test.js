// @ts-check
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { gridPlan, snap, snapDrag } from '../../public/js/grid.js';

describe('grille', () => {
  it('magnétisme', () => {
    assert.equal(snapDrag({ origin: 100, delta: 13, base: 0, step: 10, enabled: true }), 110);
    assert.equal(snapDrag({ origin: 100, delta: 13, base: 0, step: 10, enabled: false }), 113);
    // Texte de bouton : bouton à x = 47, texte à +20 → absolu 67 + 6 = 73 → 70 → écrit 23.
    assert.equal(snapDrag({ origin: 20, delta: 6, base: 47, step: 10, enabled: true }), 23);
    assert.equal(snap(-4, 10), 0);
    assert.equal(snap(15, 10), 20);
  });

  it('plan de la grille selon le zoom', () => {
    assert.deepEqual(gridPlan(10, 1.28), { step: 10, majorOnly: false, hidden: false });
    assert.deepEqual(gridPlan(10, 0.32), { step: 10, majorOnly: true, hidden: false });
    assert.deepEqual(gridPlan(2, 0.32), { step: 2, majorOnly: true, hidden: true });
  });
});
