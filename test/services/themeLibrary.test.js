// @ts-check
import assert from 'node:assert/strict';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import { createThemeLibrary } from '../../src/services/themeLibrary.js';
import { createThemeDirs } from '../helpers/themeDirs.js';

const silentLogger = { warn() {} };

describe('themeLibrary', () => {
  /** @type {Awaited<ReturnType<typeof createThemeDirs>>} */
  let dirs;
  /** @type {ReturnType<typeof createThemeLibrary>} */
  let library;

  before(async () => {
    dirs = await createThemeDirs();
    await dirs.write('Vieux.ini', '[Theme]\nName = Vieux\nUS_Version = USD 100');
    await dirs.write('Orphelin.ini', '[Theme]\nUS_Version = USD 110\nBaseTheme = Absent');
    library = createThemeLibrary({
      themeDirs: [dirs.workDir, dirs.usdxThemes],
      logger: silentLogger,
    });
    await library.load();
  });
  after(() => dirs.cleanup());

  it('trouve les thèmes des deux dossiers et leurs skins', () => {
    const names = library.list().map((theme) => theme.header.name);
    assert.deepEqual(names.sort(), ['Modern', 'NouvelAn', 'Orphelin', 'Vieux']);
    const nouvelAn = library.findTheme('nouvelan');
    assert.ok(nouvelAn);
    assert.deepEqual(
      nouvelAn.skins.map((skin) => skin.name),
      ['2026'],
    );
    assert.deepEqual(nouvelAn.warnings, []);
    assert.equal(library.findSkin(nouvelAn, '2026')?.skin.defaultColor, 7);
  });

  it('signale les thèmes que USDX ignorerait', () => {
    const vieux = library.findTheme('Vieux');
    assert.deepEqual(
      vieux?.warnings.map((warning) => warning.code),
      ['THEME_VERSION_UNSUPPORTED', 'THEME_WITHOUT_SKIN'],
    );
    const orphelin = library.findTheme('Orphelin');
    assert.ok(orphelin?.warnings.some((warning) => warning.code === 'BASE_THEME_NOT_FOUND'));
  });

  it('locateTexture : image du skin, ou même chemin relatif dans un autre dossier', async () => {
    const nouvelAn = /** @type {any} */ (library.findTheme('NouvelAn'));
    const skin = nouvelAn.skins[0];
    assert.equal(
      await library.locateTexture(skin, '[bg-main]2026.jpg'),
      path.join(dirs.workDir, 'NouvelAn', '[bg-main]2026.jpg'),
    );
    assert.equal(
      await library.locateTexture(skin, '../Modern/[main]button.png'),
      path.join(dirs.usdxThemes, 'Modern', '[main]button.png'),
    );
  });

  it('locateTexture : null si absent ou hors des dossiers de thèmes', async () => {
    const skin = /** @type {any} */ (library.findTheme('NouvelAn')).skins[0];
    assert.equal(await library.locateTexture(skin, '[bg-main]absente.jpg'), null);
    assert.equal(await library.locateTexture(skin, '../../secret.txt'), null);
    assert.equal(await library.locateTexture(skin, path.resolve('/etc/passwd')), null);
  });

  it('un thème du dossier de travail masque celui du jeu de même nom', async () => {
    await dirs.write('Modern.ini', '[Theme]\nName = Modern\nCreator = Copie\nUS_Version = USD 110');
    await library.load();
    assert.equal(library.findTheme('Modern')?.header.creator, 'Copie');
    assert.equal(library.findTheme('Modern')?.skins.length, 1);
  });

  it('dossier illisible : liste vide, sans erreur', async () => {
    const warnings = [];
    const empty = createThemeLibrary({
      themeDirs: [path.join(dirs.workDir, 'nexiste-pas')],
      logger: { warn: (/** @type {string} */ message) => warnings.push(message) },
    });
    await empty.load();
    assert.deepEqual(empty.list(), []);
    assert.equal(warnings.length, 1);
  });
});
