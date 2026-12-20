// @ts-check
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  backgroundPrefix,
  buttonImagePrefix,
  MAX_BACKGROUND_BYTES,
  suggestBackgroundName,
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
