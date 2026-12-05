// @ts-check
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { parseFontNames } from '../../src/parsers/fontsFile.js';
import { parseIni } from '../../src/parsers/iniFile.js';

describe('parseFontNames', () => {
  it('noms des sections [Font_…] dans l’ordre, nom de section si `Name` manque', () => {
    const ini = parseIni(
      [
        '; commentaire',
        '[Font_NotoSans]',
        'Name=Noto Sans',
        '[Font_FreeSans]',
        'Name=Free Sans',
        '[Autre]',
        'Name=Ignorée',
        '[Font_DejaVu]',
      ].join('\n'),
    );
    assert.deepEqual(parseFontNames(ini), ['Noto Sans', 'Free Sans', 'DejaVu']);
  });
});
