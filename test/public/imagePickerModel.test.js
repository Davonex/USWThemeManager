// @ts-check
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { baseGroupOpen, fileName, pickerSections } from '../../public/js/imagePickerModel.js';

/** @type {import('../../public/js/api.js').BackgroundChoice[]} */
const choices = [
  { value: '[bg-main]Main.jpg', folder: 'Champagne', group: 'theme' },
  { value: "[bg-load]Fête d'été #1.jpg", folder: 'Champagne', group: 'theme' },
  { value: '[bg-load]2026.jpg', folder: 'Champagne', group: 'theme' },
  { value: '../Modern/[bg-load]blue.jpg', folder: 'Modern', group: 'base' },
];
/** @param {ReturnType<typeof pickerSections>} result */
const names = (result) =>
  result.sections.map((section) => [section.group, section.items.map((item) => item.name)]);

describe('imagePickerModel', () => {
  it('filtre de l’écran : seulement ses images, triées, groupes thème puis base', () => {
    const result = pickerSections({
      choices,
      current: null,
      prefix: 'bg-load',
      showAll: false,
      query: '',
    });
    assert.equal(result.screenMatches, 3);
    assert.deepEqual(names(result), [
      ['theme', ['[bg-load]2026.jpg', "[bg-load]Fête d'été #1.jpg"]],
      ['base', ['[bg-load]blue.jpg']],
    ]);
    assert.equal(result.sections[1].folder, 'Modern');
  });

  it('toutes les images ; recherche sans casse', () => {
    const all = pickerSections({
      choices,
      current: null,
      prefix: 'bg-load',
      showAll: true,
      query: '',
    });
    assert.equal(all.sections[0].items.length, 3);
    const found = pickerSections({
      choices,
      current: null,
      prefix: '',
      showAll: false,
      query: ' FÊTE ',
    });
    assert.deepEqual(names(found), [['theme', ["[bg-load]Fête d'été #1.jpg"]]]);
  });

  it('aucune image de l’écran : tout est montré', () => {
    const result = pickerSections({
      choices,
      current: null,
      prefix: 'bg-score',
      showAll: false,
      query: '',
    });
    assert.equal(result.screenMatches, 0);
    assert.equal(result.sections.flatMap((section) => section.items).length, 4);
  });

  it('image actuelle toujours montrée ; hors propositions : groupe other, en dernier', () => {
    const kept = pickerSections({
      choices,
      current: '[bg-main]Main.jpg',
      prefix: 'bg-load',
      showAll: false,
      query: 'zzz',
    });
    assert.deepEqual(names(kept), [['theme', ['[bg-main]Main.jpg']]]);
    const other = pickerSections({
      choices,
      current: '../Blue Sensation/[bg-load]city.jpg',
      prefix: 'bg-load',
      showAll: false,
      query: '',
    });
    assert.deepEqual(other.sections.at(-1), {
      group: 'other',
      folder: '',
      items: [{ value: '../Blue Sensation/[bg-load]city.jpg', name: '[bg-load]city.jpg' }],
    });
  });

  it('image actuelle hors propositions mais dans le thème ou le BaseTheme : dans son groupe', () => {
    const own = pickerSections({
      choices,
      current: '[main]buttonmenu1.jpg',
      prefix: '',
      showAll: false,
      query: '',
    });
    assert.ok(own.sections[0].items.some((item) => item.value === '[main]buttonmenu1.jpg'));
    assert.equal(own.sections[0].group, 'theme');
    assert.equal(
      own.sections.some((section) => section.group === 'other'),
      false,
    );
    const base = pickerSections({
      choices,
      current: '../Modern/[main]button.jpg',
      prefix: '',
      showAll: false,
      query: '',
    });
    assert.deepEqual(names(base).at(-1), ['base', ['[bg-load]blue.jpg', '[main]button.jpg']]);
  });

  it('thème sans aucune image proposée : son nom en titre du groupe', () => {
    const result = pickerSections({
      choices: [],
      current: '[main]buttonmenu1.jpg',
      prefix: '',
      showAll: false,
      query: '',
      themeName: 'Blue Sensation',
    });
    assert.deepEqual(result.sections[0].folder, 'Blue Sensation');
  });

  it("groupe du thème de base : replié, ouvert pour l'image actuelle ou une recherche, sinon choix gardé", () => {
    const items = [{ value: '../Modern/a.png', name: 'a.png' }];
    assert.equal(baseGroupOpen({ toggled: null, query: '', items, current: 'b.png' }), false);
    assert.equal(
      baseGroupOpen({ toggled: null, query: '', items, current: '../Modern/a.png' }),
      true,
    );
    assert.equal(baseGroupOpen({ toggled: null, query: ' bl ', items, current: 'b.png' }), true);
    // Ouvert à la main : le reste pendant la recherche ; refermé à la main : le reste aussi.
    assert.equal(baseGroupOpen({ toggled: true, query: 'b', items, current: 'b.png' }), true);
    assert.equal(
      baseGroupOpen({ toggled: false, query: 'b', items, current: '../Modern/a.png' }),
      false,
    );
  });

  it('fileName : dernier segment du chemin', () => {
    assert.equal(fileName('../Modern/[icon]main.png'), '[icon]main.png');
    assert.equal(fileName('button.jpg'), 'button.jpg');
  });
});
