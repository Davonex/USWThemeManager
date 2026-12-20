// @ts-check
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { splitLineBreaks } from '../../public/js/textLines.js';

describe('splitLineBreaks', () => {
  it('sans \\n : une ligne', () => {
    assert.deepEqual(splitLineBreaks('Bonjour  le monde'), ['Bonjour  le monde']);
  });

  it('\\n coupe et retire les espaces', () => {
    assert.deepEqual(splitLineBreaks('Page 1 sur 3 \\n (10 entrées)'), [
      'Page 1 sur 3',
      '(10 entrées)',
    ]);
  });

  it('\\n \\n : ligne vide', () => {
    assert.deepEqual(splitLineBreaks('a\\n \\nb'), ['a', '', 'b']);
  });
});
