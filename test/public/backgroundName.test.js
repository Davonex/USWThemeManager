// @ts-check
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  backgroundPrefix,
  buttonImagePrefix,
  MAX_BACKGROUND_BYTES,
  suggestBackgroundName,
  suggestElementImageName,
} from '../../public/js/backgroundName.js';
import { MAX_BACKGROUND_BYTES as SERVER_MAX_BYTES } from '../../src/parsers/imageFile.js';
import { BACKGROUND_PREFIXES, BUTTON_IMAGE_PREFIXES } from '../../src/parsers/screenBackground.js';
import { isSafeFileName } from '../../src/utils/fileWrite.js';

describe('backgroundName', () => {
  it('retire l’extension et les accents', () => {
    assert.equal(suggestBackgroundName('Fond Noël 2026.PNG'), 'Fond Noel 2026');
  });

  it('remplace les caractères interdits par un tiret', () => {
    assert.equal(suggestBackgroundName('a/b:c.jpg'), 'a-b-c');
  });

  it('nom vide : image', () => {
    assert.equal(suggestBackgroundName('.png'), 'image');
  });

  it('40 caractères au plus', () => {
    assert.equal(suggestBackgroundName(`${'a'.repeat(60)}.png`).length, 40);
  });

  it('préfixe par écran', () => {
    assert.equal(backgroundPrefix('loading'), 'bg-load');
    assert.equal(backgroundPrefix('quit'), 'bg-main');
    assert.equal(backgroundPrefix('unknown'), 'bg-main');
  });

  it('préfixe des images de bouton : un par popup, identique au serveur', () => {
    assert.equal(buttonImagePrefix('quit'), 'popup-question');
    assert.equal(buttonImagePrefix('unknown'), 'main');
    for (const [screen, prefix] of Object.entries(BUTTON_IMAGE_PREFIXES)) {
      assert.equal(buttonImagePrefix(screen), prefix);
    }
  });

  it('retire le préfixe [...] d’USDX', () => {
    assert.equal(suggestBackgroundName('[bg-main]blue.jpg'), 'blue');
  });

  it('commence toujours par une lettre ou un chiffre (règle du serveur)', () => {
    assert.equal(suggestBackgroundName('(2) photo.jpg'), '2- photo');
    assert.equal(suggestBackgroundName('_fond.png'), 'fond');
    assert.equal(suggestBackgroundName('***.png'), 'image');
    for (const file of ['[bg-main]blue.jpg', '(2) photo.jpg', '_fond.png', '***.png', ' x .png']) {
      assert.ok(isSafeFileName(suggestBackgroundName(file)), file);
    }
  });

  it('limite de taille identique à celle du serveur', () => {
    assert.equal(MAX_BACKGROUND_BYTES, SERVER_MAX_BYTES);
  });

  it('préfixes identiques à ceux du serveur', () => {
    for (const [screen, prefix] of Object.entries(BACKGROUND_PREFIXES)) {
      assert.equal(backgroundPrefix(screen), prefix, screen);
    }
  });
});

describe('préfixes des modes du menu de la chanson', () => {
  it('mêmes préfixes côté navigateur et côté serveur, pour chaque écran', async () => {
    const server = await import('../../src/parsers/screenBackground.js');
    const client = await import('../../public/js/backgroundName.js');
    for (const screen of Object.keys(server.SCREEN_SECTIONS)) {
      const id = /** @type {keyof typeof server.SCREEN_SECTIONS} */ (screen);
      assert.equal(client.backgroundPrefix(id), server.BACKGROUND_PREFIXES[id], screen);
      assert.equal(client.buttonImagePrefix(id), server.BUTTON_IMAGE_PREFIXES[id], screen);
    }
  });

  it('nom d’une image d’élément : texture sans le préfixe de section de l’écran', () => {
    assert.equal(suggestElementImageName('options', 'OptionsButtonGameImg'), 'ButtonGameImg');
    assert.equal(suggestElementImageName('main', 'MainButtonSoloImg'), 'ButtonSoloImg');
    assert.equal(suggestElementImageName('search', 'SongJumptoStatic1Img'), 'Static1Img');
    assert.equal(
      suggestElementImageName('songMenuParty', 'SongMenuSelectSlide3SBGImg'),
      'SelectSlide3SBGImg',
    );
    assert.equal(suggestElementImageName('quit', 'CheckPopupButton1Img'), 'Button1Img');
    assert.equal(suggestElementImageName('song', 'SongRouletteStatic2Img'), 'Static2Img');
    assert.equal(suggestElementImageName('score', 'Rating_5'), 'Rating_5');
    // Préfixe d'un autre écran : rien n'est retiré.
    assert.equal(suggestElementImageName('options', 'MainButtonSoloImg'), 'MainButtonSoloImg');
  });

  it('thème à plusieurs skins (même dossier) : nom du skin ajouté', () => {
    assert.equal(
      suggestElementImageName('options', 'OptionsButtonGameImg', 'flower'),
      'ButtonGameImg-flower',
    );
    assert.equal(
      suggestElementImageName('main', 'MainButtonSoloImg', 'blue sensation'),
      'ButtonSoloImg-blue sensation',
    );
    // Nom du skin nettoyé comme le reste (accents, caractères interdits).
    assert.equal(suggestElementImageName('score', 'Rating_5', 'Noël/2026'), 'Rating_5-Noel-2026');
    assert.equal(suggestElementImageName('options', 'OptionsButtonGameImg', ''), 'ButtonGameImg');
  });
});
