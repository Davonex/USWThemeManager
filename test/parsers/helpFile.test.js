// @ts-check
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { describe, it } from 'node:test';
import { parseHelp } from '../../src/parsers/helpFile.js';

const english = await readFile(
  new URL('../fixtures/languages/English.ini', import.meta.url),
  'utf8',
);

describe('parseHelp', () => {
  it('ID_001 : titre, description, sous-titres, sections et touches', () => {
    const help = parseHelp(english, 'ID_001');
    assert.ok(help);
    assert.equal(help.title, 'Main Menu');
    assert.equal(help.description, 'This is the UltraStar Deluxe main menu');
    assert.deepEqual(help.subs, [
      { title: 'Sing', lines: ['Singing options depend on the selected song:', '♫ Solo Songs'] },
      { title: 'Party', lines: ['Pick one of the party modes:'] },
    ]);
    assert.deepEqual(help.sections[0], {
      name: 'General',
      rows: [
        { keys: ['[Enter]'], description: 'Continue with current selection' },
        { keys: ['[Alt]', '[Enter]'], description: 'Toggle fullscreen (upscaled)' },
        { keys: ['[Esc]'], description: 'Quit UltraStar Deluxe' },
      ],
    });
  });

  it('clé en double gardée', () => {
    const help = parseHelp(english, 'ID_001');
    assert.deepEqual(
      help?.sections.map((section) => section.name),
      ['General', 'Navigation', 'Shortcuts'],
    );
    // Touche absente de [Keymap] : « Error », comme GetKeyTranslation.
    assert.deepEqual(help?.sections[2].rows, [
      { keys: ['[F11]'], description: 'Toggle fullscreen' },
      { keys: ['[Error]'], description: 'Take screenshot' },
    ]);
  });

  it('ID absent : null', () => {
    assert.equal(parseHelp(english, 'ID_002'), null);
    // Au-delà de [config] NumIDs : ignoré par le jeu.
    assert.equal(parseHelp(english, 'ID_003'), null);
    assert.equal(parseHelp('[Text]\nA=B\n', 'ID_001'), null);
  });
});
