// @ts-check
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  buildColorTable,
  colorSqrt,
  gamePlayerColor,
  systemColor,
  toBytes,
} from '../../src/parsers/colorTable.js';
import { parseIni } from '../../src/parsers/iniFile.js';
import { skinColorIndex } from '../../src/parsers/skinFile.js';
import { loadIniFixture } from '../helpers/fixtures.js';

/**
 * @param {Map<string, import('../../src/parsers/colorTable.js').Rgb>} colors
 * @param {string} name
 */
const bytesOf = (colors, name) => {
  const color = colors.get(name);
  assert.ok(color, `couleur absente : ${name}`);
  return toBytes(color);
};

describe('systemColor / colorSqrt', () => {
  it('reprend les teintes de GetSystemColor', () => {
    assert.deepEqual(toBytes(systemColor(skinColorIndex('Blue'))), [71, 175, 247]);
    assert.deepEqual(toBytes(systemColor(skinColorIndex('Brown'))), [192, 127, 31]);
    assert.deepEqual(toBytes(systemColor(99)), [71, 175, 247]);
  });

  it('éclaircit par racine carrée (Brown → or)', () => {
    const light = colorSqrt(systemColor(skinColorIndex('Brown')));
    assert.deepEqual(toBytes(light), [221, 180, 89]);
    assert.deepEqual(toBytes(colorSqrt(light)), [238, 214, 151]);
  });
});

describe('buildColorTable', () => {
  it('lit [Colors] et ajoute les trois couleurs de la teinte', async () => {
    const { colors, warnings } = buildColorTable(
      await loadIniFixture('themes/Modern.ini'),
      skinColorIndex('Blue'),
    );
    assert.deepEqual(warnings, []);
    assert.deepEqual(bytesOf(colors, 'Gold'), [255, 223, 31]);
    assert.deepEqual(bytesOf(colors, 'ColorDark'), [71, 175, 247]);
    assert.deepEqual(bytesOf(colors, 'ColorLight'), [135, 211, 251]);
    assert.ok(colors.has('ColorLightest'));
  });

  it('noms sensibles à la casse', async () => {
    const { colors } = buildColorTable(await loadIniFixture('themes/Modern.ini'), 0);
    assert.equal(colors.has('white'), false);
    assert.equal(colors.has('White'), true);
  });

  it('[Colors] ne peut pas remplacer ColorLight (la teinte gagne)', async () => {
    const { colors } = buildColorTable(
      await loadIniFixture('themes/NouvelAn.ini'),
      skinColorIndex('Brown'),
    );
    assert.deepEqual(bytesOf(colors, 'ColorLight'), [221, 180, 89]);
    assert.deepEqual(bytesOf(colors, 'NA_Principal'), [212, 175, 55]);
  });

  it('signale et ignore une valeur invalide', async () => {
    const { colors, warnings } = buildColorTable(await loadIniFixture('themes/NouvelAn.ini'), 0);
    assert.equal(colors.has('Cassée'), false);
    assert.deepEqual(warnings, [
      {
        code: 'INVALID_COLOR',
        message: 'Invalid color value',
        params: { color: 'Cassée', value: '300 0 0' },
      },
    ]);
  });

  it('sans section [Colors] : couleurs de la teinte, puis celles des joueurs', () => {
    const { colors } = buildColorTable(parseIni('[Theme]'), 0);
    const players = [1, 2, 3, 4, 5, 6].flatMap((p) => [`P${p}Dark`, `P${p}Light`, `P${p}Lightest`]);
    assert.deepEqual([...colors.keys()], ['ColorDark', 'ColorLight', 'ColorLightest', ...players]);
    // Joueur 1 : bleu par défaut ; Lightest = racine carrée de Light.
    assert.deepEqual(toBytes(colors.get('P1Dark') ?? { r: 0, g: 0, b: 0 }), [5, 153, 204]);
    assert.deepEqual(toBytes(colors.get('P1Lightest') ?? { r: 0, g: 0, b: 0 }), [192, 234, 247]);
  });
});

describe('gamePlayerColor', () => {
  it('couleurs GetPlayerColor / GetPlayerLightColor du jeu, index 1 à 16', () => {
    assert.deepEqual(gamePlayerColor(2), [230 / 255, 0, 0]);
    assert.deepEqual(gamePlayerColor(2, true), [245 / 255, 162 / 255, 162 / 255]);
    assert.deepEqual(gamePlayerColor(16), [160 / 255, 210 / 255, 0]);
    // Autre index : bleu, comme le jeu.
    assert.deepEqual(gamePlayerColor(99), [5 / 255, 153 / 255, 204 / 255]);
  });
});
