// @ts-check
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, rm, utimes, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { after, beforeEach, describe, it } from 'node:test';
import { createImageFiles } from '../../src/services/imageFiles.js';

/** PNG minimal : signature + bloc IHDR (taille seule). */
function png(/** @type {number} */ width, /** @type {number} */ height, extra = 0) {
  const bytes = new Uint8Array(8 + 4 + 4 + 8 + 5 + extra);
  bytes.set([
    0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0x0d, 0x49, 0x48, 0x44, 0x52,
  ]);
  const view = new DataView(bytes.buffer);
  view.setUint32(16, width);
  view.setUint32(20, height);
  return bytes;
}

describe('imageFiles', () => {
  /** @type {string} */
  let dir;
  /** @type {string[]} */
  const created = [];

  beforeEach(async () => {
    dir = await mkdtemp(path.join(tmpdir(), 'uswtm-images-'));
    created.push(dir);
  });
  after(async () => {
    for (const folder of created) await rm(folder, { recursive: true, force: true });
  });

  it('liste les PNG et JPEG avec taille, dimensions et empreinte', async () => {
    const bytes = png(4, 3);
    await writeFile(path.join(dir, '[main]a.PNG'), bytes);
    await writeFile(path.join(dir, 'notes.txt'), 'x');
    await mkdir(path.join(dir, 'sous.png'));
    const files = createImageFiles();
    const list = await files.list(dir);
    assert.equal(list.length, 1);
    assert.deepEqual(list[0], {
      name: '[main]a.PNG',
      size: bytes.length,
      width: 4,
      height: 3,
      hash: files.hashOf(bytes),
    });
    assert.equal(list[0].hash.length, 64);
  });

  it('fichier illisible : 0 × 0, sans erreur', async () => {
    await writeFile(path.join(dir, 'faux.png'), 'abc');
    const [item] = await createImageFiles().list(dir);
    assert.equal(item.width, 0);
    assert.equal(item.height, 0);
  });

  it('fichier impossible à lire (verrouillé, disparu) : listé en 0 × 0, sans empreinte', async () => {
    await writeFile(path.join(dir, 'a.png'), png(4, 3));
    await writeFile(path.join(dir, 'b.png'), png(2, 2));
    const files = createImageFiles({
      readFile: async (file) => {
        if (path.basename(String(file)) === 'a.png') throw new Error('EBUSY');
        return readFile(file);
      },
    });
    const list = await files.list(dir);
    assert.deepEqual(
      list.map((item) => [item.name, item.width, item.hash === '']),
      [
        ['a.png', 0, true],
        ['b.png', 2, false],
      ],
    );
  });

  it('dossier absent : liste vide', async () => {
    assert.deepEqual(await createImageFiles().list(path.join(dir, 'absent')), []);
  });

  it('cache : relu seulement si la taille ou la date change', async () => {
    const file = path.join(dir, 'a.png');
    // Date fixe (secondes entières) : remise à l'identique après la réécriture.
    const date = new Date('2026-01-01T00:00:00Z');
    await writeFile(file, png(4, 3));
    await utimes(file, date, date);
    const files = createImageFiles();
    const [first] = await files.list(dir);
    // Même taille, même date : le contenu n'est pas relu (cache).
    await writeFile(file, png(8, 6));
    await utimes(file, date, date);
    assert.equal((await files.list(dir))[0].hash, first.hash);
    // Taille différente : relu.
    await writeFile(file, png(8, 6, 1));
    const [changed] = await files.list(dir);
    assert.notEqual(changed.hash, first.hash);
    assert.equal(changed.width, 8);
  });
});
