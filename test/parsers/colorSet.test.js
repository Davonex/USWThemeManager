// @ts-check
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  colorSignature,
  formatColorSet,
  isColorName,
  parseColorSet,
} from '../../src/parsers/colorSet.js';
import { parseIni } from '../../src/parsers/iniFile.js';

describe('colorSignature', () => {
  it('noms absents de la base + noms de la base dont la valeur change', () => {
    const base = parseIni('[Colors]\nWhite = 255 255 255\nGold = 255 223 31\n');
    const theme = parseIni(
      '[Colors]\nwhite = 250 250 250\nGold = 255 223 31\nNA_Principal = 212 175 55\n',
    );
    assert.deepEqual(colorSignature(theme, base).colors, {
      white: [250, 250, 250],
      NA_Principal: [212, 175, 55],
    });
  });

  it('sans thème de base : toutes les couleurs ; sans [Colors] : aucune', () => {
    const modern = parseIni('[Colors]\nWhite = 255 255 255\n');
    assert.deepEqual(colorSignature(modern, null).colors, { White: [255, 255, 255] });
    assert.deepEqual(colorSignature(parseIni('[Theme]\nName = X\n'), modern).colors, {});
  });
});

describe('fichier de jeu de couleurs', () => {
  it('couleurs calculées, noms accentués et valeurs invalides : ignorés avec avertissement', () => {
    const { colors, warnings } = parseColorSet(
      '﻿[Colors]\r\nColorLight = 1 2 3\r\nCassée = 1 2 3\r\nRouge = 300 0 0\r\nOr = 255 215 0\r\n',
    );
    assert.deepEqual(colors, { Or: [255, 215, 0] });
    assert.equal(warnings.length, 3);
  });

  it('fichier sans [Colors] : jeu vide et avertissement', () => {
    const { colors, warnings } = parseColorSet('Or = 1 2 3');
    assert.deepEqual(colors, {});
    assert.equal(warnings.length, 1);
  });

  it('formatColorSet puis parseColorSet : mêmes couleurs', () => {
    /** @type {import('../../src/parsers/colorSet.js').ColorSet} */
    const colors = { NA_Fonce: [15, 25, 60], White: [255, 255, 255] };
    assert.equal(
      formatColorSet(colors),
      '[Colors]\r\nNA_Fonce = 15 25 60\r\nWhite = 255 255 255\r\n',
    );
    assert.deepEqual(parseColorSet(formatColorSet(colors)).colors, colors);
  });

  it('isColorName : motif USDX, couleurs calculées refusées (casse ignorée)', () => {
    assert.equal(isColorName('NA_Principal'), true);
    assert.equal(isColorName('colordark'), false);
    assert.equal(isColorName('P3Lightest'), false);
    assert.equal(isColorName('Cassée'), false);
    assert.equal(isColorName(''), false);
  });
});
