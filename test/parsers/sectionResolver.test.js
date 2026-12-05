// @ts-check
import assert from 'node:assert/strict';
import { before, describe, it } from 'node:test';
import { parseIni } from '../../src/parsers/iniFile.js';
import {
  createSectionResolver,
  MAX_INHERITANCE,
  readInherited,
  readInheritedBoolean,
  readInheritedFloat,
  readInheritedInteger,
} from '../../src/parsers/sectionResolver.js';
import { loadIniFixture } from '../helpers/fixtures.js';

/** @typedef {import('../../src/parsers/iniFile.js').IniFile} IniFile */

describe('sectionResolver — thème seul (Modern)', () => {
  /** @type {IniFile} */
  let modern;
  before(async () => {
    modern = await loadIniFixture('themes/Modern.ini');
  });

  it('suit la chaîne Inherits sur plusieurs niveaux', () => {
    const resolver = createSectionResolver(modern, null);
    const list = resolver.sectionList('MainButtonMulti');
    assert.deepEqual(
      list.map((ref) => ref.name),
      ['MainButtonMulti', 'MainButtonSolo', 'DefaultFadeButton'],
    );
    assert.equal(readInheritedInteger(list, 'X', 0), 250);
    assert.equal(readInheritedInteger(list, 'Y', 0), 270);
    assert.equal(readInherited(list, 'Tex'), 'Button');
    assert.equal(readInheritedBoolean(list, 'Reflection', false), true);
    assert.equal(readInheritedFloat(list, 'ReflectionSpacing', 0), 15);
    assert.equal(readInheritedFloat(list, 'Z', 0.5), 0.5);
  });

  it('section absente : liste vide et valeurs par défaut', () => {
    const resolver = createSectionResolver(modern, null);
    const list = resolver.sectionList('Absente');
    assert.deepEqual(list, []);
    assert.equal(readInheritedInteger(list, 'X', 12), 12);
    assert.deepEqual(resolver.sectionState('Absente'), { exists: false, isEnabled: false });
  });

  it('s’arrête à MAX_INHERITANCE sections (boucle Inherits)', () => {
    const looping = parseIni('[A]\nInherits = B\n[B]\nInherits = A');
    const list = createSectionResolver(looping, null).sectionList('A');
    assert.equal(list.length, MAX_INHERITANCE);
  });
});

describe('sectionResolver — thème dérivé (NouvelAn → Modern)', () => {
  /** @type {ReturnType<typeof createSectionResolver>} */
  let resolver;
  before(async () => {
    resolver = createSectionResolver(
      await loadIniFixture('themes/NouvelAn.ini'),
      await loadIniFixture('themes/Modern.ini'),
    );
  });

  it('une section redéfinie remplace celle du BaseTheme et hérite de lui', () => {
    const list = resolver.sectionList('MainButtonSolo');
    assert.equal(readInherited(list, 'Color'), 'NA_Principal');
    assert.equal(readInherited(list, 'DColor'), 'ColorDark');
    assert.equal(readInheritedInteger(list, 'W', 0), 150);
  });

  it('une section non redéfinie vient du BaseTheme', () => {
    const list = resolver.sectionList('MainText1');
    assert.equal(readInherited(list, 'Text'), 'SING_MENU');
  });

  it('une section héritée d’une redéfinie utilise la version du thème dérivé', () => {
    const list = resolver.sectionList('MainButtonMulti');
    assert.equal(readInherited(list, 'Color'), 'NA_Principal');
    assert.equal(readInheritedInteger(list, 'X', 0), 250);
  });

  it('reproduit USDX : une nouvelle section ne trouve pas un parent du BaseTheme', () => {
    const list = resolver.sectionList('MainButtonParty');
    assert.deepEqual(
      list.map((ref) => ref.name),
      ['MainButtonParty'],
    );
    assert.equal(readInherited(list, 'Tex'), '');
    assert.deepEqual(resolver.warnings.at(-1), {
      code: 'INHERITED_SECTION_NOT_FOUND',
      message: 'Inherited section not found',
      params: { section: 'MainButtonParty', parent: 'DefaultFadeButton' },
    });
  });

  it('Enabled = 0 désactive une section', () => {
    assert.deepEqual(resolver.sectionState('MainText2'), { exists: true, isEnabled: false });
    assert.deepEqual(resolver.sectionState('MainText1'), { exists: true, isEnabled: true });
  });

  it('fileFor : [Colors] du thème dérivé s’il en a, sinon celle du BaseTheme', async () => {
    const nouvelAn = await loadIniFixture('themes/NouvelAn.ini');
    const modern = await loadIniFixture('themes/Modern.ini');
    assert.equal(createSectionResolver(nouvelAn, modern).fileFor('Colors'), nouvelAn);
    const sansCouleurs = parseIni('[Theme]\nBaseTheme = Modern');
    assert.equal(createSectionResolver(sansCouleurs, modern).fileFor('Colors'), modern);
  });
});
