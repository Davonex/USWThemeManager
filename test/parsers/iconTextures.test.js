// @ts-check
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { listIcons } from '../../src/parsers/iconTextures.js';
import { parseIni } from '../../src/parsers/iniFile.js';
import { parseSkin } from '../../src/parsers/skinFile.js';

// Extrait de Modern : l'icône Fête est partagée par [DefaultPartyIcon].
const BASE = `[DefaultPartyIcon]
Tex = PartyIcon
X = 10
[PartyOptionsStatic3]
Inherits = DefaultPartyIcon
[PartyPlayerStatic3]
Inherits = DefaultPartyIcon
[SongJumptoStatic2]
Tex = icon_song_search
[MainStatic1]
Tex = MainIcon
[MainButtonSolo]
Tex = Button
`;
// Thème dérivé : une image propre à l'écran Options de la fête (choisie dans l'éditeur).
const THEME = `[PartyOptionsStatic3]
Inherits = DefaultPartyIcon
Tex = PartyOptionsStatic3Img
[MainButtonSolo]
Tex = MainButtonSoloImg
`;
const SKIN = parseSkin(
  parseIni(`[Textures]
Button = [main]button.png
PartyIcon = ../Modern/[icon]party.png
MainIcon = ../Modern/[icon]main.png
PartyOptionsStatic3Img = [party]Static3Img.png
`),
);

describe('listIcons', () => {
  const icons = listIcons(parseIni(THEME), parseIni(BASE), SKIN);
  const icon = (/** @type {string} */ name) => icons.find((entry) => entry.texture === name);

  it('textures « icon » du skin dans son ordre, puis celles demandées mais absentes', () => {
    assert.deepEqual(
      icons.map((entry) => [entry.texture, entry.file]),
      [
        ['PartyIcon', '../Modern/[icon]party.png'],
        ['MainIcon', '../Modern/[icon]main.png'],
        ['icon_song_search', null],
      ],
    );
  });

  it('écrans qui affichent l’icône (sections qui en héritent), sans la section Default…', () => {
    assert.deepEqual(icon('PartyIcon')?.uses, [{ screen: 'party', section: 'PartyPlayerStatic3' }]);
    assert.deepEqual(icon('icon_song_search')?.uses, [
      { screen: 'popupSearch', section: 'SongJumptoStatic2' },
    ]);
  });

  it('section remplacée : sa propre image masque l’icône commune', () => {
    assert.deepEqual(icon('PartyIcon')?.overrides, [
      { section: 'PartyOptionsStatic3', screen: 'party', texture: 'PartyOptionsStatic3Img' },
    ]);
    assert.deepEqual(icon('MainIcon')?.overrides, []);
  });

  it('image commune lue dans le BaseTheme quand le thème a coupé l’héritage', () => {
    const theme = parseIni('[MainStatic1]\nTex = MainStatic1Img\n');
    const list = listIcons(theme, parseIni(BASE), SKIN);
    assert.deepEqual(list.find((entry) => entry.texture === 'MainIcon')?.overrides, [
      { section: 'MainStatic1', screen: 'main', texture: 'MainStatic1Img' },
    ]);
  });

  it('remis sur l’icône commune : plus remplacé, de nouveau parmi les usages', () => {
    const theme = parseIni('[PartyOptionsStatic3]\nInherits = DefaultPartyIcon\nTex = PartyIcon\n');
    const party = listIcons(theme, parseIni(BASE), SKIN).find((e) => e.texture === 'PartyIcon');
    assert.deepEqual(party?.overrides, []);
    assert.equal(party?.uses.length, 2);
  });

  it('thème sans BaseTheme', () => {
    const list = listIcons(parseIni(BASE), null, SKIN);
    assert.equal(list.find((entry) => entry.texture === 'PartyIcon')?.uses.length, 2);
  });
});
