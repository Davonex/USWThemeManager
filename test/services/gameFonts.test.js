// @ts-check
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { after, beforeEach, describe, it } from 'node:test';
import { readFontMetrics } from '../../src/parsers/ttfMetrics.js';
import { createGameFonts } from '../../src/services/gameFonts.js';

/**
 * Police TrueType minimale : en-tête + tables « head » et « hhea » (métriques seules).
 * @param {{ unitsPerEm?: number, ascender?: number, descender?: number }} [metrics]
 */
export function fakeTtf({ unitsPerEm = 2048, ascender = 1900, descender = -500 } = {}) {
  const bytes = new Uint8Array(12 + 2 * 16 + 54 + 36);
  const view = new DataView(bytes.buffer);
  view.setUint32(0, 0x00010000);
  view.setUint16(4, 2);
  const headOffset = 12 + 32;
  const hheaOffset = headOffset + 54;
  [
    ['head', headOffset, 54],
    ['hhea', hheaOffset, 36],
  ].forEach(([tag, offset, length], index) => {
    const record = 12 + index * 16;
    for (let c = 0; c < 4; c++) view.setUint8(record + c, String(tag).charCodeAt(c));
    view.setUint32(record + 8, Number(offset));
    view.setUint32(record + 12, Number(length));
  });
  view.setUint16(headOffset + 18, unitsPerEm);
  view.setInt16(hheaOffset + 4, ascender);
  view.setInt16(hheaOffset + 6, descender);
  return bytes;
}

const FONTS_INI = [
  '; commentaire',
  '[Font_NotoSans]',
  'Name=Noto Sans',
  'RegularFile=NotoSans/Regular.ttf',
  'BoldFile=NotoSans/Bold.ttf',
  'OutlineFile=NotoSans/Bold.ttf',
  'OutlineOutline=0.06',
  '',
  '[Font_FreeSans]',
  'Name=Free Sans',
  'RegularFile=FreeSans/FreeSans.ttf',
  '',
].join('\r\n');

describe('gameFonts', () => {
  let dir = '';
  let backups = '';
  beforeEach(async () => {
    dir = await mkdtemp(path.join(os.tmpdir(), 'uswtm-fonts-'));
    backups = path.join(dir, '..', `${path.basename(dir)}-backups`);
    await mkdir(path.join(dir, 'NotoSans'));
    await mkdir(path.join(dir, 'FreeSans'));
    await writeFile(path.join(dir, 'fonts.ini'), FONTS_INI);
    await writeFile(
      path.join(dir, 'NotoSans', 'Regular.ttf'),
      fakeTtf({ unitsPerEm: 1000, ascender: 1069, descender: -293 }),
    );
    await writeFile(
      path.join(dir, 'NotoSans', 'Bold.ttf'),
      fakeTtf({ unitsPerEm: 1000, ascender: 1069, descender: -293 }),
    );
    await writeFile(path.join(dir, 'FreeSans', 'FreeSans.ttf'), fakeTtf());
  });
  after(async () => {
    await rm(dir, { recursive: true, force: true });
    await rm(backups, { recursive: true, force: true });
  });

  it('métriques de chaque style ; style sans fichier → fichier du style normal', async () => {
    const fonts = createGameFonts({ fontsDir: dir });
    const info = await fonts.info();
    assert.deepEqual(
      info.map((f) => f.name),
      ['Noto Sans', 'Free Sans'],
    );
    assert.deepEqual(info[0].styles[2], {
      unitsPerEm: 1000,
      ascender: 1069,
      descender: 293,
      outline: 0.06,
    });
    assert.deepEqual(info[1].styles[1], {
      unitsPerEm: 2048,
      ascender: 1900,
      descender: 500,
      outline: 0,
    });
    assert.equal(await fonts.file(1, 3), path.join(dir, 'FreeSans', 'FreeSans.ttf'));
    assert.equal(await fonts.file(9, 0), null);
  });

  it('import : fichiers copiés, section ajoutée à la fin (numéros inchangés), sauvegarde', async () => {
    const fonts = createGameFonts({ fontsDir: dir, writable: true, backupDir: backups });
    const result = await fonts.importFont({ name: 'Ma Police', regular: fakeTtf(), bold: null });
    assert.deepEqual(result, { index: 2 });
    assert.deepEqual(await fonts.names(), ['Noto Sans', 'Free Sans', 'Ma Police']);
    const ini = await readFile(path.join(dir, 'fonts.ini'), 'utf8');
    assert.ok(ini.startsWith(FONTS_INI), 'contenu existant inchangé');
    assert.match(
      ini,
      /\r\n\[Font_MaPolice\]\r\nName=Ma Police\r\nRegularFile=MaPolice\/MaPolice-Regular\.ttf\r\n/,
    );
    assert.match(ini, /BoldFile=MaPolice\/MaPolice-Regular\.ttf/, 'sans gras : même fichier');
    assert.deepEqual(await readdir(path.join(dir, 'MaPolice')), ['MaPolice-Regular.ttf']);
    const [stamp] = await readdir(backups);
    assert.equal(
      await readFile(path.join(backups, stamp, 'fonts', 'fonts.ini'), 'utf8'),
      FONTS_INI,
    );
  });

  it('import refusé : dossier du jeu, nom pris, fichier qui n’est pas une police', async () => {
    const readOnly = createGameFonts({ fontsDir: dir });
    await assert.rejects(readOnly.importFont({ name: 'X', regular: fakeTtf(), bold: null }), {
      code: 'FONTS_READ_ONLY',
    });
    const fonts = createGameFonts({ fontsDir: dir, writable: true });
    await assert.rejects(fonts.importFont({ name: 'free sans', regular: fakeTtf(), bold: null }), {
      code: 'FONT_ALREADY_EXISTS',
    });
    await assert.rejects(
      fonts.importFont({ name: 'Autre', regular: new TextEncoder().encode('<html>'), bold: null }),
      { code: 'INVALID_FONT_FILE' },
    );
    await assert.rejects(fonts.importFont({ name: '../x', regular: fakeTtf(), bold: null }), {
      code: 'INVALID_FONT_NAME',
    });
  });

  it('readFontMetrics : null pour un fichier tronqué', () => {
    assert.equal(readFontMetrics(fakeTtf().slice(0, 20)), null);
  });
});
