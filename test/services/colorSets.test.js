// @ts-check
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, it } from 'node:test';
import { ColorSetError, createColorSets } from '../../src/services/colorSets.js';

/** @type {string} */
let root;
/** @type {string} */
let dir;
/** @type {string} */
let backupDir;
/** @type {ReturnType<typeof createColorSets>} */
let sets;

beforeEach(async () => {
  root = await mkdtemp(path.join(os.tmpdir(), 'uswtm-sets-'));
  dir = path.join(root, 'color-sets');
  backupDir = path.join(root, 'backups');
  sets = createColorSets({ dir, backupDir, now: () => new Date('2026-12-10T10:00:00Z') });
});
afterEach(() => rm(root, { recursive: true, force: true }));

/** @type {import('../../src/parsers/colorSet.js').ColorSet} */
const OR_ET_NUIT = { NA_Fonce: [15, 25, 60], NA_Principal: [212, 175, 55] };

/**
 * @param {() => Promise<unknown>} action
 * @param {string} code
 */
async function rejectsWith(action, code) {
  await assert.rejects(action, (error) => error instanceof ColorSetError && error.code === code);
}

describe('bibliothèque de jeux de couleurs', () => {
  it('dossier absent : liste vide', async () => {
    assert.deepEqual(await sets.list(), { sets: [], warnings: [] });
  });

  it('enregistrer puis relire, triés par nom', async () => {
    await sets.save('Or et nuit', OR_ET_NUIT);
    await sets.save('Aube', { White: [255, 255, 255] });
    const { sets: list } = await sets.list();
    assert.deepEqual(
      list.map((set) => set.name),
      ['Aube', 'Or et nuit'],
    );
    assert.deepEqual(list[1].colors, OR_ET_NUIT);
    assert.match(await readFile(path.join(dir, 'Or et nuit.ini'), 'utf8'), /^\[Colors\]\r\n/);
  });

  it('remplacer et supprimer laissent une copie datée dans BACKUP_DIR', async () => {
    await sets.save('Essai', OR_ET_NUIT);
    await sets.save('Essai', { White: [1, 2, 3] });
    await sets.remove('Essai');
    const copies = await readdir(path.join(backupDir, '2026-12-10_10-00-00', 'color-sets'));
    assert.deepEqual(copies, ['Essai.ini']);
    assert.deepEqual((await sets.list()).sets, []);
  });

  it('noms refusés : rien n’est écrit hors du dossier', async () => {
    for (const name of ['../x', 'a/b', 'a\\b', 'CON', 'a ', '', 'x'.repeat(200)]) {
      await rejectsWith(() => sets.save(name, OR_ET_NUIT), 'INVALID_NAME');
    }
    assert.deepEqual(await readdir(root), []);
  });

  it('couleurs refusées : vides, calculées ou hors bornes', async () => {
    await rejectsWith(() => sets.save('Vide', {}), 'INVALID_COLORS');
    await rejectsWith(() => sets.save('Calc', { ColorDark: [1, 2, 3] }), 'INVALID_COLORS');
    await rejectsWith(
      () => sets.save('Hors', /** @type {any} */ ({ Or: [256, 0, 0] })),
      'INVALID_COLORS',
    );
  });

  it('supprimer un jeu absent : 404', async () => {
    await rejectsWith(() => sets.remove('Absent'), 'COLOR_SET_NOT_FOUND');
  });

  it('fichier invalide posé à la main : avertissement, les autres jeux sont lus', async () => {
    await mkdir(dir, { recursive: true });
    await writeFile(path.join(dir, 'Cassé.ini'), 'pas de section');
    await writeFile(path.join(dir, 'Bon.ini'), '﻿[Colors]\r\nOr = 255 215 0\r\n');
    await writeFile(path.join(dir, 'notes.txt'), 'ignoré');
    const { sets: list, warnings } = await sets.list();
    assert.deepEqual(
      list.map((set) => set.name),
      ['Bon', 'Cassé'],
    );
    assert.deepEqual(list[0].colors, { Or: [255, 215, 0] });
    assert.equal(warnings.length, 1);
    assert.equal(warnings[0].params.colorSet, 'Cassé');
  });
});
