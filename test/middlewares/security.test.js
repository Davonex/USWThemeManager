// @ts-check
/**
 * Tests de sécurité de bout en bout : en-têtes, Host, origine des requêtes.
 */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { request } from '../helpers/httpClient.js';
import { startApp } from '../helpers/startApp.js';

describe('sécurité', () => {
  /** @type {Awaited<ReturnType<typeof startApp>>} */
  let app;
  before(async () => {
    app = await startApp();
  });
  after(() => app.close());

  it('ajoute les en-têtes de sécurité (CSP stricte, anti-iframe…)', async () => {
    const res = await request(app.baseUrl, '/');
    assert.equal(res.status, 200);
    assert.match(String(res.headers['content-security-policy']), /script-src 'self'/);
    assert.match(String(res.headers['content-security-policy']), /frame-ancestors 'none'/);
    assert.equal(res.headers['x-frame-options'], 'DENY');
    assert.equal(res.headers['x-content-type-options'], 'nosniff');
    assert.equal(res.headers['x-powered-by'], undefined);
  });

  it('sert Bootstrap en local (pas de CDN)', async () => {
    const res = await request(app.baseUrl, '/vendor/bootstrap/css/bootstrap.min.css');
    assert.equal(res.status, 200);
    assert.match(String(res.headers['content-type']), /text\/css/);
  });

  it('refuse un en-tête Host inconnu (DNS rebinding)', async () => {
    const res = await request(app.baseUrl, '/api/health', {
      headers: { host: 'evil.example:3001' },
    });
    assert.equal(res.status, 403);
    assert.equal(res.json.error.code, 'HOST_NOT_ALLOWED');
  });

  it('accepte localhost et [::1]', async () => {
    for (const host of ['localhost:3001', '[::1]:3001']) {
      const res = await request(app.baseUrl, '/api/health', { headers: { host } });
      assert.equal(res.status, 200, host);
    }
  });

  it('refuse une requête API venant d’un autre site', async () => {
    const bySite = await request(app.baseUrl, '/api/health', {
      headers: { 'sec-fetch-site': 'cross-site' },
    });
    assert.equal(bySite.status, 403);
    const byOrigin = await request(app.baseUrl, '/api/health', {
      headers: { origin: 'http://evil.example' },
    });
    assert.equal(byOrigin.status, 403);
    assert.equal(byOrigin.json.error.code, 'CROSS_ORIGIN_REQUEST');
  });

  it('exige l’en-tête X-USWTM-Request sur les écritures', async () => {
    const res = await request(app.baseUrl, '/api/health', { method: 'POST', body: {} });
    assert.equal(res.status, 403);
    assert.equal(res.json.error.code, 'CLIENT_HEADER_REQUIRED');
  });
});
