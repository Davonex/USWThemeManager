// @ts-check
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { HELP_BOX, layoutHelp } from '../../public/js/helpLayout.js';

/** Mesure factice : chaque caractère vaut la moitié de la taille. */
const measure = (/** @type {string} */ text, /** @type {number} */ size) =>
  (text.length * size) / 2;

const entry = {
  title: 'Main Menu',
  description: 'This is the main menu',
  subs: [{ title: 'Sing', lines: ['Sing a song'] }],
  sections: [
    {
      name: 'General',
      rows: [{ keys: ['[Alt]', '[Enter]'], description: 'Toggle fullscreen' }],
    },
  ],
};

describe('layoutHelp', () => {
  it('titre, description, paragraphe, section et touches, comme ShowPopup', () => {
    const { rows, maxHigh } = layoutHelp('Help: Main Menu', entry, measure);
    const texts = rows.flatMap((row) => row.texts);
    assert.deepEqual(
      texts.map((text) => [text.text, text.x, text.y, text.size]),
      [
        ['Help: Main Menu', 30, 128, 36],
        ['This is the main menu', 30, 184, 24],
        ['Sing:', 30, 223, 24],
        ['Sing a song', 30, 245, 20],
        // Section centrée : 25 + round(735 / 2 - 98 / 2) = 25 + round(318,5) : arrondi
        // bancaire de Pascal, 318.
        ['General', 343, 289, 28],
        ['[Alt]+[Enter]', 30, 331, 20],
        ['Toggle fullscreen', 303, 331, 20],
      ],
    );
    // Rangée de touche : 3 traits (gauche, séparation à 298, droite).
    const keyRow = rows.find((row) => row.texts.some((text) => text.text === '[Alt]+[Enter]'));
    assert.deepEqual(
      keyRow?.lines.map((line) => line.fX),
      [HELP_BOX.left, 298, HELP_BOX.right],
    );
    assert.equal(maxHigh, 357);
  });

  it('retour à la ligne mesuré, mot par mot', () => {
    const long = { ...entry, subs: [], sections: [], description: 'mot '.repeat(80).trim() };
    const { rows } = layoutHelp('Help', long, measure);
    const lines = rows.flatMap((row) => row.texts).slice(1);
    assert.ok(lines.length > 1);
    for (const line of lines) assert.ok(measure(line.text, 24) <= 735);
    // Comme le jeu, une ligne coupée garde son espace final.
    assert.equal(lines.map((line) => line.text.trimEnd()).join(' '), long.description);
  });
});
