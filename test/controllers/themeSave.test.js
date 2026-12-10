// @ts-check
import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import { request } from '../helpers/httpClient.js';
import { startApp } from '../helpers/startApp.js';
import { createThemeDirs } from '../helpers/themeDirs.js';

const headers = { 'x-uswtm-request': '1' };

describe('API d’enregistrement des thèmes', () => {
  /** @type {Awaited<ReturnType<typeof createThemeDirs>>} */
  let dirs;
  /** @type {Awaited<ReturnType<typeof startApp>>} */
  let app;

  before(async () => {
    dirs = await createThemeDirs();
    app = await startApp({
      USDX_DIR: dirs.usdxDir,
      THEMES_DIR: dirs.workDir,
      BACKUP_DIR: path.join(dirs.workDir, '..', 'backups'),
    });
  });
  after(async () => {
    await app.close();
    await dirs.cleanup();
  });

  /** @param {string} theme */
  const versionOf = async (theme) =>
    (
      await request(app.baseUrl, `/api/themes/${theme}/preview`, {
        method: 'POST',
        headers,
        body: {},
      })
    ).json.data.version;

  it('PUT /api/themes/:theme enregistre, puis refuse l’ancienne version (409)', async () => {
    const version = await versionOf('NouvelAn');
    const edits = { MainText1: { Size: '44' } };
    const saved = await request(app.baseUrl, '/api/themes/NouvelAn', {
      method: 'PUT',
      headers,
      body: { edits, version },
    });
    assert.equal(saved.status, 200);
    assert.equal(typeof saved.json.data.version, 'number');
    const text = await readFile(path.join(dirs.workDir, 'NouvelAn.ini'), 'utf8');
    assert.match(text, /\[MainText1\][^[]*Size\s*=\s*44/);
    assert.equal(saved.text.includes(dirs.workDir), false, 'aucun chemin du disque');

    const stale = await request(app.baseUrl, '/api/themes/NouvelAn', {
      method: 'PUT',
      headers,
      body: { edits, version: version - 1 },
    });
    assert.equal(stale.status, 409);
    assert.equal(stale.json.error.code, 'THEME_CHANGED_ON_DISK');
    assert.equal((await readdir(path.join(dirs.workDir, '..', 'backups'))).length, 1);
  });

  it('POST /api/themes/:theme/font-change propose les modifications sans rien écrire', async () => {
    const before = await readFile(path.join(dirs.workDir, 'NouvelAn.ini'), 'utf8');
    const change = await request(app.baseUrl, '/api/themes/NouvelAn/font-change', {
      method: 'POST',
      headers,
      body: { edits: {}, font: 2, from: null },
    });
    assert.equal(change.status, 200);
    assert.ok(change.json.data.texts > 0);
    for (const keys of Object.values(change.json.data.edits)) assert.deepEqual(keys, { Font: '2' });
    assert.equal(await readFile(path.join(dirs.workDir, 'NouvelAn.ini'), 'utf8'), before);

    const invalid = await request(app.baseUrl, '/api/themes/NouvelAn/font-change', {
      method: 'POST',
      headers,
      body: { font: -1 },
    });
    assert.equal(invalid.status, 400);
  });

  it('PUT : thème du jeu → 403 ; données invalides → 400 ; sans en-tête → 403', async () => {
    const readOnly = await request(app.baseUrl, '/api/themes/Modern', {
      method: 'PUT',
      headers,
      body: { edits: {}, version: await versionOf('Modern') },
    });
    assert.equal(readOnly.json.error.code, 'THEME_READ_ONLY');
    assert.equal(readOnly.status, 403);
    const invalid = await request(app.baseUrl, '/api/themes/NouvelAn', {
      method: 'PUT',
      headers,
      body: { edits: { MainText1: { Inherits: 'Button' } }, version: 1 },
    });
    assert.equal(invalid.json.error.code, 'INVALID_EDITS');
    const noHeader = await request(app.baseUrl, '/api/themes/NouvelAn', {
      method: 'PUT',
      body: { edits: {}, version: 1 },
    });
    assert.equal(noHeader.status, 403);
  });

  it('POST /copies crée un nouveau thème, visible dans la liste', async () => {
    const created = await request(app.baseUrl, '/api/themes/Modern/copies', {
      method: 'POST',
      headers,
      body: { name: ' Mon Modern ', edits: { Colors: {} } },
    });
    assert.equal(created.status, 200);
    assert.deepEqual(created.json.data, { name: 'Mon Modern' });
    const list = await request(app.baseUrl, '/api/themes');
    const copy = list.json.data.find((/** @type {any} */ t) => t.name === 'Mon Modern');
    assert.ok(copy);
    assert.equal(copy.isUsable, true);

    const duplicate = await request(app.baseUrl, '/api/themes/Modern/copies', {
      method: 'POST',
      headers,
      body: { name: 'mon modern' },
    });
    assert.equal(duplicate.status, 409);
    assert.equal(duplicate.json.error.code, 'THEME_ALREADY_EXISTS');
    const invalid = await request(app.baseUrl, '/api/themes/Modern/copies', {
      method: 'POST',
      headers,
      body: { name: '../x' },
    });
    assert.equal(invalid.json.error.code, 'INVALID_THEME_NAME');
  });

  it('fonds : liste, aperçu avec ?file=, image servie, enregistrement dans le skin', async () => {
    const list = await request(app.baseUrl, '/api/themes/NouvelAn/skins/2026/backgrounds');
    assert.equal(list.status, 200);
    assert.ok(
      list.json.data.some((/** @type {any} */ b) => b.value === '../Modern/[bg-main]blue.jpg'),
    );
    assert.equal(list.text.includes(dirs.workDir), false, 'aucun chemin du disque');

    const skinEdits = { Textures: { MainBG: '../Modern/[bg-main]blue.jpg' } };
    const preview = await request(app.baseUrl, '/api/themes/NouvelAn/preview', {
      method: 'POST',
      headers,
      body: { skin: '2026', edits: {}, skinEdits },
    });
    const main = preview.json.data.screens.main;
    assert.equal(main.file, '../Modern/[bg-main]blue.jpg');
    assert.match(main.url, /\?file=\.\.%2FModern%2F%5Bbg-main%5Dblue\.jpg$/);
    const image = await request(app.baseUrl, main.url);
    assert.equal(image.status, 200);
    const evil = await request(
      app.baseUrl,
      '/api/themes/NouvelAn/skins/2026/textures/MainBG?file=..%2F..%2Fsecret.txt',
    );
    assert.equal(evil.status, 400);
    const badEdits = await request(app.baseUrl, '/api/themes/NouvelAn/preview', {
      method: 'POST',
      headers,
      body: { edits: {}, skinEdits: { Textures: { Button: 'x.png' } } },
    });
    assert.equal(badEdits.status, 400);

    const { version, skinVersion } = preview.json.data;
    const saved = await request(app.baseUrl, '/api/themes/NouvelAn', {
      method: 'PUT',
      headers,
      body: { edits: {}, version, skin: '2026', skinEdits, skinVersion },
    });
    assert.equal(saved.status, 200);
    const text = await readFile(path.join(dirs.workDir, 'NouvelAn', '2026.ini'), 'utf8');
    assert.match(text, /MainBG\s*= \.\.\/Modern\/\[bg-main\]blue\.jpg/);
  });
});
