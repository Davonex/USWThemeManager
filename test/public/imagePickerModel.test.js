// @ts-check
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  baseGroupOpen,
  deletableFiles,
  duplicateCopies,
  fileName,
  formatBytes,
  imageBadges,
  manageSections,
  pickerSections,
  renameParts,
} from '../../public/js/imagePickerModel.js';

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

describe('mode gestion', () => {
  /**
   * @param {string} value
   * @param {Partial<import('../../public/js/api.js').ThemeImage>} [extra]
   * @returns {import('../../public/js/api.js').ThemeImage}
   */
  const image = (value, extra = {}) => ({
    value,
    group: value.startsWith('../') ? 'base' : 'theme',
    folder: value.startsWith('../') ? 'Modern' : 'Champagne',
    size: 10,
    width: 4,
    height: 3,
    uses: [],
    unusedTextures: [],
    duplicateOf: null,
    ...extra,
  });
  /** @param {string} screen @param {string | null} section */
  const use = (screen, section) => ({ screen, section });
  const used = (/** @type {string[]} */ ...screens) => [
    { skin: '2026', texture: 'T', uses: screens.map((screen) => use(screen, 'S')) },
  ];

  it('badges : doublon puis écrans, sans répétition', () => {
    assert.deepEqual(
      imageBadges(image('a.png', { duplicateOf: 'b.png', uses: used('main', 'score', 'main') })),
      [
        { kind: 'duplicate', of: 'b.png' },
        { kind: 'used', screens: ['main', 'score'] },
      ],
    );
    assert.deepEqual(imageBadges(image('c.png')), [{ kind: 'unused' }]);
  });

  it('image de la base jamais inutilisée', () => {
    assert.deepEqual(imageBadges(image('../Modern/x.png')), []);
  });

  const images = [
    image('a.png', { uses: used('main') }),
    image('b.png'),
    image('c.png', { duplicateOf: 'a.png' }),
    image('../Modern/x.png'),
  ];
  /** @param {import('../../public/js/imagePickerModel.js').PickerSection[]} sections */
  const values = (sections) => sections.map((section) => section.items.map((item) => item.value));

  it('filtre Toutes : thème puis base, recherche par nom', () => {
    assert.deepEqual(values(manageSections({ images, filter: 'all', query: '', themeName: 'C' })), [
      ['a.png', 'b.png', 'c.png'],
      ['../Modern/x.png'],
    ]);
    assert.deepEqual(
      values(manageSections({ images, filter: 'all', query: 'X', themeName: 'C' })),
      [['../Modern/x.png']],
    );
  });

  it('filtre Inutilisées : seulement le thème', () => {
    assert.deepEqual(
      values(manageSections({ images, filter: 'unused', query: '', themeName: 'C' })),
      [['b.png', 'c.png']],
    );
  });

  it('filtre Doublons : copies et référence', () => {
    assert.deepEqual(
      values(manageSections({ images, filter: 'duplicates', query: '', themeName: 'C' })),
      [['a.png', 'c.png']],
    );
  });

  it('formatBytes : octets, ko, Mo à une décimale', () => {
    assert.match(formatBytes(512, 'fr'), /^512\so$/u);
    assert.match(formatBytes(412 * 1024, 'fr'), /^412\sko$/u);
    assert.match(formatBytes(1.24 * 1024 * 1024, 'fr'), /^1,2\sMo$/u);
    assert.match(formatBytes(412 * 1024, 'en'), /^412\skB$/u);
  });
});

describe('images à supprimer', () => {
  /**
   * @param {string} value
   * @param {boolean} [isUsed]
   * @returns {import('../../public/js/api.js').ThemeImage}
   */
  const image = (value, isUsed = false) => ({
    value,
    group: value.startsWith('../') ? 'base' : 'theme',
    folder: value.startsWith('../') ? 'Modern' : 'Champagne',
    size: 10,
    width: 4,
    height: 3,
    uses: isUsed ? [{ skin: '2026', texture: 'T', uses: [{ screen: 'main', section: 'S' }] }] : [],
    unusedTextures: [],
    duplicateOf: null,
  });
  const images = [
    image('[main]b.png'),
    image('[bg-main]used.jpg', true),
    image('[main]a.png'),
    image('../Modern/[main]m.png'),
  ];

  it('image utilisée sélectionnée : rien', () => {
    assert.deepEqual(
      deletableFiles({ images, selected: '[bg-main]used.jpg', filter: 'all', query: '' }),
      [],
    );
  });

  it('image inutilisée sélectionnée : elle seule', () => {
    assert.deepEqual(
      deletableFiles({ images, selected: '[main]b.png', filter: 'all', query: '' }),
      ['[main]b.png'],
    );
  });

  it('image du thème de base : rien', () => {
    assert.deepEqual(
      deletableFiles({ images, selected: '../Modern/[main]m.png', filter: 'all', query: '' }),
      [],
    );
  });

  it('« toutes » avec le filtre Inutilisées : les images affichées, dans l’ordre', () => {
    assert.deepEqual(deletableFiles({ images, selected: null, filter: 'unused', query: '' }), [
      '[main]a.png',
      '[main]b.png',
    ]);
    assert.deepEqual(deletableFiles({ images, selected: null, filter: 'unused', query: 'b' }), [
      '[main]b.png',
    ]);
  });

  it('« toutes » sans le filtre Inutilisées : rien', () => {
    assert.deepEqual(deletableFiles({ images, selected: null, filter: 'all', query: '' }), []);
  });
});

describe('copies d’une image (Garder celle-ci)', () => {
  /**
   * @param {string} value
   * @param {string | null} duplicateOf
   * @returns {import('../../public/js/api.js').ThemeImage}
   */
  const image = (value, duplicateOf = null) => ({
    value,
    group: value.startsWith('../') ? 'base' : 'theme',
    folder: value.startsWith('../') ? 'Modern' : 'Champagne',
    size: 10,
    width: 4,
    height: 3,
    uses: [],
    unusedTextures: [],
    duplicateOf,
  });
  const images = [
    image('[main]a.png'),
    image('[main]b.png', '[main]a.png'),
    image('[main]c.png', '[main]a.png'),
    image('[main]seule.png', '../Modern/[main]m.png'),
    image('../Modern/[main]m.png'),
  ];

  it('l’image de référence : ses copies', () => {
    assert.deepEqual(duplicateCopies(images, '[main]a.png'), ['[main]b.png', '[main]c.png']);
  });

  it('une copie : la référence et les autres copies', () => {
    assert.deepEqual(duplicateCopies(images, '[main]c.png'), ['[main]a.png', '[main]b.png']);
  });

  it('copie d’une image du thème de base : rien (on garde celle de Modern depuis Modern)', () => {
    assert.deepEqual(duplicateCopies(images, '[main]seule.png'), []);
    assert.deepEqual(duplicateCopies(images, '[main]absente.png'), []);
  });

  it('image du thème de base : les images du thème qui en sont des copies', () => {
    assert.deepEqual(duplicateCopies(images, '../Modern/[main]m.png'), ['[main]seule.png']);
    assert.deepEqual(duplicateCopies(images, '../Modern/[main]autre.png'), []);
  });
});

describe('nom à renommer', () => {
  it('préfixe, nom et extension', () => {
    assert.deepEqual(renameParts('[bg-load]Fête 1.jpg'), {
      stem: '[bg-load]Fête 1',
      extension: '.jpg',
      prefixEnd: 9,
    });
  });

  it('sans préfixe', () => {
    assert.deepEqual(renameParts('fond.PNG'), { stem: 'fond', extension: '.PNG', prefixEnd: 0 });
  });
});
