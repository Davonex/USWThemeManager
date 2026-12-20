// @ts-check
import assert from 'node:assert/strict';
import { mkdir, readdir, readFile, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { after, beforeEach, describe, it } from 'node:test';
import { createGameDeploy } from '../../src/services/gameDeploy.js';
import { createThemeLibrary } from '../../src/services/themeLibrary.js';
import { createThemeDirs } from '../helpers/themeDirs.js';

const silent = { warn() {} };

/** @param {string} file */
const exists = (file) =>
  stat(file).then(
    () => true,
    () => false,
  );

describe('gameDeploy', () => {
  /** @type {Awaited<ReturnType<typeof createThemeDirs>>} */
  let dirs;
  /** @type {import('../../src/services/themeLibrary.js').ThemeLibrary} */
  let library;
  /** @type {import('../../src/services/gameDeploy.js').GameDeploy} */
  let deployer;
  let gameDir = '';
  let backupDir = '';
  /** @type {Array<() => Promise<void>>} */
  const cleanups = [];

  beforeEach(async () => {
    dirs = await createThemeDirs();
    cleanups.push(dirs.cleanup);
    // Comme %APPDATA%\ultrastardx\themes : à côté du jeu et du dossier de travail.
    gameDir = path.join(dirs.workDir, '..', 'appdata', 'ultrastardx', 'themes');
    backupDir = path.join(dirs.workDir, '..', 'backups');
    library = createThemeLibrary({
      themeDirs: [dirs.workDir, dirs.usdxThemes],
      writableDir: dirs.workDir,
      logger: silent,
    });
    await library.load();
    deployer = createGameDeploy({
      library,
      gameThemesDir: gameDir,
      backupDir,
      now: () => new Date('2026-12-12T10:20:30.000Z'),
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

  it('copie le thème et son dossier, ajoute les images « ../Modern/… », ignore les autres', async () => {
    const result = await deployer.deploy(theme('NouvelAn'), false);
    assert.deepEqual(result, {
      theme: 'NouvelAn',
      replaced: false,
      addedImages: ['Modern/[bg-load]blue.jpg', 'Modern/[main]button.png'],
      // Vidéo absente partout ; chemin qui sort du dossier des thèmes : jamais suivi.
      // Avec leur gravité : la vidéo sert au fond des Options, rien n'utilise « Escape ».
      missingImages: [
        { file: '../../../secret.txt', verdict: 'harmless', uses: [] },
        {
          file: '../Modern/[bg-video]ribbon.mov',
          verdict: 'fix',
          uses: [{ screen: 'options', section: 'OptionsBackground' }],
        },
      ],
    });
    assert.equal(
      await readFile(path.join(gameDir, 'NouvelAn.ini'), 'utf8'),
      await readFile(path.join(dirs.workDir, 'NouvelAn.ini'), 'utf8'),
    );
    assert.deepEqual((await readdir(path.join(gameDir, 'NouvelAn'))).sort(), [
      '2026.ini',
      '[bg-main]2026.jpg',
    ]);
    // Seules les images utilisées du thème de base sont copiées, pas tout Modern.
    assert.deepEqual((await readdir(path.join(gameDir, 'Modern'))).sort(), [
      '[bg-load]blue.jpg',
      '[main]button.png',
    ]);
    assert.equal(await exists(path.join(gameDir, '..', '..', 'secret.txt')), false);
    assert.equal(await exists(backupDir), false, 'rien à sauvegarder');
  });

  it('thème déjà présent : refus (409) sans « replace », rien n’est touché', async () => {
    await mkdir(path.join(gameDir, 'NouvelAn'), { recursive: true });
    await writeFile(path.join(gameDir, 'NouvelAn.ini'), 'ancien');
    await assert.rejects(deployer.deploy(theme('NouvelAn'), false), {
      code: 'GAME_THEME_EXISTS',
      status: 409,
    });
    assert.equal(await readFile(path.join(gameDir, 'NouvelAn.ini'), 'utf8'), 'ancien');
  });

  it('replace : sauvegarde de l’ancien, dossier remplacé en entier, images du jeu gardées', async () => {
    await mkdir(path.join(gameDir, 'NouvelAn'), { recursive: true });
    await writeFile(path.join(gameDir, 'NouvelAn.ini'), 'ancien');
    await writeFile(path.join(gameDir, 'NouvelAn', 'vieille.png'), 'vieux');
    await mkdir(path.join(gameDir, 'Modern'), { recursive: true });
    await writeFile(path.join(gameDir, 'Modern', '[main]button.png'), 'celle du jeu');

    const result = await deployer.deploy(theme('NouvelAn'), true);
    assert.equal(result.replaced, true);
    assert.deepEqual(result.addedImages, ['Modern/[bg-load]blue.jpg']);
    assert.equal(await exists(path.join(gameDir, 'NouvelAn', 'vieille.png')), false);
    assert.equal(
      await readFile(path.join(gameDir, 'Modern', '[main]button.png'), 'utf8'),
      'celle du jeu',
      'une image déjà présente n’est pas remplacée',
    );
    const saved = path.join(backupDir, '2026-12-12_10-20-30', 'jeu');
    assert.equal(await readFile(path.join(saved, 'NouvelAn.ini'), 'utf8'), 'ancien');
    assert.equal(await readFile(path.join(saved, 'NouvelAn', 'vieille.png'), 'utf8'), 'vieux');
    assert.deepEqual(
      (await readdir(gameDir)).filter((name) => name.includes('.tmp')),
      [],
      'aucun dossier temporaire',
    );
  });

  it('refuse un thème du jeu (403) et un dossier du jeu non configuré (403)', async () => {
    await assert.rejects(deployer.deploy(theme('Modern'), false), {
      code: 'THEME_READ_ONLY',
      status: 403,
    });
    const disabled = createGameDeploy({ library, gameThemesDir: null, backupDir });
    assert.equal(disabled.isEnabled, false);
    await assert.rejects(disabled.deploy(theme('NouvelAn'), false), {
      code: 'DEPLOY_DISABLED',
      status: 403,
    });
    assert.equal(await exists(gameDir), false);
  });
});
