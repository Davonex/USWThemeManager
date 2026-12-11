// @ts-check
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { decodeBase64 } from '../../src/utils/base64.js';

describe('decodeBase64', () => {
  it('décode une valeur valide', () => {
    assert.deepEqual(decodeBase64('aGVsbG8=', 100), new Uint8Array(Buffer.from('hello')));
  });

  it('renvoie null pour une valeur qui n’est pas une chaîne ou qui est vide', () => {
    assert.equal(decodeBase64(42, 100), null);
    assert.equal(decodeBase64(undefined, 100), null);
    assert.equal(decodeBase64('', 100), null);
  });

  it('renvoie null pour des caractères interdits', () => {
    assert.equal(decodeBase64('aGVs bG8=', 100), null);
    assert.equal(decodeBase64('aGVs*G8=', 100), null);
  });

  it('renvoie null quand la valeur dépasse la taille maximale', () => {
    assert.equal(decodeBase64(Buffer.alloc(200).toString('base64'), 100), null);
    assert.ok(decodeBase64(Buffer.alloc(100).toString('base64'), 100));
  });
});
