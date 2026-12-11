// @ts-check
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { backgroundFileName } from '../../src/parsers/screenBackground.js';

describe('backgroundFileName', () => {
  it('préfixe selon l’écran, extension selon le contenu', () => {
    assert.equal(backgroundFileName('loading', 'Nouvel An', 'png'), '[bg-load]Nouvel An.png');
    assert.equal(backgroundFileName('quit', 'neige', 'jpeg'), '[bg-main]neige.jpg');
    assert.equal(backgroundFileName('search', 'x', 'png'), '[bg-song]x.png');
  });
});
