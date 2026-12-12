// @ts-check
import assert from 'node:assert/strict';
import path from 'node:path';
import { describe, it } from 'node:test';
import { isLoopbackHost, loadConfig } from '../../src/config/index.js';

describe('loadConfig', () => {
  it('valeurs par défaut : port 3001, 127.0.0.1, aucun dossier', () => {
    const config = loadConfig({});
    assert.equal(config.port, 3001);
    assert.equal(config.host, '127.0.0.1');
    assert.equal(config.usdxDir, null);
    assert.deepEqual(config.themeDirs, []);
    assert.equal(config.fontsDir, null);
    assert.equal(config.languagesDir, null);
  });

  it('refuse un port invalide', () => {
    assert.throws(() => loadConfig({ PORT: 'abc' }), /Invalid PORT/);
    assert.throws(() => loadConfig({ PORT: '70000' }), /Invalid PORT/);
  });

  it('refuse une écoute sur le réseau (v1 : ce PC uniquement)', () => {
    assert.throws(() => loadConfig({ HOST: '0.0.0.0' }), /only listens on this PC/);
    assert.equal(loadConfig({ HOST: 'localhost' }).host, 'localhost');
  });

  it('déduit themes, fonts et languages de USDX_DIR', () => {
    const usdx = path.resolve('/usdx/game');
    const config = loadConfig({ USDX_DIR: usdx });
    assert.equal(config.usdxDir, usdx);
    assert.deepEqual(config.themeDirs, [path.join(usdx, 'themes')]);
    assert.equal(config.fontsDir, path.join(usdx, 'fonts'));
    assert.equal(config.languagesDir, path.join(usdx, 'languages'));
  });

  it('THEMES_DIR passe avant USDX_DIR\\themes', () => {
    const usdx = path.resolve('/usdx');
    const work = path.resolve('/travail/themes');
    const config = loadConfig({ USDX_DIR: usdx, THEMES_DIR: work });
    assert.deepEqual(config.themeDirs, [work, path.join(usdx, 'themes')]);
  });

  it('pas de doublon si THEMES_DIR = USDX_DIR\\themes (casse ignorée)', () => {
    const usdx = path.resolve('/usdx');
    const config = loadConfig({
      USDX_DIR: usdx,
      THEMES_DIR: path.join(usdx, 'themes').toUpperCase(),
    });
    assert.equal(config.themeDirs.length, 1);
  });

  it('GAME_THEMES_DIR : APPDATA par défaut, imposé, jamais dans le jeu ni le dossier de travail', () => {
    const appData = path.resolve('/Users/davo/AppData/Roaming');
    const usdx = path.resolve('/usdx');
    const work = path.resolve('/travail/themes');
    assert.equal(loadConfig({}).gameThemesDir, null);
    assert.equal(
      loadConfig({ APPDATA: appData, USDX_DIR: usdx, THEMES_DIR: work }).gameThemesDir,
      path.join(appData, 'ultrastardx', 'themes'),
    );
    const chosen = path.resolve('/jeu/themes');
    assert.equal(loadConfig({ GAME_THEMES_DIR: chosen }).gameThemesDir, chosen);
    // Par défaut au mauvais endroit : simplement désactivé.
    assert.equal(
      loadConfig({ APPDATA: appData, THEMES_DIR: path.join(appData, 'ultrastardx', 'themes') })
        .gameThemesDir,
      null,
    );
    assert.throws(
      () => loadConfig({ USDX_DIR: usdx, GAME_THEMES_DIR: path.join(usdx, 'themes') }),
      /GAME_THEMES_DIR must not be inside or around USDX_DIR/,
    );
    assert.throws(
      () => loadConfig({ THEMES_DIR: work, GAME_THEMES_DIR: path.dirname(work) }),
      /around THEMES_DIR/,
    );
  });

  it('ignore les variables vides ou faites d’espaces', () => {
    assert.deepEqual(loadConfig({ USDX_DIR: '  ', THEMES_DIR: '' }).themeDirs, []);
  });

  it('lit ALLOWED_HOSTS', () => {
    assert.deepEqual(loadConfig({ ALLOWED_HOSTS: ' Karaoke.lan , ,pc' }).allowedHosts, [
      'karaoke.lan',
      'pc',
    ]);
  });
  it('COLOR_SETS_DIR dans USDX_DIR ou THEMES_DIR : refusé au démarrage', () => {
    const themes = path.resolve('travail-themes');
    const usdx = path.resolve('jeu-usdx');
    assert.throws(
      () => loadConfig({ THEMES_DIR: themes, COLOR_SETS_DIR: themes }),
      /COLOR_SETS_DIR/,
    );
    assert.throws(
      () => loadConfig({ USDX_DIR: usdx, COLOR_SETS_DIR: path.join(usdx, 'jeux') }),
      /COLOR_SETS_DIR/,
    );
    assert.doesNotThrow(() =>
      loadConfig({ THEMES_DIR: themes, COLOR_SETS_DIR: path.resolve('jeux') }),
    );
  });
});

describe('isLoopbackHost', () => {
  it('reconnaît les adresses locales', () => {
    for (const host of ['127.0.0.1', 'localhost', '::1', '[::1]', 'LOCALHOST']) {
      assert.ok(isLoopbackHost(host), host);
    }
    assert.equal(isLoopbackHost('0.0.0.0'), false);
  });
  it('COLOR_SETS_DIR : dossier color-sets de l’outil par défaut', () => {
    const config = loadConfig({});
    assert.equal(path.basename(config.colorSetsDir), 'color-sets');
    assert.ok(path.isAbsolute(config.colorSetsDir));
    const custom = path.resolve('jeux');
    assert.equal(loadConfig({ COLOR_SETS_DIR: ` ${custom} ` }).colorSetsDir, custom);
  });
});
