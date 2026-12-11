// @ts-check
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  backgroundWarnings,
  buttonImageFileName,
  MAX_BACKGROUND_BYTES,
  readImageInfo,
} from '../../src/parsers/imageFile.js';

/** PNG minimal : signature + bloc IHDR (taille seule). */
function png(width, height) {
  const bytes = new Uint8Array(8 + 4 + 4 + 8 + 5);
  bytes.set([
    0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0x0d, 0x49, 0x48, 0x44, 0x52,
  ]);
  const view = new DataView(bytes.buffer);
  view.setUint32(16, width);
  view.setUint32(20, height);
  return bytes;
}

/** JPEG minimal : SOI + segment APP0 + segment SOFn. */
function jpeg(width, height, sof = 0xc0) {
  const bytes = new Uint8Array(2 + 2 + 16 + 2 + 17);
  bytes.set([0xff, 0xd8, 0xff, 0xe0, 0, 16]);
  const view = new DataView(bytes.buffer);
  bytes.set([0xff, sof], 20);
  view.setUint16(22, 17);
  bytes[24] = 8;
  view.setUint16(25, height);
  view.setUint16(27, width);
  return bytes;
}

describe('readImageInfo', () => {
  it('lit un PNG', () => {
    assert.deepEqual(readImageInfo(png(1024, 768)), { format: 'png', width: 1024, height: 768 });
  });

  it('lit un JPEG de base et un JPEG progressif', () => {
    assert.deepEqual(readImageInfo(jpeg(800, 600)), { format: 'jpeg', width: 800, height: 600 });
    assert.deepEqual(readImageInfo(jpeg(1600, 1200, 0xc2)), {
      format: 'jpeg',
      width: 1600,
      height: 1200,
    });
  });

  it('refuse ce qui n’est pas une image, un fichier tronqué ou une taille nulle', () => {
    assert.equal(readImageInfo(new TextEncoder().encode('MZ pas une image')), null);
    assert.equal(readImageInfo(png(1024, 768).subarray(0, 20)), null);
    assert.equal(readImageInfo(jpeg(1024, 768).subarray(0, 22)), null);
    assert.equal(readImageInfo(jpeg(0, 600)), null);
    assert.equal(readImageInfo(new Uint8Array()), null);
  });
});

describe('backgroundWarnings', () => {
  it('aucun avertissement pour du 4:3 assez grand', () => {
    assert.deepEqual(backgroundWarnings({ width: 1024, height: 768 }), []);
  });

  it('NOT_4_3 et TOO_SMALL', () => {
    assert.deepEqual(backgroundWarnings({ width: 1920, height: 1080 }), ['NOT_4_3']);
    assert.deepEqual(backgroundWarnings({ width: 640, height: 480 }), ['TOO_SMALL']);
  });

  it('limite de taille : 20 Mo', () => {
    assert.equal(MAX_BACKGROUND_BYTES, 20 * 1024 * 1024);
  });
});

describe('buttonImageFileName', () => {
  it('préfixe [button] et extension .png', () => {
    assert.equal(buttonImageFileName('Doré'), '[button]Doré.png');
  });
});
