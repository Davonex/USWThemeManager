// @ts-check
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  decodeIniBuffer,
  hasSection,
  parseIni,
  readString,
  sectionEntries,
} from '../../src/parsers/iniFile.js';

describe('decodeIniBuffer', () => {
  it('lit l’UTF-8 avec ou sans BOM', () => {
    const text = 'Nom = Fête';
    const utf8 = new TextEncoder().encode(text);
    assert.equal(decodeIniBuffer(utf8), text);
    assert.equal(decodeIniBuffer(new Uint8Array([0xef, 0xbb, 0xbf, ...utf8])), text);
  });

  it('se replie sur Windows-1252 si le fichier n’est pas en UTF-8', () => {
    // « Fête » en ANSI : ê = 0xEA
    const ansi = new Uint8Array([0x46, 0xea, 0x74, 0x65]);
    assert.equal(decodeIniBuffer(ansi), 'Fête');
  });
});

describe('parseIni', () => {
  const ini = parseIni(
    [
      '; commentaire',
      '# autre commentaire',
      'Avant = ignorée (hors section)',
      '[Theme]',
      'Name = Modern  ',
      '  Creator=Equipe ; pas un commentaire',
      '/**',
      ' * ligne sans signe égal',
      '[theme]',
      'NAME = doublon',
      'DefaultSkin = Blue',
      '[Vide]',
    ].join('\r\n'),
  );

  it('ignore les commentaires, les lignes sans « = » et ce qui précède la 1re section', () => {
    assert.deepEqual(
      sectionEntries(ini, 'Theme').map((entry) => entry.key),
      ['Name', 'Creator', 'DefaultSkin'],
    );
  });

  it('ignore la casse des sections et des clés', () => {
    assert.ok(hasSection(ini, 'THEME'));
    assert.equal(readString(ini, 'theme', 'name'), 'Modern');
  });

  it('garde la première valeur d’une clé répétée et fusionne les sections répétées', () => {
    assert.equal(readString(ini, 'Theme', 'Name'), 'Modern');
    assert.equal(readString(ini, 'Theme', 'DefaultSkin'), 'Blue');
  });

  it('ne coupe pas la valeur au « ; »', () => {
    assert.equal(readString(ini, 'Theme', 'Creator'), 'Equipe ; pas un commentaire');
  });

  it('renvoie une chaîne vide pour une section ou une clé absente', () => {
    assert.ok(hasSection(ini, 'Vide'));
    assert.equal(readString(ini, 'Vide', 'X'), '');
    assert.equal(readString(ini, 'Absente', 'X'), '');
    assert.deepEqual(sectionEntries(ini, 'Absente'), []);
  });
});
