// @ts-check
import assert from 'node:assert/strict';
import { copyFile, mkdir, readFile, stat, utimes, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { after, beforeEach, describe, it } from 'node:test';
import { createImageActions } from '../../src/services/imageActions.js';
import { createImageFiles } from '../../src/services/imageFiles.js';
import { createThemeImages } from '../../src/services/themeImages.js';
import { createThemeLibrary } from '../../src/services/themeLibrary.js';
import { createThemeDirs } from '../helpers/themeDirs.js';

const silent = { warn() {} };
/** Dossier de sauvegarde daté, pour `now` ci-dessous. */
const STAMP = '2026-12-20_10-15-00';

/** @param {string} file */
const exists = (file) =>
  stat(file).then(
    () => true,
    () => false,
  );

describe('imageActions', () => {
  /** @type {Awaited<ReturnType<typeof createThemeDirs>>} */
  let dirs;
  /** @type {import('../../src/services/themeLibrary.js').ThemeLibrary} */
  let library;
  /** @type {import('../../src/services/imageActions.js').ImageActions} */
  let actions;
  let backupDir = '';
  /** @type {Array<() => Promise<void>>} */
  const cleanups = [];

  /** Dossier du thème NouvelAn dans le dossier de travail. */
  const folder = () => path.join(dirs.workDir, 'NouvelAn');
  const skinFile = () => path.join(folder(), '2026.ini');

  /** @param {string} line  Ligne ajoutée à [Textures] du skin 2026. */
  async function addSkinLine(line) {
    const text = await readFile(skinFile(), 'utf8');
    await writeFile(skinFile(), `${text}${line}\r\n`);
  }

  beforeEach(async () => {
    dirs = await createThemeDirs();
    cleanups.push(dirs.cleanup);
    backupDir = path.join(dirs.workDir, '..', 'backups');
    await writeFile(path.join(folder(), '[main]old.png'), 'ancienne image');
    await addSkinLine('OldTex = [main]old.png');
    library = createThemeLibrary({
      themeDirs: [dirs.workDir, dirs.usdxThemes],
      writableDir: dirs.workDir,
      logger: silent,
    });
    await library.load();
    const imageFiles = createImageFiles();
    actions = createImageActions({
      library,
      themeImages: createThemeImages({ library, imageFiles }),
      imageFiles,
      backupDir,
      now: () => new Date('2026-12-20T10:15:00.000Z'),
    });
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
   * @param {Promise<unknown>} promise
   * @param {string} code
   * @param {number} status
   */
  const rejectsWith = (promise, code, status) =>
    assert.rejects(promise, (/** @type {any} */ error) => {
      assert.equal(error.code, code);
      assert.equal(error.status, status);
      return true;
    });

  it('supprime une image inutilisée, copie gardée, ligne du skin retirée', async () => {
    const skinBefore = await readFile(skinFile(), 'utf8');
    const result = await actions.deleteImages(theme('NouvelAn'), ['[main]old.png']);
    assert.deepEqual(result, {
      deleted: ['[main]old.png'],
      removedTextures: [{ skin: '2026', texture: 'OldTex' }],
    });
    assert.equal(await exists(path.join(folder(), '[main]old.png')), false);
    const saved = path.join(backupDir, STAMP, 'NouvelAn');
    assert.equal(await readFile(path.join(saved, '[main]old.png'), 'utf8'), 'ancienne image');
    assert.equal(await readFile(path.join(saved, '2026.ini'), 'utf8'), skinBefore);
    assert.doesNotMatch(await readFile(skinFile(), 'utf8'), /OldTex/);
    assert.doesNotMatch(theme('NouvelAn').skins[0].text, /OldTex/, 'thèmes relus');
  });

  it('image que rien ne nomme : seul le fichier est supprimé', async () => {
    await writeFile(path.join(folder(), '[main]seule.png'), 'x');
    const skinBefore = await readFile(skinFile(), 'utf8');
    const result = await actions.deleteImages(theme('NouvelAn'), ['[main]seule.png']);
    assert.deepEqual(result, { deleted: ['[main]seule.png'], removedTextures: [] });
    assert.equal(await readFile(skinFile(), 'utf8'), skinBefore);
    assert.equal(await exists(path.join(backupDir, STAMP, 'NouvelAn', '2026.ini')), false);
  });

  it('ligne d’un autre skin du thème retirée aussi', async () => {
    const other = path.join(folder(), 'flower.ini');
    await writeFile(
      other,
      '[Skin]\r\nTheme=NouvelAn\r\nName=flower\r\n\r\n[Textures]\r\nLegacy = [main]old.png\r\n',
    );
    await library.load();
    const result = await actions.deleteImages(theme('NouvelAn'), ['[main]old.png']);
    assert.deepEqual(
      result.removedTextures.toSorted((a, b) => a.skin.localeCompare(b.skin)),
      [
        { skin: '2026', texture: 'OldTex' },
        { skin: 'flower', texture: 'Legacy' },
      ],
    );
    assert.doesNotMatch(await readFile(other, 'utf8'), /Legacy/);
  });

  it('casse différente entre skin et disque : ligne retirée', async () => {
    await writeFile(path.join(folder(), '[main]casse.png'), 'x');
    await addSkinLine('CaseTex = [MAIN]CASSE.PNG');
    await library.load();
    const result = await actions.deleteImages(theme('NouvelAn'), ['[main]casse.png']);
    assert.deepEqual(result.removedTextures, [{ skin: '2026', texture: 'CaseTex' }]);
    assert.doesNotMatch(await readFile(skinFile(), 'utf8'), /CaseTex/);
  });

  it('image utilisée : 409 IMAGE_IN_USE, rien touché', async () => {
    await rejectsWith(
      actions.deleteImages(theme('NouvelAn'), ['[bg-main]2026.jpg']),
      'IMAGE_IN_USE',
      409,
    );
    assert.equal(await exists(path.join(folder(), '[bg-main]2026.jpg')), true);
  });

  it('utilisée par un autre thème : 409 avec la liste', async () => {
    const header = (await readFile(path.join(dirs.workDir, 'NouvelAn.ini'), 'utf8')).replace(
      'Name = NouvelAn',
      'Name = Autre',
    );
    await writeFile(path.join(dirs.workDir, 'Autre.ini'), header);
    await mkdir(path.join(dirs.workDir, 'Autre'));
    await writeFile(
      path.join(dirs.workDir, 'Autre', '2026.ini'),
      '[Skin]\r\nTheme=Autre\r\nName=2026\r\n\r\n[Textures]\r\nX = ..\\NouvelAn\\[main]old.png\r\n',
    );
    await library.load();
    await assert.rejects(
      actions.deleteImages(theme('NouvelAn'), ['[main]old.png']),
      (/** @type {any} */ error) => {
        assert.equal(error.code, 'IMAGE_USED_BY_OTHER_THEME');
        assert.equal(error.status, 409);
        assert.deepEqual(error.params, { themes: 'Autre' });
        return true;
      },
    );
    assert.equal(await exists(path.join(folder(), '[main]old.png')), true);
  });

  it('skin touché ailleurs sans changer l’usage : relu, suppression faite', async () => {
    // Date changée après la lecture des thèmes : le service relit avant de décider.
    await utimes(skinFile(), new Date('2026-01-01'), new Date('2026-01-01'));
    const result = await actions.deleteImages(theme('NouvelAn'), ['[main]old.png']);
    assert.deepEqual(result.deleted, ['[main]old.png']);
    assert.doesNotMatch(await readFile(skinFile(), 'utf8'), /OldTex/);
  });

  it('lot avec une image utilisée : rien supprimé', async () => {
    await rejectsWith(
      actions.deleteImages(theme('NouvelAn'), ['[main]old.png', '[bg-main]2026.jpg']),
      'IMAGE_IN_USE',
      409,
    );
    assert.equal(await exists(path.join(folder(), '[main]old.png')), true);
    assert.match(await readFile(skinFile(), 'utf8'), /OldTex/);
  });

  it('un skin du thème dans le dossier du jeu : 403, rien écrit', async () => {
    const gameSkin = path.join(dirs.usdxThemes, 'NouvelAnOld', 'old.ini');
    await mkdir(path.dirname(gameSkin));
    const text =
      '[Skin]\r\nTheme=NouvelAn\r\nName=old\r\n\r\n[Textures]\r\nLegacy = [main]old.png\r\n';
    await writeFile(gameSkin, text);
    await library.load();
    await rejectsWith(
      actions.deleteImages(theme('NouvelAn'), ['[main]old.png']),
      'THEME_READ_ONLY',
      403,
    );
    assert.equal(await readFile(gameSkin, 'utf8'), text);
    assert.equal(await exists(path.join(folder(), '[main]old.png')), true);
  });

  it('skin qui nomme l’image par ../<son dossier>/ : utilisée, 409', async () => {
    const text = await readFile(skinFile(), 'utf8');
    await writeFile(
      skinFile(),
      text.replace(/MainBG\s*=\s*\[bg-main\]2026\.jpg/, 'MainBG = ../NouvelAn/[main]old.png'),
    );
    await library.load();
    await rejectsWith(
      actions.deleteImages(theme('NouvelAn'), ['[main]old.png']),
      'IMAGE_IN_USE',
      409,
    );
    assert.equal(await exists(path.join(folder(), '[main]old.png')), true);
  });

  it('skin d’un autre thème rangé dans le même dossier : 409 avec son nom', async () => {
    const header = (await readFile(path.join(dirs.workDir, 'NouvelAn.ini'), 'utf8')).replace(
      'Name = NouvelAn',
      'Name = Autre',
    );
    await writeFile(path.join(dirs.workDir, 'Autre.ini'), header);
    await writeFile(
      path.join(folder(), 'autre.ini'),
      '[Skin]\r\nTheme=Autre\r\nName=autre\r\n\r\n[Textures]\r\nMainBG = [main]old.png\r\n',
    );
    await library.load();
    await assert.rejects(
      actions.deleteImages(theme('NouvelAn'), ['[main]old.png']),
      (/** @type {any} */ error) => {
        assert.equal(error.code, 'IMAGE_USED_BY_OTHER_THEME');
        assert.deepEqual(error.params, { themes: 'Autre' });
        return true;
      },
    );
    assert.equal(await exists(path.join(folder(), '[main]old.png')), true);
  });

  it('skin changé ailleurs pour utiliser l’image : thèmes relus, 409', async () => {
    const text = await readFile(skinFile(), 'utf8');
    // Après la lecture des thèmes, un éditeur de texte fait pointer le fond sur l'image.
    await writeFile(
      skinFile(),
      text
        .replace(/MainBG\s*=\s*\[bg-main\]2026\.jpg/, 'MainBG = [main]old.png')
        .replace(/OldTex = \[main\]old\.png\r\n/, ''),
    );
    await rejectsWith(
      actions.deleteImages(theme('NouvelAn'), ['[main]old.png']),
      'IMAGE_IN_USE',
      409,
    );
    assert.equal(await exists(path.join(folder(), '[main]old.png')), true);
  });

  it('échec en cours de route : thèmes relus quand même', async () => {
    const failing = createImageActions({
      library,
      themeImages: createThemeImages({ library, imageFiles: createImageFiles() }),
      imageFiles: createImageFiles(),
      backupDir,
      now: () => new Date('2026-12-20T10:15:00.000Z'),
      removeFile: async () => {
        throw new Error('EBUSY');
      },
    });
    await assert.rejects(failing.deleteImages(theme('NouvelAn'), ['[main]old.png']));
    // Skin déjà réécrit : la bibliothèque doit le savoir (sinon Enregistrer serait refusé).
    assert.doesNotMatch(theme('NouvelAn').skins[0].text, /OldTex/);
    assert.equal(theme('NouvelAn').skins[0].mtimeMs, (await stat(skinFile())).mtimeMs);
  });

  it('image nommée par un chemin détourné (../NouvelAn/./…) : 409, rien touché', async () => {
    const text = await readFile(skinFile(), 'utf8');
    await writeFile(
      skinFile(),
      text.replace('[Textures]', '[Textures]\r\nX1 = ../NouvelAn/./[main]old.png'),
    );
    await library.load();
    await rejectsWith(
      actions.deleteImages(theme('NouvelAn'), ['[main]old.png']),
      'IMAGE_IN_USE',
      409,
    );
    assert.equal(await exists(path.join(folder(), '[main]old.png')), true);
  });

  it('thème du jeu : 403', async () => {
    await rejectsWith(
      actions.deleteImages(theme('Modern'), ['[main]button.png']),
      'THEME_READ_ONLY',
      403,
    );
  });

  it('nom invalide ou hors du dossier du thème : 400', async () => {
    for (const files of [
      [],
      ['../Modern/[main]button.png'],
      ['sous/x.png'],
      ['a\\b.png'],
      ['notes.txt'],
      'x.png',
    ]) {
      await rejectsWith(
        actions.deleteImages(theme('NouvelAn'), /** @type {any} */ (files)),
        'INVALID_FILE_NAME',
        400,
      );
    }
  });

  it('image absente : 404', async () => {
    await rejectsWith(
      actions.deleteImages(theme('NouvelAn'), ['[main]absente.png']),
      'IMAGE_NOT_FOUND',
      404,
    );
  });

  /** Thème « Autre » du dossier de travail dont le skin nomme une image de NouvelAn. */
  async function addOtherTheme(/** @type {string} */ value) {
    const header = (await readFile(path.join(dirs.workDir, 'NouvelAn.ini'), 'utf8')).replace(
      'Name = NouvelAn',
      'Name = Autre',
    );
    await writeFile(path.join(dirs.workDir, 'Autre.ini'), header);
    await mkdir(path.join(dirs.workDir, 'Autre'));
    await writeFile(
      path.join(dirs.workDir, 'Autre', '2026.ini'),
      `[Skin]\r\nTheme=Autre\r\nName=2026\r\n\r\n[Textures]\r\nX = ${value}\r\n`,
    );
    await library.load();
  }

  describe('renameImage', () => {
    it('image utilisée : fichier renommé, skin réécrit, l’écran garde son image', async () => {
      const before = await readFile(path.join(folder(), '[bg-main]2026.jpg'));
      const skinBefore = await readFile(skinFile(), 'utf8');
      const result = await actions.renameImage(
        theme('NouvelAn'),
        '[bg-main]2026.jpg',
        '[bg-main]Fete.jpg',
      );
      assert.deepEqual(result, {
        file: '[bg-main]2026.jpg',
        renamed: '[bg-main]Fete.jpg',
        updatedTextures: [{ skin: '2026', texture: 'MainBG' }],
      });
      assert.equal(await exists(path.join(folder(), '[bg-main]2026.jpg')), false);
      assert.deepEqual(await readFile(path.join(folder(), '[bg-main]Fete.jpg')), before);
      const skin = await readFile(skinFile(), 'utf8');
      assert.equal(skin, skinBefore.replace('[bg-main]2026.jpg', '[bg-main]Fete.jpg'));
      const saved = path.join(backupDir, STAMP, 'NouvelAn');
      assert.deepEqual(await readFile(path.join(saved, '[bg-main]2026.jpg')), before);
      assert.equal(await readFile(path.join(saved, '2026.ini'), 'utf8'), skinBefore);
      // Thèmes relus : le fond de l'écran est trouvé sous son nouveau nom.
      const entry = theme('NouvelAn').skins[0];
      assert.equal(
        await library.locateTexture(entry, '[bg-main]Fete.jpg'),
        path.join(folder(), '[bg-main]Fete.jpg'),
      );
    });

    it('autres skins et forme « ../<dossier>/ » gardée', async () => {
      const other = path.join(folder(), 'flower.ini');
      await writeFile(
        other,
        '[Skin]\r\nTheme=NouvelAn\r\nName=flower\r\n\r\n[Textures]\r\nMainBG = ..\\NouvelAn\\[MAIN]OLD.PNG\r\n',
      );
      await library.load();
      const result = await actions.renameImage(theme('NouvelAn'), '[main]old.png', '[main]new.png');
      assert.deepEqual(
        result.updatedTextures.toSorted((a, b) => a.skin.localeCompare(b.skin)),
        [
          { skin: '2026', texture: 'OldTex' },
          { skin: 'flower', texture: 'MainBG' },
        ],
      );
      assert.match(await readFile(other, 'utf8'), /MainBG = \.\.\\NouvelAn\\\[main\]new\.png\r\n/);
      assert.match(await readFile(skinFile(), 'utf8'), /OldTex = \[main\]new\.png/);
    });

    it('nom déjà pris (casse ignorée) : 409, rien touché', async () => {
      await writeFile(path.join(folder(), '[main]Pris.png'), 'x');
      const skinBefore = await readFile(skinFile(), 'utf8');
      await rejectsWith(
        actions.renameImage(theme('NouvelAn'), '[main]old.png', '[MAIN]pris.png'),
        'IMAGE_NAME_TAKEN',
        409,
      );
      assert.equal(await exists(path.join(folder(), '[main]old.png')), true);
      assert.equal(await readFile(skinFile(), 'utf8'), skinBefore);
    });

    it('même nom à la casse près : 400', async () => {
      await rejectsWith(
        actions.renameImage(theme('NouvelAn'), '[main]old.png', '[MAIN]Old.png'),
        'IMAGE_NAME_UNCHANGED',
        400,
      );
    });

    it('nom invalide ou extension changée : 400', async () => {
      for (const name of [
        '[main]old.jpg',
        '../Modern/x.png',
        'sous/x.png',
        '[main].png',
        '[main]CON.png',
        '[main x]a.png',
        ' espace.png',
        42,
      ]) {
        await rejectsWith(
          actions.renameImage(theme('NouvelAn'), '[main]old.png', /** @type {any} */ (name)),
          'INVALID_IMAGE_NAME',
          400,
        );
      }
    });

    it('sans préfixe : accepté', async () => {
      const result = await actions.renameImage(theme('NouvelAn'), '[main]old.png', 'Vieux 2.png');
      assert.equal(result.renamed, 'Vieux 2.png');
    });

    it('nommée par un autre thème : 409, rien touché', async () => {
      await addOtherTheme('../NouvelAn/[main]old.png');
      await rejectsWith(
        actions.renameImage(theme('NouvelAn'), '[main]old.png', '[main]new.png'),
        'IMAGE_USED_BY_OTHER_THEME',
        409,
      );
      assert.equal(await exists(path.join(folder(), '[main]new.png')), false);
    });

    it('image absente : 404 ; thème du jeu : 403', async () => {
      await rejectsWith(
        actions.renameImage(theme('NouvelAn'), '[main]absente.png', '[main]b.png'),
        'IMAGE_NOT_FOUND',
        404,
      );
      await rejectsWith(
        actions.renameImage(theme('Modern'), '[main]button.png', '[main]b.png'),
        'THEME_READ_ONLY',
        403,
      );
    });

    it('nommée par un chemin détourné (../NouvelAn/./…) : 409, rien touché', async () => {
      const text = await readFile(skinFile(), 'utf8');
      await writeFile(
        skinFile(),
        text.replace('[Textures]', '[Textures]\r\nX1 = ../NouvelAn/./[main]old.png'),
      );
      await library.load();
      await rejectsWith(
        actions.renameImage(theme('NouvelAn'), '[main]old.png', '[main]new.png'),
        'IMAGE_NAMED_BY_PATH',
        409,
      );
      assert.equal(await exists(path.join(folder(), '[main]old.png')), true);
      assert.equal(await exists(path.join(folder(), '[main]new.png')), false);
    });

    it('ancien fichier impossible à retirer : les skins nomment un fichier qui existe', async () => {
      const failing = createImageActions({
        library,
        themeImages: createThemeImages({ library, imageFiles: createImageFiles() }),
        imageFiles: createImageFiles(),
        backupDir,
        now: () => new Date('2026-12-20T10:15:00.000Z'),
        removeFile: async () => {
          throw new Error('EBUSY');
        },
      });
      await assert.rejects(
        failing.renameImage(theme('NouvelAn'), '[main]old.png', '[main]new.png'),
      );
      assert.equal(await exists(path.join(folder(), '[main]new.png')), true);
      assert.match(theme('NouvelAn').skins[0].text, /OldTex = \[main\]new\.png/);
    });
  });

  describe('copyIntoTheme', () => {
    const deluxe = () => path.join(dirs.usdxThemes, 'Deluxe');
    /** Lignes ajoutées en tête de [Textures] du skin de NouvelAn. */
    async function borrow(/** @type {string} */ lines) {
      await mkdir(deluxe(), { recursive: true });
      await writeFile(path.join(deluxe(), 'x.png'), 'image-deluxe');
      const text = await readFile(skinFile(), 'utf8');
      await writeFile(skinFile(), text.replace('[Textures]', `[Textures]\r\n${lines}`));
      await library.load();
    }

    it('copie sous le même nom, lignes réécrites, thème d’origine intact', async () => {
      await borrow('X1 = ../Deluxe/x.png\r\nX2 = ..\\Deluxe\\X.PNG');
      const skinBefore = await readFile(skinFile(), 'utf8');
      const result = await actions.copyIntoTheme(theme('NouvelAn'), ['../Deluxe/x.png']);
      assert.deepEqual(result.copied, [{ value: '../Deluxe/x.png', file: 'x.png' }]);
      assert.deepEqual(result.reused, []);
      assert.deepEqual(result.updatedTextures, [
        { skin: '2026', texture: 'X1' },
        { skin: '2026', texture: 'X2' },
      ]);
      assert.equal(await readFile(path.join(folder(), 'x.png'), 'utf8'), 'image-deluxe');
      const after = await readFile(skinFile(), 'utf8');
      assert.match(after, /X1 = x\.png\r\nX2 = x\.png\r\n/);
      assert.equal(await readFile(path.join(deluxe(), 'x.png'), 'utf8'), 'image-deluxe');
      const saved = path.join(backupDir, STAMP, 'NouvelAn', '2026.ini');
      assert.equal(await readFile(saved, 'utf8'), skinBefore);
    });

    it('même nom déjà là, même contenu : réutilisé sans copie', async () => {
      await borrow('X1 = ../Deluxe/x.png');
      await writeFile(path.join(folder(), 'x.png'), 'image-deluxe');
      const result = await actions.copyIntoTheme(theme('NouvelAn'), ['../Deluxe/x.png']);
      assert.deepEqual(result.copied, []);
      assert.deepEqual(result.reused, [{ value: '../Deluxe/x.png', file: 'x.png' }]);
      assert.match(await readFile(skinFile(), 'utf8'), /X1 = x\.png/);
    });

    it('même nom, autre contenu : copie suffixée du thème d’origine, rien écrasé', async () => {
      await borrow('X1 = ../Deluxe/x.png');
      await writeFile(path.join(folder(), 'x.png'), 'autre');
      const result = await actions.copyIntoTheme(theme('NouvelAn'), ['../Deluxe/x.png']);
      assert.deepEqual(result.copied, [{ value: '../Deluxe/x.png', file: 'x-Deluxe.png' }]);
      assert.equal(await readFile(path.join(folder(), 'x.png'), 'utf8'), 'autre');
      assert.equal(await readFile(path.join(folder(), 'x-Deluxe.png'), 'utf8'), 'image-deluxe');
      assert.match(await readFile(skinFile(), 'utf8'), /X1 = x-Deluxe\.png/);
    });

    it('deux thèmes, même nom de fichier, dans une seule demande : pas de plantage', async () => {
      await borrow('X1 = ../Deluxe/x.png\r\nX2 = ../Other/x.png\r\nX3 = ../Same/x.png');
      await mkdir(path.join(dirs.usdxThemes, 'Other'));
      await writeFile(path.join(dirs.usdxThemes, 'Other', 'x.png'), 'image-other');
      await mkdir(path.join(dirs.usdxThemes, 'Same'));
      await writeFile(path.join(dirs.usdxThemes, 'Same', 'x.png'), 'image-deluxe');
      await library.load();
      const result = await actions.copyIntoTheme(theme('NouvelAn'), [
        '../Deluxe/x.png',
        '../Other/x.png',
        '../Same/x.png',
      ]);
      assert.deepEqual(result.copied, [
        { value: '../Deluxe/x.png', file: 'x.png' },
        { value: '../Other/x.png', file: 'x-Other.png' },
      ]);
      assert.deepEqual(result.reused, [{ value: '../Same/x.png', file: 'x.png' }]);
      assert.equal(await readFile(path.join(folder(), 'x-Other.png'), 'utf8'), 'image-other');
      assert.match(
        await readFile(skinFile(), 'utf8'),
        /X1 = x\.png\r\nX2 = x-Other\.png\r\nX3 = x\.png/,
      );
    });

    it('les deux noms pris : 409, rien touché', async () => {
      await borrow('X1 = ../Deluxe/x.png');
      await writeFile(path.join(folder(), 'x.png'), 'autre');
      await writeFile(path.join(folder(), 'x-Deluxe.png'), 'autre encore');
      const skinBefore = await readFile(skinFile(), 'utf8');
      await rejectsWith(
        actions.copyIntoTheme(theme('NouvelAn'), ['../Deluxe/x.png']),
        'IMAGE_NAME_TAKEN',
        409,
      );
      assert.equal(await readFile(skinFile(), 'utf8'), skinBefore);
    });

    it('chemin inconnu du skin ou fichier introuvable : 404 ; liste vide : 400', async () => {
      await borrow('X1 = ../Deluxe/absente.png');
      await rejectsWith(
        actions.copyIntoTheme(theme('NouvelAn'), ['../Deluxe/x.png']),
        'IMAGE_NOT_FOUND',
        404,
      );
      await rejectsWith(
        actions.copyIntoTheme(theme('NouvelAn'), ['../Deluxe/absente.png']),
        'IMAGE_NOT_FOUND',
        404,
      );
      await rejectsWith(actions.copyIntoTheme(theme('NouvelAn'), []), 'INVALID_FILE_NAME', 400);
    });
  });

  describe('keepImage', () => {
    /** Copie du fond de l'écran (même contenu), que le fond utilise à la place. */
    async function useCopy() {
      await copyFile(
        path.join(folder(), '[bg-main]2026.jpg'),
        path.join(folder(), '[bg-main]copie.jpg'),
      );
      const text = await readFile(skinFile(), 'utf8');
      await writeFile(
        skinFile(),
        text.replace(/(MainBG\s*=\s*)\[bg-main\]2026\.jpg/, '$1[bg-main]copie.jpg'),
      );
      await library.load();
    }

    it('les lignes des copies nomment l’image gardée, copies supprimées', async () => {
      await useCopy();
      const skinBefore = await readFile(skinFile(), 'utf8');
      const result = await actions.keepImage(theme('NouvelAn'), '[bg-main]2026.jpg', true);
      assert.deepEqual(result, {
        kept: '[bg-main]2026.jpg',
        copies: ['[bg-main]copie.jpg'],
        deleted: ['[bg-main]copie.jpg'],
        spared: [],
        updatedTextures: [{ skin: '2026', texture: 'MainBG' }],
      });
      assert.match(await readFile(skinFile(), 'utf8'), /MainBG\s*=\s*\[bg-main\]2026\.jpg/);
      assert.equal(await exists(path.join(folder(), '[bg-main]copie.jpg')), false);
      const saved = path.join(backupDir, STAMP, 'NouvelAn');
      assert.equal(await exists(path.join(saved, '[bg-main]copie.jpg')), true);
      assert.equal(await readFile(path.join(saved, '2026.ini'), 'utf8'), skinBefore);
    });

    it('sans suppression : la copie reste, inutilisée', async () => {
      await useCopy();
      const result = await actions.keepImage(theme('NouvelAn'), '[bg-main]2026.jpg', false);
      assert.deepEqual(result.deleted, []);
      assert.equal(await exists(path.join(folder(), '[bg-main]copie.jpg')), true);
      assert.doesNotMatch(await readFile(skinFile(), 'utf8'), /copie/);
    });

    it('copie nommée par un autre thème : gardée sur le disque', async () => {
      await useCopy();
      await addOtherTheme('../NouvelAn/[bg-main]copie.jpg');
      const result = await actions.keepImage(theme('NouvelAn'), '[bg-main]2026.jpg', true);
      assert.deepEqual(result.deleted, []);
      assert.deepEqual(result.spared, [{ file: '[bg-main]copie.jpg', themes: 'Autre' }]);
      assert.equal(await exists(path.join(folder(), '[bg-main]copie.jpg')), true);
      assert.doesNotMatch(await readFile(skinFile(), 'utf8'), /copie/);
    });

    it('copie encore nommée par un chemin détourné (../NouvelAn/./…) : gardée sur le disque', async () => {
      await useCopy();
      const text = await readFile(skinFile(), 'utf8');
      await writeFile(
        skinFile(),
        text.replace('[Textures]', '[Textures]\r\nX1 = ../NouvelAn/./[bg-main]copie.jpg'),
      );
      await library.load();
      const result = await actions.keepImage(theme('NouvelAn'), '[bg-main]2026.jpg', true);
      assert.deepEqual(result.deleted, []);
      assert.deepEqual(result.spared, [{ file: '[bg-main]copie.jpg', themes: 'NouvelAn' }]);
      assert.equal(await exists(path.join(folder(), '[bg-main]copie.jpg')), true);
    });

    it('garder l’image de Modern : lignes vers ../Modern/…, copie supprimée, Modern intact', async () => {
      const modernDir = theme('Modern').skins[0].dir;
      const original = await readFile(path.join(modernDir, '[bg-main]blue.jpg'));
      await writeFile(path.join(folder(), '[bg-main]bleu.jpg'), original);
      const text = await readFile(skinFile(), 'utf8');
      await writeFile(
        skinFile(),
        text.replace(/(MainBG\s*=\s*)\[bg-main\]2026\.jpg/, '$1[bg-main]bleu.jpg'),
      );
      await library.load();
      const result = await actions.keepImage(
        theme('NouvelAn'),
        '../Modern/[bg-main]blue.jpg',
        true,
      );
      assert.equal(result.kept, '../Modern/[bg-main]blue.jpg');
      assert.deepEqual(result.deleted, ['[bg-main]bleu.jpg']);
      assert.match(
        await readFile(skinFile(), 'utf8'),
        /MainBG\s*=\s*\.\.\/Modern\/\[bg-main\]blue\.jpg/,
      );
      assert.equal(await exists(path.join(folder(), '[bg-main]bleu.jpg')), false);
      assert.deepEqual(await readFile(path.join(modernDir, '[bg-main]blue.jpg')), original);
    });

    it('image de Modern sans copie dans le thème : 409 ; autre dossier : 404', async () => {
      await rejectsWith(
        actions.keepImage(theme('NouvelAn'), '../Modern/[special]bar1.png', true),
        'IMAGE_NO_COPY',
        409,
      );
      await rejectsWith(
        actions.keepImage(theme('NouvelAn'), '../Autre/x.png', true),
        'IMAGE_NOT_FOUND',
        404,
      );
    });

    it('sans copie : 409 ; deleteCopies absent : 400', async () => {
      await rejectsWith(
        actions.keepImage(theme('NouvelAn'), '[bg-main]2026.jpg', true),
        'IMAGE_NO_COPY',
        409,
      );
      await rejectsWith(
        actions.keepImage(theme('NouvelAn'), '[bg-main]2026.jpg', /** @type {any} */ ('oui')),
        'INVALID_REQUEST',
        400,
      );
    });
  });
});
