// @ts-check
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { formatDelphi } from '../../src/utils/delphiFormat.js';

describe('formatDelphi', () => {
  it('index et type', () => {
    assert.equal(formatDelphi('%0:s - %1:d', ['Anna', 7420]), 'Anna - 7420');
  });

  it('zéros à gauche', () => {
    assert.equal(formatDelphi('%0:.2d/%1:.2d/%2:d', [1, 1, 2026]), '01/01/2026');
  });

  it('sans index : rang suivant', () => {
    assert.equal(formatDelphi('%s%.2d', ['-', 5]), '-05');
  });

  it('argument manquant : format laissé tel quel', () => {
    assert.equal(formatDelphi('%3:s', ['a']), '%3:s');
  });

  it('%% donne %', () => {
    assert.equal(formatDelphi('100%% de %0:s', ['Anna']), '100% de Anna');
  });
});
