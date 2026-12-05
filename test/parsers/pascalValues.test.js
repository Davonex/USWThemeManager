// @ts-check
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { toBoolean, toFloat, toInteger } from '../../src/parsers/pascalValues.js';

describe('pascalValues', () => {
  it('toInteger : entier valide, sinon valeur par défaut', () => {
    assert.equal(toInteger(' 95 ', 0), 95);
    assert.equal(toInteger('-12', 0), -12);
    assert.equal(toInteger('12.5', 7), 7);
    assert.equal(toInteger('abc', 7), 7);
  });

  it('toFloat : point décimal uniquement', () => {
    assert.equal(toFloat('0.4', 0), 0.4);
    assert.equal(toFloat('.5', 0), 0.5);
    assert.equal(toFloat('15', 0), 15);
    assert.equal(toFloat('0,4', 1), 1);
  });

  it('toBoolean : true/false ou entier', () => {
    assert.equal(toBoolean('1', false), true);
    assert.equal(toBoolean('0', true), false);
    assert.equal(toBoolean('TRUE', false), true);
    assert.equal(toBoolean('False', true), false);
    assert.equal(toBoolean('2', false), true);
    assert.equal(toBoolean('oui', true), true);
  });
});
