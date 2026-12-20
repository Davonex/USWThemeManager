// @ts-check
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { request } from '../helpers/httpClient.js';
import { startApp } from '../helpers/startApp.js';
import { createThemeDirs } from '../helpers/themeDirs.js';

describe('API des thèmes', () => {
  /** @type {Awaited<ReturnType<typeof createThemeDirs>>} */
  let dirs;
  /** @type {Awaited<ReturnType<typeof startApp>>} */
  let app;

  before(async () => {
    dirs = await createThemeDirs();
    app = await startApp({ USDX_DIR: dirs.usdxDir, THEMES_DIR: dirs.workDir });
  });
  after(async () => {
    await app.close();
    await dirs.cleanup();
  });

  it('GET /api/themes liste les thèmes, sans chemin du disque', async () => {
    const res = await request(app.baseUrl, '/api/themes');
    assert.equal(res.status, 200);
    const nouvelAn = res.json.data.find((/** @type {any} */ t) => t.name === 'NouvelAn');
    assert.deepEqual(nouvelAn.skins, [{ name: '2026', defaultColor: 'Brown' }]);
    assert.equal(nouvelAn.isUsable, true);
    assert.equal(res.text.includes(dirs.workDir), false);
  });

  it('POST /skins/:skin/icons : icônes, écrans, sections remplacées et fichier en attente', async () => {
    /** @param {unknown} body */
    const icons = (body) =>
      request(app.baseUrl, '/api/themes/NouvelAn/skins/2026/icons', {
        method: 'POST',
        headers: { 'x-uswtm-request': '1' },
        body,
      });
    const plain = await icons({});
    assert.equal(plain.status, 200);
    const main = plain.json.data.find((/** @type {any} */ i) => i.texture === 'MainIcon');
    assert.deepEqual(
      main.uses.map((/** @type {any} */ use) => use.section),
      ['MainStatic1', 'NameStatic1', 'AboutMainStatic1'],
    );
    assert.deepEqual(main.overrides, []);

    const edited = await icons({
      edits: { MainStatic1: { Tex: 'MainStatic1Img' } },
      skinEdits: { Textures: { MainIcon: '../Modern/[icon]main.png' } },
    });
    const after = edited.json.data.find((/** @type {any} */ i) => i.texture === 'MainIcon');
    assert.equal(after.file, '../Modern/[icon]main.png');
    assert.deepEqual(after.overrides, [
      { section: 'MainStatic1', screen: 'main', texture: 'MainStatic1Img' },
    ]);

    const invalid = await icons({ skinEdits: { Textures: { Button: 'x.png' } } });
    assert.equal(invalid.status, 400);
  });

  it('GET /preview : teinte du skin par défaut, ou celle demandée', async () => {
    const byDefault = await request(app.baseUrl, '/api/themes/NouvelAn/preview');
    assert.equal(byDefault.status, 200);
    assert.equal(byDefault.json.data.color, 'Brown');
    const violet = await request(
      app.baseUrl,
      '/api/themes/NouvelAn/preview?skin=2026&color=violet',
    );
    assert.equal(violet.json.data.color, 'Violet');
    assert.deepEqual(violet.json.data.palette.ColorDark, [212, 71, 247]);
  });

  it('GET /preview ?rating= : image de la note choisie, 5 si la valeur est invalide', async () => {
    /** @param {string} query */
    const ratingTextures = async (query) => {
      const res = await request(app.baseUrl, `/api/themes/NouvelAn/preview${query}`);
      assert.equal(res.status, 200, query);
      return res.json.data.screens.score.elements
        .filter((/** @type {any} */ p) => p.editable?.kind === 'rating')
        .map((/** @type {any} */ p) => p.editable.texture);
    };
    assert.deepEqual(await ratingTextures('?rating=2'), ['Rating_2']);
    assert.deepEqual(await ratingTextures('?rating=abc'), ['Rating_5']);
    assert.deepEqual(await ratingTextures(''), ['Rating_5']);
  });

  it('GET /preview ?group= : groupe « Outils » ouvert, aucun si la valeur est invalide', async () => {
    /** @param {string} query */
    const hasStats = async (query) => {
      const res = await request(app.baseUrl, `/api/themes/NouvelAn/preview${query}`);
      assert.equal(res.status, 200, query);
      return res.json.data.screens.main.elements.some(
        (/** @type {any} */ p) => p.editable?.section === 'MainButtonStats',
      );
    };
    assert.equal(await hasStats('?group=1'), true);
    for (const query of ['?group=2', '?group=abc', '?group=1&group=1', '']) {
      assert.equal(await hasStats(query), false, query);
    }
  });

  /** @param {any} res @returns {string[]} Sections des images de note de l'écran Score. */
  const ratingSections = (res) =>
    res.json.data.screens.score.elements
      .filter((/** @type {any} */ p) => p.editable?.kind === 'rating')
      .map((/** @type {any} */ p) => p.editable.section);

  it('GET /preview ?players= : disposition demandée, 1 joueur si la valeur est invalide', async () => {
    const two = await request(app.baseUrl, '/api/themes/NouvelAn/preview?players=2');
    assert.equal(two.status, 200);
    assert.deepEqual(ratingSections(two), [
      'ScoreStaticRatingPicture2',
      'ScoreStaticRatingPicture3',
    ]);
    for (const query of ['?players=5', '?players=abc', '?players=', '?players=2&players=3', '']) {
      const res = await request(app.baseUrl, `/api/themes/NouvelAn/preview${query}`);
      assert.equal(res.status, 200, query);
      assert.deepEqual(ratingSections(res), ['ScoreStaticRatingPicture1'], query);
    }
  });

  it('POST /preview { players, edits } : disposition demandée avec les modifications', async () => {
    const res = await request(app.baseUrl, '/api/themes/NouvelAn/preview', {
      method: 'POST',
      headers: { 'x-uswtm-request': '1' },
      body: { players: 2, edits: { ScoreStaticRatingPicture3: { X: '600' } } },
    });
    assert.equal(res.status, 200);
    assert.deepEqual(ratingSections(res), [
      'ScoreStaticRatingPicture2',
      'ScoreStaticRatingPicture3',
    ]);
    const third = res.json.data.screens.score.elements.find(
      (/** @type {any} */ p) => p.editable?.section === 'ScoreStaticRatingPicture3',
    );
    assert.equal(third.editable.x, 600);
  });

  it('POST /pinned-edit : la clé Parent (groupe de boutons) est acceptée', async () => {
    const res = await request(app.baseUrl, '/api/themes/NouvelAn/pinned-edit', {
      method: 'POST',
      headers: { 'x-uswtm-request': '1' },
      body: { edits: {}, section: 'MainButtonStats', key: 'Parent', value: '0' },
    });
    assert.equal(res.status, 200);
    assert.deepEqual(res.json.data.MainButtonStats, { Parent: '0' });
  });

  it('GET /preview : erreurs 400 / 404', async () => {
    const cases = [
      ['/api/themes/NouvelAn/preview?color=Champagne', 400, 'INVALID_COLOR_NAME'],
      ['/api/themes/Absent/preview', 404, 'THEME_NOT_FOUND'],
      ['/api/themes/NouvelAn/preview?skin=Absent', 404, 'SKIN_NOT_FOUND'],
      ['/api/themes/NouvelAn/preview?skin=a&skin=b', 400, 'INVALID_REQUEST'],
    ];
    for (const [url, status, code] of cases) {
      const res = await request(app.baseUrl, String(url));
      assert.equal(res.status, status, String(url));
      assert.equal(res.json.error.code, code, String(url));
    }
  });

  it('GET /api/languages et ?lang= : textes du jeu dans la langue choisie', async () => {
    const languages = await request(app.baseUrl, '/api/languages');
    assert.deepEqual(languages.json.data, ['English', 'French']);
    const res = await request(app.baseUrl, '/api/themes/Modern/preview?lang=french');
    const texts = res.json.data.screens.main.elements
      .filter((/** @type {any} */ p) => p.kind === 'text')
      .map((/** @type {any} */ p) => p.text);
    assert.ok(texts.includes('Menu principal'));
    const unknown = await request(app.baseUrl, '/api/themes/Modern/preview?lang=Klingon');
    assert.equal(unknown.status, 404);
    assert.equal(unknown.json.error.code, 'LANGUAGE_NOT_FOUND');
  });

  it('POST /preview : aperçu avec modifications non enregistrées', async () => {
    const headers = { 'x-uswtm-request': '1' };
    const res = await request(app.baseUrl, '/api/themes/NouvelAn/preview', {
      method: 'POST',
      headers,
      body: {
        lang: 'French',
        edits: { MainText1: { Size: '60' }, Colors: { NA_Principal: '1 2 3' } },
      },
    });
    assert.equal(res.status, 200);
    const title = res.json.data.screens.main.elements.find(
      (/** @type {any} */ p) => p.kind === 'text' && p.section === 'MainText1',
    );
    assert.equal(title.size, 60);
    assert.deepEqual(res.json.data.themeColors.NA_Principal, [1, 2, 3]);
    assert.equal(res.json.data.isWritable, true);
    assert.equal(typeof res.json.data.version, 'number');
  });

  it('POST /preview : modifications invalides → 400 ; sans en-tête X-USWTM-Request → 403', async () => {
    const invalid = await request(app.baseUrl, '/api/themes/NouvelAn/preview', {
      method: 'POST',
      headers: { 'x-uswtm-request': '1' },
      body: { edits: { MainText1: { Inherits: 'Button' } } },
    });
    assert.equal(invalid.status, 400);
    assert.equal(invalid.json.error.code, 'INVALID_EDITS');
    const noHeader = await request(app.baseUrl, '/api/themes/NouvelAn/preview', {
      method: 'POST',
      body: {},
    });
    assert.equal(noHeader.status, 403);
  });

  it('GET /textures : sert l’image, du skin ou de Modern', async () => {
    for (const texture of ['MainBG', 'LoadingBG', 'Button']) {
      const res = await request(app.baseUrl, `/api/themes/NouvelAn/skins/2026/textures/${texture}`);
      assert.equal(res.status, 200, texture);
      assert.match(String(res.headers['content-type']), /^image\//, texture);
    }
  });

  it('GET /textures : 404 si inconnue, absente ou hors des dossiers', async () => {
    for (const texture of ['Inconnue', 'Missing', 'Escape', '..%2F..%2Fsecret.txt']) {
      const res = await request(app.baseUrl, `/api/themes/NouvelAn/skins/2026/textures/${texture}`);
      assert.equal(res.status, 404, texture);
    }
  });

  it('POST /skins/:skin/images : images, usages et manquantes, sans chemin du disque', async () => {
    /** @param {unknown} body */
    const images = (body) =>
      request(app.baseUrl, '/api/themes/NouvelAn/skins/2026/images', {
        method: 'POST',
        headers: { 'x-uswtm-request': '1' },
        body,
      });
    const res = await images({});
    assert.equal(res.status, 200);
    const own = res.json.data.images.find(
      (/** @type {any} */ image) => image.value === '[bg-main]2026.jpg',
    );
    assert.equal(own.uses[0].texture, 'MainBG');
    const [report] = res.json.data.missing;
    assert.equal(report.skin, '2026');
    assert.ok(report.images.some((/** @type {any} */ i) => i.texture === 'OptionsBG'));
    assert.equal(res.text.includes(dirs.workDir), false);

    const bad = await images({ skinEdits: { Textures: { Button: 'x.png' } } });
    assert.equal(bad.status, 400);
  });

  it('POST /skins/:skin/images : thème inconnu → 404 ; ancienne route image-check retirée', async () => {
    const res = await request(app.baseUrl, '/api/themes/Inconnu/skins/2026/images', {
      method: 'POST',
      headers: { 'x-uswtm-request': '1' },
      body: {},
    });
    assert.equal(res.status, 404);
    assert.equal(res.json.error.code, 'THEME_NOT_FOUND');
    const old = await request(app.baseUrl, '/api/themes/NouvelAn/image-check');
    assert.equal(old.status, 404);
  });
});
