// @ts-check
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { after, beforeEach, describe, it } from 'node:test';
import { createImageCheck } from '../../src/services/imageCheck.js';
import { createThemeLibrary } from '../../src/services/themeLibrary.js';
import { createThemeDirs } from '../helpers/themeDirs.js';

const silent = { warn() {} };

describe('imageCheck', () => {
  /** @type {Awaited<ReturnType<typeof createThemeDirs>>} */
  let dirs;
  /** @type {import('../../src/services/themeLibrary.js').ThemeLibrary} */
  let library;
  /** @type {import('../../src/services/imageCheck.js').ImageCheck} */
  let checker;
  /** @type {Array<() => Promise<void>>} */
  const cleanups = [];

  beforeEach(async () => {
    dirs = await createThemeDirs();
    cleanups.push(dirs.cleanup);
    library = createThemeLibrary({
      themeDirs: [dirs.workDir, dirs.usdxThemes],
      writableDir: dirs.workDir,
      logger: silent,
    });
    await library.load();
    checker = createImageCheck({ library });
  });
  after(async () => {
    for (const cleanup of cleanups) await cleanup();
  });

  const theme = (/** @type {string} */ name) => {
    const found = library.findTheme(name);
    assert.ok(found);
    return found;
  };

  it('NouvelAn : vidéo absente utilisée, images inutilisées, texture non déclarée', async () => {
    const [report] = await checker.check(theme('NouvelAn'));
    assert.equal(report.skin, '2026');
    /** @param {string} name */
    const byName = (name) => report.images.find((item) => item.texture === name);
    assert.deepEqual(byName('OptionsBG'), {
      texture: 'OptionsBG',
      file: '../Modern/[bg-video]ribbon.mov',
      verdict: 'fix',
      uses: [{ screen: 'options', section: 'OptionsBackground' }],
    });
    assert.deepEqual(byName('Missing'), {
      texture: 'Missing',
      file: '[bg-main]absente.jpg',
      verdict: 'harmless',
      uses: [],
    });
    assert.deepEqual(byName('Escape'), {
      texture: 'Escape',
      file: '../../../secret.txt',
      verdict: 'harmless',
      uses: [],
    });
    assert.deepEqual(byName('MainIcon'), {
      texture: 'MainIcon',
      file: null,
      verdict: 'fix',
      uses: [
        { screen: 'main', section: 'MainStatic1' },
        { screen: 'name', section: 'NameStatic1' },
        { screen: 'about', section: 'AboutMainStatic1' },
      ],
    });
    // Trouvées (dans le skin ou dans Modern du jeu) : absentes du rapport.
    assert.equal(byName('Button'), undefined);
    assert.equal(byName('MainBG'), undefined);
  });

  it('BaseTheme introuvable : contrôle sur le thème seul, sans erreur', async () => {
    await mkdir(path.join(dirs.workDir, 'Seul'));
    await dirs.write(
      'Seul.ini',
      '[Theme]\nName = Seul\nUS_Version = USD 110\nBaseTheme = Absent\nDefaultSkin = S\n' +
        '[MainBackground]\nTex = MainBG\n',
    );
    await dirs.write(
      'Seul/S.ini',
      '[Skin]\nTheme = Seul\nName = S\n[Textures]\nMainBG = absente.jpg\n',
    );
    await library.load();
    const [report] = await checker.check(theme('Seul'));
    assert.deepEqual(
      report.images.find((item) => item.texture === 'MainBG'),
      {
        texture: 'MainBG',
        file: 'absente.jpg',
        verdict: 'fix',
        uses: [{ screen: 'main', section: 'MainBackground' }],
      },
    );
  });
});
