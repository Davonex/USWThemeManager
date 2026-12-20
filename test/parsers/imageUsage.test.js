// @ts-check
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { borrowedImages, buildImageReport } from '../../src/parsers/imageUsage.js';
import { parseIni } from '../../src/parsers/iniFile.js';
import { parseSkin } from '../../src/parsers/skinFile.js';

/** @param {string} textures  Lignes de [Textures]. */
const skin = (textures) =>
  parseSkin(parseIni(`[Skin]\nTheme = T\nName = S\n[Textures]\n${textures}\n`));

/**
 * @param {string} name
 * @param {string} [hash]
 * @returns {import('../../src/services/imageFiles.js').ImageFileInfo}
 */
const file = (name, hash = name) => ({ name, size: 10, width: 4, height: 3, hash });

/** Textures demandées : MainBG par le menu principal, Cursor par le code du jeu. */
const uses = new Map([
  ['MainBG', [{ screen: /** @type {const} */ ('main'), section: 'MainBackground' }]],
  ['Cursor', [{ screen: /** @type {const} */ ('all'), section: null }]],
]);

/** @param {Partial<Parameters<typeof buildImageReport>[0]>} options */
const report = (options) =>
  buildImageReport({
    ownFolder: 'Champagne',
    ownFiles: [],
    baseFolder: '',
    baseFiles: [],
    skins: [],
    uses,
    ...options,
  });

describe('buildImageReport', () => {
  it('image nommée par une texture demandée : utilisée, avec skin, texture et écrans', () => {
    const [image] = report({
      ownFiles: [file('[bg-main]a.jpg')],
      skins: [{ name: '2026', skin: skin('MainBG = [bg-main]a.jpg') }],
    });
    assert.deepEqual(image, {
      value: '[bg-main]a.jpg',
      group: 'theme',
      folder: 'Champagne',
      size: 10,
      width: 4,
      height: 3,
      uses: [{ skin: '2026', texture: 'MainBG', uses: uses.get('MainBG') }],
      unusedTextures: [],
      duplicateOf: null,
    });
  });

  it('image nommée seulement par une texture non demandée : inutilisée, déclaration gardée', () => {
    const [image] = report({
      ownFiles: [file('old.png')],
      skins: [{ name: '2026', skin: skin('OldBG = old.png') }],
    });
    assert.deepEqual(image.uses, []);
    assert.deepEqual(image.unusedTextures, [{ skin: '2026', texture: 'OldBG' }]);
  });

  it('casse et barres obliques différentes entre skin et disque : même image', () => {
    const images = report({
      ownFiles: [file('[bg-main]x.jpg')],
      baseFolder: 'Modern',
      baseFiles: [file('[main]cursor.png')],
      skins: [
        {
          name: '2026',
          skin: skin('MainBG = ./[BG-main]X.JPG\nCursor = ..\\modern\\[MAIN]cursor.png'),
        },
      ],
    });
    assert.equal(images[0].uses.length, 1);
    assert.equal(images[1].value, '../Modern/[main]cursor.png');
    assert.equal(images[1].uses[0].texture, 'Cursor');
  });

  it('chemin vers son propre dossier (../Champagne/…) : même image, utilisée', () => {
    const [image] = report({
      ownFiles: [file('[bg-main]a.jpg')],
      skins: [{ name: '2026', skin: skin('MainBG = ../Champagne/[bg-main]a.jpg') }],
    });
    assert.equal(image.uses.length, 1);
  });

  it('texture répétée dans un skin : la première valeur compte', () => {
    const images = report({
      ownFiles: [file('a.jpg'), file('b.jpg')],
      skins: [{ name: '2026', skin: skin('MainBG = a.jpg\nMainBG = b.jpg') }],
    });
    assert.equal(images[0].uses.length, 1);
    assert.equal(images[1].uses.length, 0);
  });

  it('deux skins : utilisée par un seul suffit', () => {
    const [image] = report({
      ownFiles: [file('a.jpg')],
      skins: [
        { name: 'blue', skin: skin('MainBG = autre.jpg') },
        { name: 'flower', skin: skin('MainBG = a.jpg') },
      ],
    });
    assert.equal(image.uses.length, 1);
    assert.equal(image.uses[0].skin, 'flower');
  });

  it('doublons dans le thème : la copie utilisée sert de référence', () => {
    const images = report({
      ownFiles: [file('a.png', 'same'), file('b.png', 'same'), file('c.png', 'same')],
      skins: [{ name: '2026', skin: skin('MainBG = b.png') }],
    });
    assert.deepEqual(
      images.map((image) => [image.value, image.duplicateOf]),
      [
        ['a.png', 'b.png'],
        ['b.png', null],
        ['c.png', 'b.png'],
      ],
    );
  });

  it('doublons inutilisés : le premier par ordre alphabétique sert de référence', () => {
    const images = report({ ownFiles: [file('b.png', 'h'), file('a.png', 'h')] });
    assert.deepEqual(
      images.map((image) => image.duplicateOf),
      ['a.png', null], // b.png (premier dans la liste) est la copie de a.png
    );
  });

  it('image du thème identique à une image de Modern : doublon de ../Modern/…', () => {
    const images = report({
      ownFiles: [file('copie.png', 'h')],
      baseFolder: 'Modern',
      baseFiles: [file('[main]button.png', 'h')],
    });
    assert.equal(images[0].duplicateOf, '../Modern/[main]button.png');
    assert.equal(images[1].group, 'base');
    assert.equal(images[1].folder, 'Modern');
    assert.equal(images[1].duplicateOf, null);
  });

  it('fichiers sans empreinte (illisibles) : jamais doublons', () => {
    const images = report({
      ownFiles: [file('a.png', ''), file('b.png', '')],
      baseFolder: 'Modern',
      baseFiles: [file('c.png', '')],
    });
    assert.deepEqual(
      images.map((image) => image.duplicateOf),
      [null, null, null],
    );
  });

  it('sans BaseTheme : seulement les images du thème', () => {
    const images = report({ ownFiles: [file('a.png')], baseFiles: [file('b.png')] });
    assert.deepEqual(
      images.map((image) => image.value),
      ['a.png'],
    );
  });
});

describe('borrowedImages', () => {
  /** @param {string} textures */
  const borrowed = (textures) =>
    borrowedImages({
      ownFolder: 'Champagne',
      baseFolder: 'Modern',
      skins: [{ name: '2026', skin: skin(textures) }],
      uses,
    });

  it('chemin vers un autre thème : signalé, avec les écrans qui l’utilisent', () => {
    assert.deepEqual(borrowed('MainBG = ../Deluxe/[bg-main]x.jpg'), [
      {
        skin: '2026',
        texture: 'MainBG',
        value: '../Deluxe/[bg-main]x.jpg',
        folder: 'Deluxe',
        file: '[bg-main]x.jpg',
        uses: uses.get('MainBG'),
      },
    ]);
  });

  it('barres inverses et texture que rien ne demande : signalé', () => {
    const [image] = borrowed('Old = ..\\Deluxe\\x.png');
    assert.equal(image.folder, 'Deluxe');
    assert.equal(image.file, 'x.png');
    assert.deepEqual(image.uses, []);
  });

  it('son propre dossier, le BaseTheme (casse ignorée) ou un nom nu : rien', () => {
    assert.deepEqual(
      borrowed('A = ../Champagne/a.png\nB = ../modern/b.png\nC = c.png\nD = ./d.png'),
      [],
    );
  });

  it('texture répétée : la première valeur compte', () => {
    assert.deepEqual(
      borrowed('MainBG = x.jpg\nMainBG = ../Deluxe/x.jpg').map((image) => image.value),
      [],
    );
  });
});

describe('borrowedImages : sortie du dossier des thèmes', () => {
  it('« ../../x » ou « ../. » : pas un autre thème', () => {
    assert.deepEqual(
      borrowedImages({
        ownFolder: 'Champagne',
        baseFolder: '',
        skins: [{ name: '2026', skin: skin('A = ../../secret.txt\nB = ../.\\x.png') }],
        uses,
      }),
      [],
    );
  });
});
