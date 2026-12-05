// @ts-check
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { parseIni } from '../../src/parsers/iniFile.js';
import { parseSkin, skinColorIndex, textureFile } from '../../src/parsers/skinFile.js';
import { loadIniFixture } from '../helpers/fixtures.js';

describe('parseSkin', () => {
  it('lit l’en-tête et les textures (blocs /** */ ignorés)', async () => {
    const skin = parseSkin(await loadIniFixture('themes/Modern/Blue.ini'));
    assert.equal(skin.theme, 'Modern');
    assert.equal(skin.name, 'Blue');
    assert.equal(skin.defaultColor, 0);
    assert.deepEqual(
      skin.textures.map((texture) => texture.name),
      ['Button', 'MainBG', 'LoadingBG', 'Joker', 'Empty', 'ButtonFade', 'MainIcon', 'Leiste1'],
    );
  });

  it('textureFile : nom exact, sensible à la casse ; vide ou absent = null', async () => {
    const skin = parseSkin(await loadIniFixture('themes/Modern/Blue.ini'));
    assert.equal(textureFile(skin, 'MainBG'), '[bg-main]blue.jpg');
    assert.equal(textureFile(skin, 'Joker'), '[party]Joker.png');
    assert.equal(textureFile(skin, 'mainbg'), null);
    assert.equal(textureFile(skin, 'Empty'), null);
    assert.equal(textureFile(skin, 'Inconnue'), null);
  });

  it('textureFile : clé répétée, la première valeur gagne', () => {
    const skin = parseSkin(parseIni('[Textures]\nMainBG = a.jpg\nMainBG = b.jpg'));
    assert.equal(textureFile(skin, 'MainBG'), 'a.jpg');
  });
});

describe('skinColorIndex', () => {
  it('trouve la teinte sans tenir compte de la casse, Blue par défaut', () => {
    assert.equal(skinColorIndex('brown'), 7);
    assert.equal(skinColorIndex(' Black '), 8);
    assert.equal(skinColorIndex(''), 0);
    assert.equal(skinColorIndex('Champagne'), 0);
  });
});
