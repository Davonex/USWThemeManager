// @ts-check
import assert from 'node:assert/strict';
import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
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
    assert.match(main.url, /\?file=\.\.%2FModern%2F%5Bbg-main%5Dblue\.jpg&t=\d+$/);
    const image = await request(app.baseUrl, main.url);
    assert.equal(image.status, 200);
    const evil = await request(
      app.baseUrl,
      '/api/themes/NouvelAn/skins/2026/textures/MainBG?file=..%2F..%2Fsecret.txt',
    );
    assert.equal(evil.status, 400);
    // Vignette de la fenêtre Images du thème : l'élément peut utiliser une texture partagée
    // (« Button » de Modern) ; seul le fichier proposé compte.
    const shared = await request(
      app.baseUrl,
      '/api/themes/NouvelAn/skins/2026/textures/Button?file=..%2FModern%2F%5Bbg-main%5Dblue.jpg',
    );
    assert.equal(shared.status, 200);
    const sharedEvil = await request(
      app.baseUrl,
      '/api/themes/NouvelAn/skins/2026/textures/Button?file=..%2F..%2Fsecret.txt',
    );
    assert.equal(sharedEvil.status, 400);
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

describe('API d’import d’une image de fond', () => {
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

  /** PNG minimal : signature + bloc IHDR (taille seule), en base64. */
  const pngBase64 = (/** @type {number} */ width, /** @type {number} */ height) => {
    const bytes = new Uint8Array(8 + 4 + 4 + 8 + 5);
    bytes.set([
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0x0d, 0x49, 0x48, 0x44, 0x52,
    ]);
    const view = new DataView(bytes.buffer);
    view.setUint32(16, width);
    view.setUint32(20, height);
    return Buffer.from(bytes).toString('base64');
  };

  /** PNG valide (en-tête seul) suivi de zéros, jusqu'à `size` octets, en base64. */
  const paddedPngBase64 = (/** @type {number} */ size) => {
    const head = Buffer.from(pngBase64(1024, 768), 'base64');
    return Buffer.concat([head, Buffer.alloc(size - head.length)]).toString('base64');
  };

  /**
   * @param {string} skin
   * @param {unknown} body
   */
  const post = (skin, body) =>
    request(app.baseUrl, `/api/themes/NouvelAn/skins/${skin}/backgrounds`, {
      method: 'POST',
      headers,
      body,
    });

  it('importe une image, qui apparaît ensuite dans la liste des fonds', async () => {
    const result = await post('2026', {
      screen: 'loading',
      name: 'Neige',
      data: pngBase64(1024, 768),
    });
    assert.equal(result.status, 200);
    assert.equal(result.json.data.value, '[bg-load]Neige.png');
    assert.equal(result.json.data.width, 1024);
    assert.equal(result.text.includes(dirs.workDir), false, 'aucun chemin du disque');

    const list = await request(
      app.baseUrl,
      '/api/themes/NouvelAn/skins/2026/backgrounds?kind=screen',
    );
    assert.equal(list.status, 200);
    assert.ok(JSON.stringify(list.json.data).includes('[bg-load]Neige.png'));
  });

  it('refuse un thème du jeu (403)', async () => {
    const result = await request(app.baseUrl, '/api/themes/Modern/skins/Blue/backgrounds', {
      method: 'POST',
      headers,
      body: { screen: 'loading', name: 'Neige', data: pngBase64(1024, 768) },
    });
    assert.equal(result.status, 403);
    assert.equal(result.json.error.code, 'THEME_READ_ONLY');
  });

  it('refuse un écran inconnu, un nom absent ou des données illisibles (400)', async () => {
    const data = pngBase64(1024, 768);
    for (const body of [
      { screen: 'xxx', name: 'a', data },
      { screen: 'loading', name: 5, data },
      { screen: 'loading', name: 'a', data: 'pas du base64 !' },
      { screen: 'loading', name: 'a' },
      { screen: ['loading'], name: 'a', data },
    ]) {
      const result = await post('2026', body);
      assert.equal(result.status, 400);
      assert.equal(result.json.error.code, 'INVALID_REQUEST');
    }
  });

  it('accepte un corps de plus de 100 ko (analyseur JSON de la route)', async () => {
    const result = await post('2026', {
      screen: 'loading',
      name: 'Moyen',
      data: paddedPngBase64(300 * 1024),
    });
    assert.equal(result.status, 200);
    assert.equal(result.json.data.value, '[bg-load]Moyen.png');
  });

  it('refuse une image de plus de 20 Mo (413 IMAGE_TOO_LARGE)', async () => {
    const result = await post('2026', {
      screen: 'loading',
      name: 'Enorme',
      data: paddedPngBase64(21 * 1024 * 1024),
    });
    assert.equal(result.status, 413);
    assert.equal(result.json.error.code, 'IMAGE_TOO_LARGE');
  });

  it('refuse un corps de plus de 30 Mo (413 en JSON)', async () => {
    const result = await post('2026', {
      screen: 'loading',
      name: 'Gros',
      data: 'A'.repeat(31 * 1024 * 1024),
    });
    assert.equal(result.status, 413);
    assert.ok(result.json.error);
  });
});

describe('API d’import d’une image de bouton', () => {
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

  /** PNG valide (en-tête seul) suivi de zéros, jusqu'à `size` octets, en base64. */
  const pngBase64 = (/** @type {number} */ size = 33) => {
    const bytes = new Uint8Array(size);
    bytes.set([
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0x0d, 0x49, 0x48, 0x44, 0x52,
    ]);
    const view = new DataView(bytes.buffer);
    view.setUint32(16, 200);
    view.setUint32(20, 50);
    return Buffer.from(bytes).toString('base64');
  };

  /**
   * @param {string} theme
   * @param {string} skin
   * @param {unknown} body
   */
  const post = (theme, skin, body) =>
    request(app.baseUrl, `/api/themes/${theme}/skins/${skin}/button-images`, {
      method: 'POST',
      headers,
      body,
    });

  it('POST /icon-images : icône copiée sous [icon]<nom>.png', async () => {
    const result = await request(app.baseUrl, '/api/themes/NouvelAn/skins/2026/icon-images', {
      method: 'POST',
      headers,
      body: { name: 'PartyIcon', data: pngBase64() },
    });
    assert.equal(result.status, 200);
    assert.equal(result.json.data.value, '[icon]PartyIcon.png');
    const missing = await request(app.baseUrl, '/api/themes/NouvelAn/skins/2026/icon-images', {
      method: 'POST',
      headers,
      body: { name: 'PartyIcon' },
    });
    assert.equal(missing.status, 400);
  });

  it('importe un PNG (corps > 100 ko), qui apparaît ensuite dans la liste des images de bouton', async () => {
    const result = await post('NouvelAn', '2026', {
      screen: 'quit',
      name: 'Dore',
      data: pngBase64(300 * 1024),
    });
    assert.equal(result.status, 200);
    assert.deepEqual(result.json.data, {
      value: '[popup-question]Dore.png',
      width: 200,
      height: 50,
      reused: false,
      replaced: false,
      duplicateOf: null,
    });
    assert.equal(result.text.includes(dirs.workDir), false, 'aucun chemin du disque');

    const list = await request(
      app.baseUrl,
      '/api/themes/NouvelAn/skins/2026/backgrounds?kind=button',
    );
    assert.ok(JSON.stringify(list.json.data).includes('[popup-question]Dore.png'));
  });

  it('refuse un thème du jeu (403)', async () => {
    const result = await post('Modern', 'Blue', {
      screen: 'main',
      name: 'Dore',
      data: pngBase64(),
    });
    assert.equal(result.status, 403);
    assert.equal(result.json.error.code, 'THEME_READ_ONLY');
  });

  it('refuse un écran inconnu, un nom absent ou des données illisibles (400)', async () => {
    for (const body of [
      { screen: 'xxx', name: 'a', data: pngBase64() },
      { name: 'a', data: pngBase64() },
      { screen: 'main', name: 5, data: pngBase64() },
      { screen: 'main', name: 'a', data: 'pas du base64 !' },
      {},
    ]) {
      const result = await post('NouvelAn', '2026', body);
      assert.equal(result.status, 400);
      assert.equal(result.json.error.code, 'INVALID_REQUEST');
    }
  });
});

describe('API « Tester dans le jeu »', () => {
  /** @type {Awaited<ReturnType<typeof createThemeDirs>>} */
  let dirs;
  /** @type {Awaited<ReturnType<typeof startApp>>} */
  let app;
  let gameDir = '';

  before(async () => {
    dirs = await createThemeDirs();
    gameDir = path.join(dirs.workDir, '..', 'jeu-themes');
    app = await startApp({
      USDX_DIR: dirs.usdxDir,
      THEMES_DIR: dirs.workDir,
      BACKUP_DIR: path.join(dirs.workDir, '..', 'backups'),
      GAME_THEMES_DIR: gameDir,
    });
  });
  after(async () => {
    await app.close();
    await dirs.cleanup();
  });

  /** @param {unknown} body */
  const copy = (body) =>
    request(app.baseUrl, '/api/themes/NouvelAn/game-copy', { method: 'POST', headers, body });

  it('copie, puis 409 tant que « replace » n’est pas demandé ; requête invalide refusée', async () => {
    const first = await copy({});
    assert.equal(first.status, 200);
    assert.equal(first.json.data.theme, 'NouvelAn');
    assert.equal(first.json.data.replaced, false);
    assert.equal(first.text.includes(gameDir), false, 'aucun chemin du disque');
    assert.ok((await readdir(gameDir)).includes('NouvelAn.ini'));

    const again = await copy({ replace: false });
    assert.equal(again.status, 409);
    assert.equal(again.json.error.code, 'GAME_THEME_EXISTS');
    const replaced = await copy({ replace: true });
    assert.equal(replaced.json.data.replaced, true);

    assert.equal((await copy({ replace: 'oui' })).status, 400);
    const base = await request(app.baseUrl, '/api/themes/Modern/game-copy', {
      method: 'POST',
      headers,
      body: {},
    });
    assert.equal(base.status, 403);
  });
});

describe('API des actions sur les images du thème', () => {
  /** @type {Awaited<ReturnType<typeof createThemeDirs>>} */
  let dirs;
  /** @type {Awaited<ReturnType<typeof startApp>>} */
  let app;

  before(async () => {
    dirs = await createThemeDirs();
    await writeFile(path.join(dirs.workDir, 'NouvelAn', '[main]old.png'), 'x');
    await writeFile(path.join(dirs.workDir, 'NouvelAn', '[main]old2.png'), 'y');
    await writeFile(path.join(dirs.workDir, 'NouvelAn', '[main]avant.png'), 'z');
    await writeFile(path.join(dirs.workDir, 'NouvelAn', '[main]copie.png'), 'z');
    // Un autre thème du dossier de travail emprunte [main]old2.png.
    const header = (await readFile(path.join(dirs.workDir, 'NouvelAn.ini'), 'utf8')).replace(
      'Name = NouvelAn',
      'Name = Autre',
    );
    await writeFile(path.join(dirs.workDir, 'Autre.ini'), header);
    await mkdir(path.join(dirs.workDir, 'Autre'));
    await writeFile(
      path.join(dirs.workDir, 'Autre', '2026.ini'),
      '[Skin]\r\nTheme=Autre\r\nName=2026\r\n\r\n[Textures]\r\nX = ../NouvelAn/[main]old2.png\r\n',
    );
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

  /** @param {string} theme @param {unknown} body */
  const remove = (theme, body) =>
    request(app.baseUrl, `/api/themes/${theme}/images/delete`, { method: 'POST', headers, body });

  it('POST images/delete : 200, fichier supprimé', async () => {
    const result = await remove('NouvelAn', { files: ['[main]old.png'] });
    assert.equal(result.status, 200);
    assert.deepEqual(result.json.data, { deleted: ['[main]old.png'], removedTextures: [] });
    assert.equal(
      (await readdir(path.join(dirs.workDir, 'NouvelAn'))).includes('[main]old.png'),
      false,
    );
    assert.equal(result.text.includes(dirs.workDir), false, 'aucun chemin du disque');
  });

  it('corps invalide (files absent, pas un tableau) : 400', async () => {
    for (const body of [{}, { files: '[main]old2.png' }, { files: ['../x.png'] }]) {
      const result = await remove('NouvelAn', body);
      assert.equal(result.status, 400);
      assert.equal(result.json.error.code, 'INVALID_FILE_NAME');
    }
  });

  it('thème inconnu : 404', async () => {
    const result = await remove('Inconnu', { files: ['[main]old2.png'] });
    assert.equal(result.status, 404);
    assert.equal(result.json.error.code, 'THEME_NOT_FOUND');
  });

  it('erreur avec params : params renvoyés', async () => {
    const result = await remove('NouvelAn', { files: ['[main]old2.png'] });
    assert.equal(result.status, 409);
    assert.equal(result.json.error.code, 'IMAGE_USED_BY_OTHER_THEME');
    assert.deepEqual(result.json.error.params, { themes: 'Autre' });
  });

  /**
   * @param {string} action
   * @param {unknown} body
   */
  const post = (action, body) =>
    request(app.baseUrl, `/api/themes/NouvelAn/images/${action}`, {
      method: 'POST',
      headers,
      body,
    });

  it('POST images/rename : 200, fichier renommé ; nom invalide : 400', async () => {
    const result = await post('rename', { file: '[main]avant.png', name: '[main]apres.png' });
    assert.equal(result.status, 200);
    assert.deepEqual(result.json.data, {
      file: '[main]avant.png',
      renamed: '[main]apres.png',
      updatedTextures: [],
    });
    const files = await readdir(path.join(dirs.workDir, 'NouvelAn'));
    assert.equal(files.includes('[main]apres.png'), true);
    assert.equal(files.includes('[main]avant.png'), false);
    const invalid = await post('rename', { file: '[main]apres.png' });
    assert.equal(invalid.status, 400);
    assert.equal(invalid.json.error.code, 'INVALID_IMAGE_NAME');
  });

  it('POST images/copy-in : 400 si la liste est invalide, 404 si le chemin est inconnu', async () => {
    for (const body of [{}, { values: '../Deluxe/x.png' }, { values: [] }]) {
      const result = await post('copy-in', body);
      assert.equal(result.status, 400);
      assert.equal(result.json.error.code, 'INVALID_FILE_NAME');
    }
    const unknown = await post('copy-in', { values: ['../Deluxe/x.png'] });
    assert.equal(unknown.status, 404);
    assert.equal(unknown.json.error.code, 'IMAGE_NOT_FOUND');
    assert.deepEqual(unknown.json.error.params, { file: '../Deluxe/x.png' });
  });

  it('POST images/keep : 200, copie supprimée', async () => {
    const result = await post('keep', { file: '[main]apres.png', deleteCopies: true });
    assert.equal(result.status, 200);
    assert.deepEqual(result.json.data.deleted, ['[main]copie.png']);
    const again = await post('keep', { file: '[main]apres.png', deleteCopies: true });
    assert.equal(again.status, 409);
    assert.equal(again.json.error.code, 'IMAGE_NO_COPY');
  });
});
