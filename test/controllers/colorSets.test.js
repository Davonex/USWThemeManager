// @ts-check
import assert from 'node:assert/strict';
import { readdir } from 'node:fs/promises';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import { request } from '../helpers/httpClient.js';
import { startApp } from '../helpers/startApp.js';
import { createThemeDirs } from '../helpers/themeDirs.js';

const headers = { 'x-uswtm-request': '1' };

describe('API des jeux de couleurs', () => {
  /** @type {Awaited<ReturnType<typeof createThemeDirs>>} */
  let dirs;
  /** @type {Awaited<ReturnType<typeof startApp>>} */
  let app;
  /** @type {string} */
  let setsDir;

  before(async () => {
    dirs = await createThemeDirs();
    setsDir = path.join(dirs.workDir, '..', 'color-sets');
    app = await startApp({
      USDX_DIR: dirs.usdxDir,
      THEMES_DIR: dirs.workDir,
      BACKUP_DIR: path.join(dirs.workDir, '..', 'backups'),
      COLOR_SETS_DIR: setsDir,
    });
  });
  after(async () => {
    await app.close();
    await dirs.cleanup();
  });

  /**
   * @param {string} name
   * @param {unknown} colors
   */
  const put = (name, colors) =>
    request(app.baseUrl, `/api/color-sets/${name}`, { method: 'PUT', headers, body: { colors } });

  it('GET /api/themes/:theme/colors : signature de couleurs', async () => {
    const nouvelAn = await request(app.baseUrl, '/api/themes/NouvelAn/colors', { headers });
    assert.equal(nouvelAn.status, 200);
    assert.deepEqual(nouvelAn.json.data.colors, { NA_Principal: [212, 175, 55] });
    const modern = await request(app.baseUrl, '/api/themes/Modern/colors', { headers });
    assert.deepEqual(Object.keys(modern.json.data.colors), ['White', 'DarkRed', 'Black', 'Gold']);
    const unknown = await request(app.baseUrl, '/api/themes/Absent/colors', { headers });
    assert.equal(unknown.status, 404);
  });

  it('PUT puis GET, puis DELETE', async () => {
    const saved = await put('Or et nuit', { NA_Principal: [212, 175, 55] });
    assert.equal(saved.status, 200);
    assert.deepEqual(saved.json.data, { name: 'Or et nuit' });
    const list = await request(app.baseUrl, '/api/color-sets', { headers });
    assert.deepEqual(list.json.data.sets, [
      { name: 'Or et nuit', colors: { NA_Principal: [212, 175, 55] } },
    ]);
    const removed = await request(app.baseUrl, '/api/color-sets/Or%20et%20nuit', {
      method: 'DELETE',
      headers,
      body: {},
    });
    assert.equal(removed.status, 200);
    const again = await request(app.baseUrl, '/api/color-sets/Or%20et%20nuit', {
      method: 'DELETE',
      headers,
      body: {},
    });
    assert.equal(again.status, 404);
    assert.deepEqual(
      (await request(app.baseUrl, '/api/color-sets', { headers })).json.data.sets,
      [],
    );
  });

  it('couleurs et noms refusés : 400, rien n’est écrit', async () => {
    assert.equal((await put('Essai', 'rouge')).status, 400);
    assert.equal((await put('Essai', { Or: [256, 0, 0] })).status, 400);
    assert.equal((await put('Essai', { ColorDark: [1, 2, 3] })).status, 400);
    const traversal = await put('..%2Fx', { Or: [1, 2, 3] });
    assert.equal(traversal.status, 400);
    assert.equal(traversal.json.error.code, 'INVALID_NAME');
    assert.deepEqual((await readdir(path.join(dirs.workDir, '..'))).includes('x.ini'), false);
  });

  it('sans l’en-tête anti-CSRF : refusé', async () => {
    const refused = await request(app.baseUrl, '/api/color-sets/Essai', {
      method: 'PUT',
      body: { colors: { Or: [1, 2, 3] } },
    });
    assert.notEqual(refused.status, 200);
  });
});
