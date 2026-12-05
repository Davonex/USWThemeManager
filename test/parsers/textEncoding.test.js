// @ts-check
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { decodeText, EncodingError, encodeText } from '../../src/parsers/textEncoding.js';

describe('textEncoding', () => {
  it('aller-retour sans perte dans les trois encodages', () => {
    const text = 'Name = Fête\r\nCreator = Équipe ; commentaire\r\n';
    for (const encoding of /** @type {const} */ (['utf8', 'utf8-bom', 'windows-1252'])) {
      const bytes = encodeText(text, encoding);
      assert.deepEqual(decodeText(bytes), { text, encoding }, encoding);
    }
  });

  it('Windows-1252 : un octet par caractère (ê = 0xEA)', () => {
    assert.deepEqual([...encodeText('ê', 'windows-1252')], [0xea]);
  });

  it('Windows-1252 : caractère impossible → EncodingError (TEXT_NOT_ENCODABLE)', () => {
    assert.throws(
      () => encodeText('Ω', 'windows-1252'),
      (error) => {
        assert.ok(error instanceof EncodingError);
        assert.equal(error.code, 'TEXT_NOT_ENCODABLE');
        return true;
      },
    );
  });
});
