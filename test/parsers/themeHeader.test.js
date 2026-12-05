// @ts-check
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { parseIni } from '../../src/parsers/iniFile.js';
import { parseThemeHeader } from '../../src/parsers/themeHeader.js';
import { loadIniFixture } from '../helpers/fixtures.js';

describe('parseThemeHeader', () => {
  it('lit un thème complet', async () => {
    const header = parseThemeHeader(await loadIniFixture('themes/NouvelAn.ini'), 'NouvelAn.ini');
    assert.deepEqual(header, {
      name: 'NouvelAn',
      baseTheme: 'Modern',
      creator: 'Didier MATHIEU',
      defaultSkin: '2026',
      version: 'USD 110',
      isVersionSupported: true,
    });
  });

  it('valeurs par défaut tirées du nom de fichier', () => {
    const header = parseThemeHeader(parseIni('[Theme]\nUS_Version = usd 110'), 'Fete.ini');
    assert.equal(header.name, 'Fete');
    assert.equal(header.defaultSkin, 'Fete');
    assert.equal(header.creator, 'Unknown');
    assert.equal(header.baseTheme, null);
    assert.equal(header.isVersionSupported, true);
  });

  it('signale une version absente ou différente (thème ignoré par USDX)', () => {
    assert.equal(parseThemeHeader(parseIni('[Theme]'), 'A.ini').isVersionSupported, false);
    const old = parseThemeHeader(parseIni('[Theme]\nUS_Version = USD 100'), 'A.ini');
    assert.equal(old.isVersionSupported, false);
    assert.equal(old.version, 'USD 100');
  });
});
