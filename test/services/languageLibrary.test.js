// @ts-check
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { createLanguageLibrary } from '../../src/services/languageLibrary.js';

const languagesDir = fileURLToPath(new URL('../fixtures/languages/', import.meta.url));

describe('languageLibrary.help', () => {
  it('French sans ID_001 : aide anglaise', async () => {
    const library = createLanguageLibrary({ languagesDir });
    const help = await library.help('French', 'ID_001');
    assert.equal(help?.title, 'Main Menu');
    assert.equal((await library.help('english', 'ID_001'))?.title, 'Main Menu');
    assert.equal(await library.help('French', 'ID_099'), null);
    assert.equal(await library.help('Klingon', 'ID_001'), null);
  });
});
