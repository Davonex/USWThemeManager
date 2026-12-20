// @ts-check
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  browserStorage,
  DEFAULT_TEXT_SIZE,
  GRID_DEFAULTS,
  isTextSize,
  normalizeGridSettings,
  readGridSettings,
  readTextSize,
  TEXT_SIZES,
  writeGridSettings,
  writeTextSize,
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

describe('taille du texte', () => {
  /** @param {string | null} value */
  const storageWith = (value) => ({ getItem: () => value, setItem: () => {} });

  it('taille mémorisée, sinon « small » (absente, inconnue, stockage en erreur)', () => {
    assert.equal(readTextSize(storageWith('large')), 'large');
    assert.equal(readTextSize(storageWith(null)), DEFAULT_TEXT_SIZE);
    assert.equal(readTextSize(storageWith('toString')), 'small');
    const broken = {
      getItem: () => {
        throw new Error('bloqué');
      },
    };
    assert.equal(readTextSize(broken), 'small');
  });

  it('écriture puis relecture ; facteurs croissants, « small » = taille d’origine', () => {
    /** @type {Map<string, string>} */
    const values = new Map();
    const storage = {
      getItem: (/** @type {string} */ key) => values.get(key) ?? null,
      setItem: (/** @type {string} */ key, /** @type {string} */ value) => values.set(key, value),
    };
    writeTextSize(storage, 'xlarge');
    assert.equal(readTextSize(storage), 'xlarge');
    assert.equal(TEXT_SIZES.small, 0.625);
    const factors = Object.values(TEXT_SIZES);
    assert.deepEqual(
      [...factors].sort((a, b) => a - b),
      factors,
    );
    assert.ok(isTextSize('medium'));
    assert.equal(isTextSize('huge'), false);
  });
});
