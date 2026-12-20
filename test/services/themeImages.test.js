// @ts-check
import assert from 'node:assert/strict';
import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { after, beforeEach, describe, it } from 'node:test';
import { parseIni } from '../../src/parsers/iniFile.js';
import { parseSkin } from '../../src/parsers/skinFile.js';
import { applyEdits } from '../../src/parsers/themeEdits.js';
import { createImageFiles } from '../../src/services/imageFiles.js';
import { createThemeImages } from '../../src/services/themeImages.js';
import { createThemeLibrary } from '../../src/services/themeLibrary.js';
import { createThemeDirs } from '../helpers/themeDirs.js';

const silent = { warn() {} };

describe('themeImages', () => {
  /** @type {Awaited<ReturnType<typeof createThemeDirs>>} */
  let dirs;
  /** @type {import('../../src/services/themeLibrary.js').ThemeLibrary} */
  let library;
  /** @type {import('../../src/services/themeImages.js').ThemeImages} */
  let images;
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
    images = createThemeImages({ library, imageFiles: createImageFiles() });
  });
  after(async () => {
    for (const cleanup of cleanups) await cleanup();
  });

  const theme = (/** @type {string} */ name) => {
    const found = library.findTheme(name);
    assert.ok(found);
    return found;
  };

  /**
   * Rapport d'un thème, pour son premier skin (modifications du skin en attente possibles).
   * @param {string} name
   * @param {import('../../src/parsers/themeEdits.js').ThemeEdits} [skinEdits]
   */
  const reportOf = (name, skinEdits = {}) => {
    const found = theme(name);
    const entry = found.skins[0];
    const base = found.header.baseTheme ? library.findTheme(found.header.baseTheme) : null;
    const skin =
      Object.keys(skinEdits).length === 0
        ? entry.skin
        : parseSkin(parseIni(applyEdits(entry.text, skinEdits, null)));
    return images.report(found, entry, {
      themeIni: found.ini,
      baseIni: base?.ini ?? null,
      skin,
      baseFolder: base ? 'Modern' : '',
    });
  };

  it('NouvelAn : vidéo absente utilisée, images inutilisées, texture non déclarée', async () => {
    const {
      missing: [report],
    } = await reportOf('NouvelAn');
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

  it('images prises dans un autre thème : signalées, trouvées dans le jeu ou non', async () => {
    // Thème « Deluxe » présent seulement dans le dossier des thèmes du jeu.
    await mkdir(path.join(dirs.usdxThemes, 'Deluxe'));
    await writeFile(path.join(dirs.usdxThemes, 'Deluxe', 'x.png'), 'png');
    const entry = theme('NouvelAn').skins[0];
    const text = await readFile(entry.file, 'utf8');
    await writeFile(
      entry.file,
      text.replace(
        '[Textures]',
        '[Textures]\r\nX1 = ../Deluxe/x.png\r\nX2 = ..\\Deluxe\\absente.png',
      ),
    );
    await library.load();
    const { borrowed } = await reportOf('NouvelAn');
    assert.deepEqual(
      borrowed.map(({ texture, folder, file, found }) => ({ texture, folder, file, found })),
      [
        { texture: 'X1', folder: 'Deluxe', file: 'x.png', found: true },
        { texture: 'X2', folder: 'Deluxe', file: 'absente.png', found: false },
      ],
    );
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
    const {
      missing: [report],
      images: list,
    } = await reportOf('Seul');
    assert.deepEqual(list, []);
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

  it('NouvelAn : image du dossier non nommée → inutilisée ; copie identique → doublon', async () => {
    const folder = path.join(dirs.workDir, 'NouvelAn');
    await copyFile(path.join(folder, '[bg-main]2026.jpg'), path.join(folder, '[bg-main]copie.jpg'));
    const { images: list } = await reportOf('NouvelAn');
    const own = list.filter((image) => image.group === 'theme');
    assert.deepEqual(
      own.map((image) => [image.value, image.uses.length, image.duplicateOf]),
      [
        ['[bg-main]2026.jpg', 1, null],
        ['[bg-main]copie.jpg', 0, '[bg-main]2026.jpg'],
      ],
    );
    // Images de Modern (dans le jeu) : groupe de base, celles nommées par le skin utilisées.
    const button = list.find((image) => image.value === '../Modern/[main]button.png');
    assert.equal(button?.group, 'base');
    assert.equal(button?.uses[0].texture, 'Button');
  });

  it("modification en attente : la nouvelle image utilisée, l'ancienne inutilisée", async () => {
    const { images: list } = await reportOf('NouvelAn', {
      Textures: { MainBG: '../Modern/[bg-main]blue.jpg' },
    });
    const value = (/** @type {string} */ name) => list.find((image) => image.value === name);
    assert.equal(value('[bg-main]2026.jpg')?.uses.length, 0);
    assert.equal(value('../Modern/[bg-main]blue.jpg')?.uses[0].texture, 'MainBG');
  });
});
