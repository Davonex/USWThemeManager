// @ts-check
import assert from 'node:assert/strict';
import { utimes } from 'node:fs/promises';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import { skinColorIndex } from '../../src/parsers/skinFile.js';
import { buildPreview } from '../../src/services/previewService.js';
import { createThemeLibrary } from '../../src/services/themeLibrary.js';
import { createThemeDirs } from '../helpers/themeDirs.js';

describe('buildPreview', () => {
  /** @type {Awaited<ReturnType<typeof createThemeDirs>>} */
  let dirs;
  /** @type {ReturnType<typeof createThemeLibrary>} */
  let library;

  before(async () => {
    dirs = await createThemeDirs();
    library = createThemeLibrary({ themeDirs: [dirs.workDir, dirs.usdxThemes] });
    await library.load();
  });
  after(() => dirs.cleanup());

  /** @param {string} themeName @param {string} colorName */
  async function preview(themeName, colorName) {
    const theme = /** @type {any} */ (library.findTheme(themeName));
    return buildPreview(library, theme, theme.skins[0], skinColorIndex(colorName), (id) => id);
  }

  it('note de l’écran Score choisie (options.rating) et libellés des 8 notes', async () => {
    const theme = /** @type {any} */ (library.findTheme('NouvelAn'));
    const result = await buildPreview(
      library,
      theme,
      theme.skins[0],
      skinColorIndex('Brown'),
      (id) => id,
      {},
      {},
      { rating: 1 },
    );
    const picture = result.screens.score.elements?.find(
      (p) => p.kind === 'image' && p.editable?.kind === 'rating',
    );
    assert.equal(picture?.kind === 'image' && picture.editable?.texture, 'Rating_1');
    assert.equal(result.scoreRatings.length, 8);
    assert.equal(result.scoreRatings[0], 'SING_SCORE_TONE_DEAF');
  });

  it('nombre de joueurs de l’écran Score (options.players)', async () => {
    const theme = /** @type {any} */ (library.findTheme('NouvelAn'));
    const result = await buildPreview(
      library,
      theme,
      theme.skins[0],
      skinColorIndex('Brown'),
      (id) => id,
      {},
      {},
      { rating: 3, players: 2 },
    );
    const pictures = result.screens.score.elements?.flatMap((p) =>
      p.kind === 'image' && p.editable?.kind === 'rating' ? [p.editable.texture] : [],
    );
    assert.deepEqual(pictures, ['Rating_3', 'Rating_2']);
  });

  it('lecture du Jukebox : fond de la chanson, rien à choisir', async () => {
    const theme = /** @type {any} */ (library.findTheme('NouvelAn'));
    const result = await buildPreview(
      library,
      theme,
      theme.skins[0],
      skinColorIndex('Brown'),
      (id) => id,
    );
    assert.equal(result.screens.jukebox.songBackground, true);
    assert.equal(result.screens.jukebox.texture, null);
    assert.equal(result.screens.jukeboxPlaylist.songBackground, undefined);
  });

  it('option stat transmise au détail des statistiques', async () => {
    const theme = /** @type {any} */ (library.findTheme('NouvelAn'));
    const result = await buildPreview(
      library,
      theme,
      theme.skins[0],
      skinColorIndex('Brown'),
      (id) => id,
      {},
      {},
      { stat: '3' },
    );
    const title = result.screens.statDetail.elements?.find(
      (p) => p.kind === 'text' && p.section === 'StatDetailTextDescription',
    );
    assert.equal(title?.kind === 'text' && title.text, 'STAT_DESC_BANDS');
  });

  it('éléments masqués : ajoutés à la fin, marqués hidden, sans changer le reste', async () => {
    const theme = /** @type {any} */ (library.findTheme('NouvelAn'));
    /** @param {Record<string, Record<string, string>>} edits */
    const main = async (edits) =>
      (
        await buildPreview(
          library,
          theme,
          theme.skins[0],
          skinColorIndex('Brown'),
          (id) => id,
          edits,
        )
      ).screens.main.elements ?? [];
    const shown = await main({});
    const hidden = await main({ MainButtonMulti: { Visible: '0' } });
    const multi = hidden.filter(
      (/** @type {any} */ p) =>
        p.editable?.section === 'MainButtonMulti' || p.section === 'MainButtonMultiText1',
    );
    assert.ok(multi.length > 0 && multi.every((/** @type {any} */ p) => p.hidden === true));
    assert.equal(
      shown.some((/** @type {any} */ p) => p.hidden),
      false,
    );
    // Texte du bouton Fête : hérite de MainButtonSoloText1 ; un Text vide afficherait Chanter.
    const button = shown.find((/** @type {any} */ p) => p.editable?.section === 'MainButtonMulti');
    assert.deepEqual(
      button?.editable?.texts.map((/** @type {any} */ t) => [t.section, t.enabled, t.inherited]),
      [['MainButtonMultiText1', true, 'SING_SING']],
    );
    // Masqué en coupant l'héritage : Inherits à remettre en le réaffichant.
    const cut = await main({ MainButtonMultiText1: { Text: '', Inherits: '' } });
    const cutButton = cut.find((/** @type {any} */ p) => p.editable?.section === 'MainButtonMulti');
    assert.deepEqual(
      cutButton?.editable?.texts.map((/** @type {any} */ t) => [
        t.textId,
        t.inherited,
        t.inherits,
        t.restoreInherits,
      ]),
      [['', '', '', 'MainButtonSoloText1']],
    );
  });

  it('menu principal : groupe ouvert (options.group) et groupes de l’écran', async () => {
    const theme = /** @type {any} */ (library.findTheme('NouvelAn'));
    /** @param {Record<string, unknown>} options */
    const main = async (options) =>
      (
        await buildPreview(
          library,
          theme,
          theme.skins[0],
          skinColorIndex('Brown'),
          (id) => id,
          {},
          {},
          options,
        )
      ).screens.main;
    const stats = (/** @type {any} */ screen) =>
      screen.elements.some((/** @type {any} */ p) => p.editable?.section === 'MainButtonStats');
    assert.equal(stats(await main({})), false);
    assert.equal(stats(await main({ group: '1' })), true);
    // Bouton sélectionné : Statistiques (rang 3) ouvre son groupe ; liste des boutons fournie.
    assert.equal(stats(await main({ button: '3' })), true);
    assert.deepEqual(
      (await main({})).buttons?.map((/** @type {any} */ b) => b.section).slice(0, 3),
      ['MainButtonSolo', 'MainButtonMulti', 'MainButtonJukebox'],
    );
    // Liste des groupes : seulement pour l'écran qui les dessine (pas sous « Quitter »).
    assert.deepEqual((await main({})).groups, [
      {
        index: 1,
        section: 'MainButtonCollection1',
        label: 'SING_TOOLS',
        hasButtons: true,
        hidden: false,
        restoreX: 560,
      },
    ]);
    const result = await buildPreview(
      library,
      theme,
      theme.skins[0],
      skinColorIndex('Brown'),
      (id) => id,
      {},
      {},
      { group: '1' },
    );
    assert.equal(result.screens.quit.groups, undefined);
    const closed = await buildPreview(
      library,
      theme,
      theme.skins[0],
      skinColorIndex('Brown'),
      (id) => id,
    );
    assert.equal(result.screens.quit.elements?.length, closed.screens.quit.elements?.length);
  });

  it('groupe masqué : X à remettre lu dans le thème enregistré, sinon le thème de base', async () => {
    const theme = /** @type {any} */ (library.findTheme('NouvelAn'));
    const result = await buildPreview(
      library,
      theme,
      theme.skins[0],
      skinColorIndex('Brown'),
      (id) => id,
      {
        MainButtonCollection1: { X: '-1000' },
        MainButtonStats: { Parent: '0' },
      },
    );
    const [group] = result.screens.main.groups ?? [];
    assert.deepEqual([group.hidden, group.hasButtons, group.restoreX], [true, false, 560]);
    // Groupe vide mais masqué : voulu, pas d'avertissement.
    assert.equal(
      result.warnings.some((warning) => warning.code === 'EMPTY_BUTTON_GROUP'),
      false,
    );
    const visible = await buildPreview(
      library,
      theme,
      theme.skins[0],
      skinColorIndex('Brown'),
      (id) => id,
      {
        MainButtonStats: { Parent: '0' },
      },
    );
    assert.equal(
      visible.warnings.some((warning) => warning.code === 'EMPTY_BUTTON_GROUP'),
      true,
    );
  });

  it('palette calculée à partir de la teinte', async () => {
    const result = await preview('NouvelAn', 'Brown');
    assert.equal(result.color, 'Brown');
    assert.deepEqual(result.palette, {
      ColorDark: [192, 127, 31],
      ColorLight: [221, 180, 89],
      ColorLightest: [238, 214, 151],
    });
  });

  it('image remplacée sous le même nom : l’adresse change (pas d’image périmée)', async () => {
    const before = (await preview('NouvelAn', 'Brown')).screens.main.url;
    const file = path.join(dirs.workDir, 'NouvelAn', '[bg-main]2026.jpg');
    const later = new Date('2027-01-01T00:00:00Z');
    await utimes(file, later, later);
    const after = (await preview('NouvelAn', 'Brown')).screens.main.url;
    assert.notEqual(after, before);
    assert.match(after ?? '', new RegExp(`&t=${later.getTime()}$`));
  });

  it('fonds : image du skin, image de Modern via ../Modern, vidéo signalée', async () => {
    const { screens, warnings } = await preview('NouvelAn', 'Brown');
    // ?v= : date du skin (l'adresse change après un enregistrement, pas d'image périmée) ;
    // &t= : date du fichier image (l'adresse change quand l'image est remplacée).
    assert.match(
      screens.main.url ?? '',
      /^\/api\/themes\/NouvelAn\/skins\/2026\/textures\/MainBG\?v=\d+&t=\d+$/,
    );
    assert.match(screens.loading.url ?? '', /\/textures\/LoadingBG\?v=\d+&t=\d+$/);
    assert.equal(
      screens.main.file,
      '[bg-main]2026.jpg',
      'nom du fichier tel qu’écrit dans le skin',
    );
    assert.deepEqual(screens.quit.dialog, {
      texture: 'interface_dialog_background',
      file: null,
      usedBy: 'question',
    });
    assert.deepEqual(screens.loading.tint, [1, 1, 1]);
    assert.equal(screens.options.url, null);
    assert.ok(warnings.some((warning) => warning.code === 'VIDEO_TEXTURE'));
  });

  it('texture absente du skin : avertissement', async () => {
    const { screens, warnings } = await preview('Modern', 'Blue');
    assert.equal(screens.options.url, null);
    assert.deepEqual(warnings.find((warning) => warning.code === 'TEXTURE_NOT_DEFINED')?.params, {
      texture: 'OptionsBG',
    });
  });

  it('éléments des trois écrans : images avec URL, textes', async () => {
    const { screens } = await preview('Modern', 'Blue');
    const images = screens.main.elements?.filter((p) => p.kind === 'image') ?? [];
    assert.ok(images.length > 0);
    assert.ok(images.every((p) => p.kind === 'image' && p.url?.startsWith('/api/themes/Modern/')));
    assert.ok(screens.options.elements?.some((p) => p.kind === 'text'));
  });

  it('image introuvable : non dessinée, avertissement unique', async () => {
    const { screens, warnings } = await preview('Modern', 'Blue');
    // MainIcon est défini ; Leiste2 (pied de page) n'est pas dans le skin d'exemple
    assert.ok(screens.loading.elements?.some((p) => p.kind === 'text'));
    const codes = warnings.map((w) => JSON.stringify([w.code, w.params]));
    assert.equal(new Set(codes).size, codes.length);
  });

  it('signature de couleurs du thème et effet du sélecteur « Couleur »', async () => {
    const derived = await preview('NouvelAn', 'Brown');
    assert.deepEqual(derived.themeColors, { NA_Principal: [212, 175, 55] });
    const modern = await preview('Modern', 'Blue');
    assert.deepEqual(modern.themeColors, {
      White: [255, 255, 255],
      DarkRed: [155, 113, 113],
      Black: [0, 0, 0],
      Gold: [255, 223, 31],
    });
    assert.equal(modern.usesSkinColor, true);
  });

  it('reprend les avertissements de couleurs et d’héritage', async () => {
    const { warnings } = await preview('NouvelAn', 'Blue');
    const codes = warnings.map((warning) => warning.code);
    assert.ok(codes.includes('INVALID_COLOR'));
  });
});
