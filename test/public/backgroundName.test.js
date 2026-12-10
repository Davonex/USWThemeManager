// @ts-check
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { backgroundPrefix, suggestBackgroundName } from '../../public/js/backgroundName.js';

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
});
