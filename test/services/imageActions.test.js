// @ts-check
import assert from 'node:assert/strict';
import { mkdir, readFile, stat, utimes, writeFile } from 'node:fs/promises';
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

describe('imageActions.deleteImages', () => {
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
});
