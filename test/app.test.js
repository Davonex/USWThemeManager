// @ts-check
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { startApp } from './helpers/startApp.js';

describe('API', () => {
  /** @type {Awaited<ReturnType<typeof startApp>>} */
  let app;
  before(async () => {
    app = await startApp();
  });
  after(() => app.close());

  it('GET /api/health répond ok avec la version', async () => {
    const res = await fetch(`${app.baseUrl}/api/health`);
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.status, 'ok');
    assert.match(body.version, /^\d+\.\d+\.\d+/);
  });

  it('route API inconnue → 404 JSON', async () => {
    const res = await fetch(`${app.baseUrl}/api/nexiste-pas`);
    assert.equal(res.status, 404);
    assert.equal((await res.json()).error.code, 'ROUTE_NOT_FOUND');
  });

  it('sert la page et les fichiers de langue', async () => {
    const page = await fetch(`${app.baseUrl}/`);
    assert.equal(page.status, 200);
    assert.match(await page.text(), /id="preview-canvas"/);
    const locale = await fetch(`${app.baseUrl}/locales/fr.json`);
    assert.equal(locale.status, 200);
  });
});
