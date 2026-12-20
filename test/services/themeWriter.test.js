// @ts-check
import assert from 'node:assert/strict';
import { mkdir, readdir, readFile, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { after, beforeEach, describe, it } from 'node:test';
import { MAX_BACKGROUND_BYTES } from '../../src/parsers/imageFile.js';
import { readString } from '../../src/parsers/iniFile.js';
import { createThemeLibrary } from '../../src/services/themeLibrary.js';
import { createThemeWriter } from '../../src/services/themeWriter.js';
import { createThemeDirs } from '../helpers/themeDirs.js';

const silent = { warn() {} };
/** Dossier de sauvegarde daté, pour `now` ci-dessous. */
const STAMP = '2026-12-03_09-41-07';

/** @param {string} file */
const exists = (file) =>
  stat(file).then(
    () => true,
    () => false,
  );

describe('themeWriter', () => {
  /** @type {Awaited<ReturnType<typeof createThemeDirs>>} */
  let dirs;
  /** @type {import('../../src/services/themeLibrary.js').ThemeLibrary} */
  let library;
  /** @type {import('../../src/services/themeWriter.js').ThemeWriter} */
  let writer;
  let backupDir = '';
  /** @type {Array<() => Promise<void>>} */
  const cleanups = [];

  beforeEach(async () => {
    dirs = await createThemeDirs();
    cleanups.push(dirs.cleanup);
    backupDir = path.join(dirs.workDir, '..', 'backups');
    library = createThemeLibrary({
      themeDirs: [dirs.workDir, dirs.usdxThemes],
      writableDir: dirs.workDir,
      logger: silent,
    });
    await library.load();
    writer = createThemeWriter({
      library,
      themesDir: dirs.workDir,
      backupDir,
      now: () => new Date('2026-12-03T09:41:07.123Z'),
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

  it('save : modifie le fichier, garde une sauvegarde datée et renvoie la nouvelle version', async () => {
    const nouvelAn = theme('NouvelAn');
    const before = await readFile(nouvelAn.file, 'utf8');
    const result = await writer.save(
      nouvelAn,
      { Colors: { NA_Principal: '1 2 3' } },
      nouvelAn.mtimeMs,
    );
    const after = await readFile(nouvelAn.file, 'utf8');
    assert.match(after, /NA_Principal\s*=\s*1 2 3/);
    assert.equal(
      await readFile(path.join(backupDir, '2026-12-03_09-41-07', 'NouvelAn.ini'), 'utf8'),
      before,
    );
    assert.equal(result.version, (await stat(nouvelAn.file)).mtimeMs);
    assert.equal(readString(theme('NouvelAn').ini, 'Colors', 'NA_Principal'), '1 2 3');
    assert.deepEqual(
      (await readdir(dirs.workDir)).filter((file) => file.endsWith('.tmp')),
      [],
      'aucun fichier temporaire',
    );
  });

  it('save : refuse un thème du jeu (403) et un fichier changé entre-temps (409)', async () => {
    await assert.rejects(writer.save(theme('Modern'), {}, theme('Modern').mtimeMs), {
      code: 'THEME_READ_ONLY',
      status: 403,
    });
    const nouvelAn = theme('NouvelAn');
    await writeFile(nouvelAn.file, `${nouvelAn.text}\n; modifié ailleurs\n`);
    await assert.rejects(writer.save(nouvelAn, {}, nouvelAn.mtimeMs - 5000), {
      code: 'THEME_CHANGED_ON_DISK',
      status: 409,
    });
  });

  it('save : garde l’encodage Windows-1252 ; refuse un caractère non représentable (422)', async () => {
    const latin1 = Buffer.from(
      '[Theme]\r\nName=NouvelAn\r\nCreator=Didier\r\n[Colors]\r\nA=1 1 1\r\n',
      'latin1',
    );
    const file = theme('NouvelAn').file;
    await writeFile(file, Buffer.concat([latin1, Buffer.from([0x3b, 0xe9, 0x0d, 0x0a])]));
    await library.load();
    const nouvelAn = theme('NouvelAn');
    assert.equal(nouvelAn.encoding, 'windows-1252');
    await writer.save(nouvelAn, { Colors: { A: '9 9 9' } }, nouvelAn.mtimeMs);
    const bytes = await readFile(file);
    assert.ok(bytes.includes(Buffer.from([0x3b, 0xe9])), 'é reste sur un octet');
    assert.match(bytes.toString('latin1'), /A=9 9 9\r\n/);
  });

  it('saveAs depuis le dossier de travail : nouveau thème, skins rattachés, images copiées', async () => {
    const result = await writer.saveAs(
      theme('NouvelAn'),
      { MainText1: { Size: '50' } },
      'Fete 2027',
    );
    assert.deepEqual(result, { name: 'Fete 2027' });
    const copy = theme('Fete 2027');
    assert.equal(copy.isWritable, true);
    assert.equal(copy.header.name, 'Fete 2027');
    assert.equal(readString(copy.ini, 'MainText1', 'Size'), '50');
    const skinText = await readFile(path.join(dirs.workDir, 'Fete 2027', '2026.ini'), 'utf8');
    assert.match(skinText, /^Theme=Fete 2027$/m);
    assert.match(skinText, /Button\s+= \.\.\/Modern\/\[main\]button\.png/, 'chemin ../ gardé');
    await stat(path.join(dirs.workDir, 'Fete 2027', '[bg-main]2026.jpg'));
    // l'original n'a pas changé
    assert.equal(theme('NouvelAn').header.name, 'NouvelAn');
  });

  it('saveAs depuis le jeu : rien n’est écrit dans le jeu, images pointées vers le dossier d’origine', async () => {
    const gameFiles = await readdir(dirs.usdxThemes);
    await writer.saveAs(theme('Modern'), {}, 'ModernBis');
    assert.deepEqual(await readdir(dirs.usdxThemes), gameFiles);
    const skinText = await readFile(path.join(dirs.workDir, 'ModernBis', 'Blue.ini'), 'utf8');
    assert.match(skinText, /=\s*\.\.\/Modern\/\[bg-main\]blue\.jpg/);
    assert.equal(theme('ModernBis').isWritable, true);
  });

  it('saveAs : nom invalide (400) ou déjà pris (409)', async () => {
    for (const name of [
      '',
      '../evil',
      'a/b',
      'con:',
      'x'.repeat(41),
      '.cache',
      'CON',
      'com1',
      'fin ',
    ]) {
      await assert.rejects(
        writer.saveAs(theme('NouvelAn'), {}, name),
        {
          code: 'INVALID_THEME_NAME',
        },
        name,
      );
    }
    for (const name of ['Modern', 'nouvelan']) {
      await assert.rejects(writer.saveAs(theme('NouvelAn'), {}, name), {
        code: 'THEME_ALREADY_EXISTS',
        status: 409,
      });
    }
  });

  it('listBackgrounds : fonds [bg…] du skin puis du BaseTheme, pas des autres thèmes', async () => {
    await writeFile(path.join(dirs.workDir, '[bg-main]fete.png'), 'x');
    await mkdir(path.join(dirs.workDir, 'Autre'), { recursive: true });
    await writeFile(path.join(dirs.workDir, 'Autre', '[bg-main]autre.jpg'), 'x');
    await writeFile(path.join(dirs.workDir, 'NouvelAn', 'photo.jpg'), 'x');
    const skin = library.findSkin(theme('NouvelAn'), '2026');
    assert.ok(skin);
    assert.deepEqual(await library.listBackgrounds(skin, 'screen', 'Modern'), [
      { value: '[bg-main]2026.jpg', folder: 'NouvelAn', group: 'theme' },
      { value: '../Modern/[bg-load]blue.jpg', folder: 'Modern', group: 'base' },
      { value: '../Modern/[bg-main]blue.jpg', folder: 'Modern', group: 'base' },
    ]);
    assert.deepEqual(
      (await library.listBackgrounds(skin)).map((b) => b.value),
      ['[bg-main]2026.jpg'],
      'sans BaseTheme : le dossier du skin seulement',
    );
  });

  it('listBackgrounds popup : fonds de fenêtre [popup…] et [interface]dialog_background', async () => {
    await writeFile(path.join(dirs.workDir, 'NouvelAn', '[popup]quitter.png'), 'x');
    const skin = library.findSkin(theme('NouvelAn'), '2026');
    assert.ok(skin);
    const values = (await library.listBackgrounds(skin, 'popup', 'Modern')).map((b) => b.value);
    assert.ok(values.includes('[popup]quitter.png'));
    assert.ok(values.includes('[bg-main]2026.jpg'), 'les fonds restent proposés');
    assert.equal(
      (await library.listBackgrounds(skin, 'screen', 'Modern')).some((b) =>
        b.value.includes('[popup]'),
      ),
      false,
      'pas dans la liste des fonds d’écran',
    );
  });

  it('listBackgrounds icon : images PNG et JPEG, sans les fonds', async () => {
    await writeFile(path.join(dirs.workDir, 'NouvelAn', '[icon]fete.jpg'), 'x');
    const skin = library.findSkin(theme('NouvelAn'), '2026');
    assert.ok(skin);
    const values = (await library.listBackgrounds(skin, 'icon', 'Modern')).map((b) => b.value);
    assert.ok(values.includes('[icon]fete.jpg'));
    assert.ok(values.includes('../Modern/[icon]main.png'));
    assert.equal(values.includes('[bg-main]2026.jpg'), false);
  });

  it('save : change le fond dans le skin (sauvegarde du skin, version vérifiée)', async () => {
    const nouvelAn = theme('NouvelAn');
    const skin = nouvelAn.skins[0];
    const skinEdits = { Textures: { MainBG: '../Modern/[bg-main]blue.jpg' } };
    await assert.rejects(
      writer.save(nouvelAn, {}, nouvelAn.mtimeMs, { skin, edits: skinEdits, version: 1 }),
      { code: 'THEME_CHANGED_ON_DISK' },
    );
    const result = await writer.save(nouvelAn, {}, nouvelAn.mtimeMs, {
      skin,
      edits: skinEdits,
      version: skin.mtimeMs,
    });
    const text = await readFile(skin.file, 'utf8');
    assert.match(text, /^MainBG\s*= \.\.\/Modern\/\[bg-main\]blue\.jpg$/m);
    assert.equal(typeof result.skinVersion, 'number');
    await stat(path.join(backupDir, '2026-12-03_09-41-07', 'NouvelAn', path.basename(skin.file)));
  });

  it('save : refuse un skin du jeu', async () => {
    const modern = theme('Modern');
    const nouvelAn = theme('NouvelAn');
    await assert.rejects(
      writer.save(nouvelAn, {}, nouvelAn.mtimeMs, {
        skin: modern.skins[0],
        edits: { Textures: { MainBG: 'x.jpg' } },
        version: modern.skins[0].mtimeMs,
      }),
      { code: 'THEME_READ_ONLY' },
    );
  });

  it('saveAs : le fond changé est appliqué au skin copié (et l’image copiée)', async () => {
    await writeFile(path.join(dirs.workDir, 'NouvelAn', '[bg-main]autre.jpg'), 'img');
    const nouvelAn = theme('NouvelAn');
    await writer.saveAs(nouvelAn, {}, 'Autre', {
      skin: nouvelAn.skins[0],
      edits: { Textures: { MainBG: '[bg-main]autre.jpg' } },
    });
    const text = await readFile(path.join(dirs.workDir, 'Autre', '2026.ini'), 'utf8');
    assert.match(text, /^MainBG\s*= \[bg-main\]autre\.jpg$/m);
    await stat(path.join(dirs.workDir, 'Autre', '[bg-main]autre.jpg'));
    assert.doesNotMatch(await readFile(nouvelAn.skins[0].file, 'utf8'), /autre/);
  });

  it('saveAs : refusé sans THEMES_DIR', async () => {
    const noDir = createThemeWriter({ library, themesDir: null, backupDir });
    await assert.rejects(noDir.saveAs(theme('NouvelAn'), {}, 'Autre'), {
      code: 'EDITING_DISABLED',
    });
  });

  describe('importBackground', () => {
    /** PNG minimal : signature + bloc IHDR (taille seule). */
    const png = (/** @type {number} */ width, /** @type {number} */ height) => {
      const bytes = new Uint8Array(8 + 4 + 4 + 8 + 5);
      bytes.set([
        0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0x0d, 0x49, 0x48, 0x44, 0x52,
      ]);
      const view = new DataView(bytes.buffer);
      view.setUint32(16, width);
      view.setUint32(20, height);
      return bytes;
    };
    const folder = () => path.join(dirs.workDir, 'NouvelAn');
    const skinOf = (/** @type {string} */ name) => theme(name).skins[0];

    it('fond déjà présent sous un autre nom : réutilisé, aucun fichier créé', async () => {
      const skin = skinOf('NouvelAn');
      const bytes = new Uint8Array(await readFile(path.join(folder(), '[bg-main]2026.jpg')));
      const before = await readdir(folder());
      const result = await writer.importBackground(skin, 'loading', 'Copie', bytes);
      assert.equal(result.value, '[bg-main]2026.jpg');
      assert.equal(result.reused, true);
      assert.equal(result.duplicateOf, '[bg-main]2026.jpg');
      assert.deepEqual(await readdir(folder()), before);
    });

    it('fond identique à une image d’élément : copie propre, doublon signalé', async () => {
      // L'image d'élément est remplacée sur place quand on la réimporte : le fond ne doit
      // pas la partager.
      const skin = skinOf('NouvelAn');
      const bytes = png(1024, 768);
      await writeFile(path.join(folder(), '[main]ButtonSoloImg.png'), bytes);
      const result = await writer.importBackground(skin, 'main', 'Solo', bytes);
      assert.equal(result.value, '[bg-main]Solo.png');
      assert.equal(result.reused, false);
      assert.equal(result.duplicateOf, '[main]ButtonSoloImg.png');
    });

    it('copie l’image dans le dossier du skin sans toucher au fichier du skin', async () => {
      const skin = skinOf('NouvelAn');
      const skinBefore = await readFile(skin.file, 'utf8');
      const bytes = png(1024, 768);
      const result = await writer.importBackground(skin, 'loading', 'Neige', bytes);
      assert.deepEqual(result, {
        value: '[bg-load]Neige.png',
        width: 1024,
        height: 768,
        reused: false,
        replaced: false,
        duplicateOf: null,
        warnings: [],
      });
      assert.deepEqual(
        new Uint8Array(await readFile(path.join(folder(), '[bg-load]Neige.png'))),
        bytes,
      );
      assert.equal(await readFile(skin.file, 'utf8'), skinBefore);
    });

    it('refuse un fichier déjà présent (409) et le laisse intact', async () => {
      const skin = skinOf('NouvelAn');
      const bytes = png(1024, 768);
      await writer.importBackground(skin, 'loading', 'Neige', bytes);
      await assert.rejects(writer.importBackground(skin, 'loading', 'Neige', png(800, 600)), {
        code: 'BACKGROUND_EXISTS',
        status: 409,
      });
      assert.deepEqual(
        new Uint8Array(await readFile(path.join(folder(), '[bg-load]Neige.png'))),
        bytes,
      );
    });

    it('refuse un nom dangereux (400) sans créer de fichier', async () => {
      const skin = skinOf('NouvelAn');
      const before = await readdir(folder());
      for (const name of ['../Neige', 'a/b', 'Noël']) {
        await assert.rejects(writer.importBackground(skin, 'loading', name, png(1024, 768)), {
          code: 'INVALID_FILE_NAME',
          status: 400,
        });
      }
      assert.deepEqual(await readdir(folder()), before);
    });

    it('refuse un contenu qui n’est pas une image (400)', async () => {
      const text = new TextEncoder().encode('ceci n’est pas une image');
      await assert.rejects(writer.importBackground(skinOf('NouvelAn'), 'main', 'Texte', text), {
        code: 'INVALID_IMAGE',
        status: 400,
      });
    });

    it('refuse un fichier de plus de 20 Mo (413), avant toute lecture du contenu', async () => {
      const big = new Uint8Array(MAX_BACKGROUND_BYTES + 1);
      await assert.rejects(writer.importBackground(skinOf('NouvelAn'), 'main', 'Gros', big), {
        code: 'IMAGE_TOO_LARGE',
        status: 413,
      });
    });

    it('refuse un skin du jeu (403) et ne touche pas au jeu', async () => {
      const modernDir = path.join(dirs.usdxThemes, 'Modern');
      const before = await readdir(modernDir);
      await assert.rejects(
        writer.importBackground(skinOf('Modern'), 'main', 'Neige', png(1024, 768)),
        { code: 'THEME_READ_ONLY', status: 403 },
      );
      assert.deepEqual(await readdir(modernDir), before);
    });

    it('signale une image qui n’est pas en 4:3', async () => {
      const result = await writer.importBackground(
        skinOf('NouvelAn'),
        'main',
        'Large',
        png(1920, 1080),
      );
      assert.deepEqual(result.warnings, ['NOT_4_3']);
    });
  });

  describe('importButtonImage', () => {
    /** PNG minimal : signature + bloc IHDR (taille seule). */
    const png = (/** @type {number} */ width, /** @type {number} */ height) => {
      const bytes = new Uint8Array(8 + 4 + 4 + 8 + 5);
      bytes.set([
        0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0x0d, 0x49, 0x48, 0x44, 0x52,
      ]);
      const view = new DataView(bytes.buffer);
      view.setUint32(16, width);
      view.setUint32(20, height);
      return bytes;
    };
    /** JPEG minimal : SOI puis SOF0 (hauteur, largeur). */
    const jpeg = () =>
      new Uint8Array([0xff, 0xd8, 0xff, 0xc0, 0, 11, 8, 0, 50, 0, 200, 3, 0, 0, 0, 0]);
    const folder = () => path.join(dirs.workDir, 'NouvelAn');
    const skinOf = (/** @type {string} */ name) => theme(name).skins[0];

    it('copie le PNG dans le dossier du skin sous [<écran ou popup>]<nom>.png', async () => {
      const skin = skinOf('NouvelAn');
      const skinBefore = await readFile(skin.file, 'utf8');
      const bytes = png(200, 50);
      const result = await writer.importButtonImage(skin, 'search', 'Dore', bytes);
      assert.deepEqual(result, {
        value: '[popup-search]Dore.png',
        width: 200,
        height: 50,
        reused: false,
        replaced: false,
        duplicateOf: null,
      });
      assert.deepEqual(
        new Uint8Array(await readFile(path.join(folder(), '[popup-search]Dore.png'))),
        bytes,
      );
      assert.equal(await readFile(skin.file, 'utf8'), skinBefore);
    });

    it('même image pour deux popups : un fichier par popup', async () => {
      const skin = skinOf('NouvelAn');
      const bytes = png(300, 200);
      const quit = await writer.importButtonImage(skin, 'quit', 'Ombre', bytes);
      const search = await writer.importButtonImage(skin, 'search', 'Ombre', bytes);
      assert.equal(quit.value, '[popup-question]Ombre.png');
      assert.equal(search.value, '[popup-search]Ombre.png');
      assert.equal(search.reused, false);
      // Copie propre à l'élément (elle peut être remplacée seule), signalée comme identique.
      assert.equal(search.duplicateOf, '[popup-question]Ombre.png');
    });

    it('réutilise un fichier de même nom au contenu identique, sans le réécrire', async () => {
      const skin = skinOf('NouvelAn');
      const bytes = png(120, 40);
      await writer.importButtonImage(skin, 'options', 'Meme', bytes);
      const file = path.join(folder(), '[options]Meme.png');
      const before = (await stat(file)).mtimeMs;
      const again = await writer.importButtonImage(skin, 'options', 'Meme', bytes);
      assert.deepEqual(again, {
        value: '[options]Meme.png',
        width: 120,
        height: 40,
        reused: true,
        replaced: false,
        duplicateOf: null,
      });
      assert.equal((await stat(file)).mtimeMs, before);
      // Rien n'est remplacé : aucune sauvegarde.
      assert.equal(
        await exists(path.join(backupDir, STAMP, 'NouvelAn', '[options]Meme.png')),
        false,
      );
    });

    it('remplace un fichier de même nom au contenu différent, après sauvegarde', async () => {
      const skin = skinOf('NouvelAn');
      const old = png(120, 40);
      await writer.importButtonImage(skin, 'options', 'ButtonGameImg', old);
      const result = await writer.importButtonImage(skin, 'options', 'ButtonGameImg', png(160, 60));
      assert.deepEqual(result, {
        value: '[options]ButtonGameImg.png',
        width: 160,
        height: 60,
        reused: false,
        replaced: true,
        duplicateOf: null,
      });
      assert.deepEqual(
        new Uint8Array(await readFile(path.join(folder(), '[options]ButtonGameImg.png'))),
        png(160, 60),
      );
      const saved = path.join(backupDir, STAMP, 'NouvelAn', '[options]ButtonGameImg.png');
      assert.deepEqual(new Uint8Array(await readFile(saved)), old);
    });

    it('icône partagée : [icon]<nom>.png, remplacée après sauvegarde', async () => {
      const skin = skinOf('NouvelAn');
      const first = await writer.importIcon(skin, 'PartyIcon', png(64, 64));
      assert.equal(first.value, '[icon]PartyIcon.png');
      const second = await writer.importIcon(skin, 'PartyIcon', png(128, 128));
      assert.equal(second.replaced, true);
      const saved = path.join(backupDir, STAMP, 'NouvelAn', '[icon]PartyIcon.png');
      assert.deepEqual(new Uint8Array(await readFile(saved)), png(64, 64));
      await assert.rejects(writer.importIcon(skin, 'Photo', jpeg()), { code: 'PNG_REQUIRED' });
    });

    it('refuse un JPEG (400 PNG_REQUIRED) sans créer de fichier', async () => {
      const before = await readdir(folder());
      await assert.rejects(writer.importButtonImage(skinOf('NouvelAn'), 'main', 'Photo', jpeg()), {
        code: 'PNG_REQUIRED',
        status: 400,
      });
      assert.deepEqual(await readdir(folder()), before);
    });

    it('refuse un nom dangereux (400) et un skin du jeu (403)', async () => {
      const skin = skinOf('NouvelAn');
      await assert.rejects(writer.importButtonImage(skin, 'main', '../Dore', png(10, 10)), {
        code: 'INVALID_FILE_NAME',
        status: 400,
      });
      const modernDir = path.join(dirs.usdxThemes, 'Modern');
      const before = await readdir(modernDir);
      await assert.rejects(
        writer.importButtonImage(skinOf('Modern'), 'main', 'Dore', png(10, 10)),
        {
          code: 'THEME_READ_ONLY',
          status: 403,
        },
      );
      assert.deepEqual(await readdir(modernDir), before);
    });
  });
});
