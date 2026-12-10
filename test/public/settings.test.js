// @ts-check
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  browserStorage,
  GRID_DEFAULTS,
  normalizeGridSettings,
  readGridSettings,
  writeGridSettings,
} from '../../public/js/settings.js';

describe('réglages de la grille', () => {
  it('défauts et valeurs corrompues', () => {
    assert.deepEqual(normalizeGridSettings(undefined), GRID_DEFAULTS);
    assert.deepEqual(
      normalizeGridSettings({ show: 'oui', step: 1, color: 'rouge' }),
      GRID_DEFAULTS,
    );
    assert.deepEqual(
      normalizeGridSettings({ show: false, snap: false, step: 25, color: '#112233' }),
      { show: false, snap: false, step: 25, color: '#112233' },
    );
    assert.equal(normalizeGridSettings({ step: 101 }).step, 10);
    assert.equal(normalizeGridSettings({ step: 7.5 }).step, 10);
    assert.deepEqual(readGridSettings({ getItem: () => '{pas du json' }), GRID_DEFAULTS);
    assert.deepEqual(readGridSettings({ getItem: () => null }), GRID_DEFAULTS);
  });

  it('écriture puis relecture ; stockage indisponible sans erreur', () => {
    /** @type {Record<string, string>} */
    const data = {};
    const storage = {
      getItem: (/** @type {string} */ key) => data[key] ?? null,
      setItem: (/** @type {string} */ key, /** @type {string} */ value) => {
        data[key] = value;
      },
    };
    const settings = { show: true, snap: false, step: 20, color: '#abcdef' };
    writeGridSettings(storage, settings);
    assert.deepEqual(readGridSettings(storage), settings);
    assert.doesNotThrow(() =>
      writeGridSettings(
        {
          setItem: () => {
            throw new Error('plein');
          },
        },
        settings,
      ),
    );
  });
  it('stockage bloqué par le navigateur : aucune erreur, réglages par défaut', () => {
    const storage = browserStorage(() => {
      throw new Error('SecurityError');
    });
    assert.deepEqual(readGridSettings(storage), GRID_DEFAULTS);
    assert.doesNotThrow(() => writeGridSettings(storage, { ...GRID_DEFAULTS }));
  });
});
