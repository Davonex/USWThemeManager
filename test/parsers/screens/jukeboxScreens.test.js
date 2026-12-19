// @ts-check
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { parseIni } from '../../../src/parsers/iniFile.js';
import { readButton } from '../../../src/parsers/menuElements.js';
import { readScreenBackground } from '../../../src/parsers/screenBackground.js';
import {
  buildJukeboxPlaylistScene,
  buildJukeboxScene,
  JUKEBOX_LYRIC_BARS,
} from '../../../src/parsers/screens/jukeboxScreens.js';
import { createSectionResolver } from '../../../src/parsers/sectionResolver.js';
import { loadIniFixture } from '../../helpers/fixtures.js';
import { createThemeContext } from '../../helpers/themeContext.js';

/** @typedef {import('../../../src/parsers/drawList.js').Primitive} Primitive */

/**
 * Sections modifiables dans l'ordre de leur première apparition (images et textes).
 * @param {Primitive[]} primitives
 */
const sectionOrder = (primitives) => [
  ...new Set(
    primitives.flatMap((p) => {
      if (p.kind === 'image' && p.editable) return [p.editable.section];
      if (p.kind === 'text' && p.section) return [p.section];
      return [];
    }),
  ),
];

/**
 * @param {Primitive[]} primitives
 * @param {string} section
 */
const imagesOf = (primitives, section) =>
  primitives.flatMap((p) => (p.kind === 'image' && p.editable?.section === section ? [p] : []));

/**
 * @param {Primitive[]} primitives
 * @param {string} section
 */
const textsOf = (primitives, section) =>
  primitives.flatMap((p) => (p.kind === 'text' && p.section === section ? [p] : []));

describe('écrans du Jukebox', () => {
  it('playlist : Toutes les chansons sélectionnée, puis ---', async () => {
    const context = await createThemeContext();
    const scene = buildJukeboxPlaylistScene(context);
    const texts = scene.flatMap((p) => (p.kind === 'text' ? [p.text] : []));
    assert.ok(texts.includes(context.translate('PARTY_PLAYLIST_ALL')));
    assert.ok(texts.includes('---'));
    const arrows = scene.filter((p) => p.kind === 'image' && p.texture.startsWith('Select_Arrow'));
    // ShowArrows imposé par le code : flèche droite seulement (premier des 4 choix).
    assert.equal(arrows.length, 1);
    const [first] = imagesOf(scene, 'JukeboxPlaylistSelectPlayList');
    const [second] = imagesOf(scene, 'JukeboxPlaylistSelectPlayList2');
    assert.notDeepEqual(
      first?.kind === 'image' && first.color,
      second?.kind === 'image' && second.color,
    );
  });

  it('lecture : ordre de dessin du jeu', async () => {
    const scene = buildJukeboxScene(await createThemeContext());
    assert.deepEqual(sectionOrder(scene), [
      'JukeboxTimeBackground',
      'JukeboxTimeProgress',
      'JukeboxSongListBackground',
      'JukeboxSongCover',
      'JukeboxSongListUp',
      'JukeboxSongListDown',
      'JukeboxListText',
      'JukeboxCountText',
      'JukeboxFind',
      'JukeboxFindText2',
      'JukeboxSort',
      'JukeboxSortText1',
      'JukeboxSortText2',
      'JukeboxRepeat',
      'JukeboxRandom',
      'JukeboxLyric',
      'JukeboxSongListClose',
      'JukeboxOptions',
      'JukeboxSongListFixPin',
      'JukeboxPlayPause',
      'JukeboxSongDescription',
      'JukeboxSongDescriptionText1',
    ]);
    const firstLyric = scene.findIndex((p) => p.kind === 'lyric');
    const firstList = scene.findIndex(
      (p) => p.kind === 'image' && p.editable?.section === 'JukeboxTimeBackground',
    );
    assert.ok(firstLyric >= 0 && firstLyric < firstList);
  });

  it('lecture : 10 lignes, 1re sélectionnée', async () => {
    const context = await createThemeContext();
    const scene = buildJukeboxScene(context);
    const theme = readButton(context, 'JukeboxSongDescription');
    const rows = imagesOf(scene, 'JukeboxSongDescription');
    assert.equal(rows.length, 10);
    rows.forEach((row, index) => {
      assert.equal(row.y, theme.y + theme.h * index);
    });
    assert.deepEqual(rows[0]?.color, theme.color);
    assert.deepEqual(rows[1]?.color, theme.dColor);
    const lines = scene.flatMap((p) => (p.kind === 'text' && p.text.includes(' - ') ? [p] : []));
    assert.equal(lines.length, 10);
    // Tri par artiste (Ini.Sorting par défaut) : la liste commence par ABBA.
    assert.equal(lines[0]?.text, 'ABBA - Dancing Queen');
    for (const line of lines) assert.deepEqual(line.color, [1, 1, 1]);
    assert.equal(textsOf(scene, 'JukeboxCountText')[0]?.text, '1/25');
  });

  it("lecture : chaque ligne garde le Y du thème dans l'éditeur", async () => {
    const context = await createThemeContext();
    const theme = readButton(context, 'JukeboxSongDescription');
    const rows = imagesOf(buildJukeboxScene(context), 'JukeboxSongDescription');
    assert.equal(rows[3]?.y, theme.y + 3 * theme.h);
    assert.equal(rows[3]?.editable?.y, theme.y);
  });

  it("lecture : chaque ligne garde les textes du bouton dans l'éditeur", async () => {
    const rows = imagesOf(buildJukeboxScene(await createThemeContext()), 'JukeboxSongDescription');
    for (const row of rows) {
      assert.deepEqual(
        row.editable?.texts.map((text) => text.section),
        ['JukeboxSongDescriptionText1', 'JukeboxSongDescriptionText2'],
      );
    }
  });

  it("lecture : barre d'avancement dessinée après la liste (SingDrawJukeboxTimeBar)", async () => {
    const scene = buildJukeboxScene(await createThemeContext());
    const bar = scene.findIndex((p) => p.kind === 'rect' && p.w < 800);
    const lastRow = scene.findLastIndex(
      (p) => p.kind === 'image' && p.editable?.section === 'JukeboxSongDescription',
    );
    assert.ok(bar > lastRow);
  });

  it('lecture : [JukeboxBackground] ignoré (le jeu ne le charge pas)', async () => {
    const base = await createThemeContext();
    const context = {
      ...base,
      resolver: createSectionResolver(
        parseIni('[JukeboxBackground]\nTex = MainBG\n'),
        await loadIniFixture('themes/Modern.ini'),
      ),
    };
    assert.equal(readScreenBackground(context.resolver, 'jukebox').texture, null);
    const [first] = buildJukeboxScene(context);
    assert.equal(first?.kind, 'rect');
  });

  it('lecture : textes de bouton sur une ligne (AddButtonText ne reçoit pas W)', async () => {
    const scene = buildJukeboxScene(await createThemeContext());
    const row = textsOf(scene, 'JukeboxSongDescriptionText1')[0];
    assert.ok(row);
    // Primitive sans largeur : dessinée sur une seule ligne.
    assert.equal(row.w, undefined);
  });

  it('lecture : Tri et Recherche', async () => {
    const context = await createThemeContext();
    const scene = buildJukeboxScene(context);
    assert.equal(
      textsOf(scene, 'JukeboxSortText1')[0]?.text,
      context.translate('OPTION_VALUE_ARTIST'),
    );
    assert.equal(textsOf(scene, 'JukeboxFindText1').length, 0);
    assert.equal(textsOf(scene, 'JukeboxFindText2')[0]?.text, context.translate('JUKEBOX_FIND'));
  });

  it("lecture : barre d'avancement", async () => {
    const context = await createThemeContext();
    const scene = buildJukeboxScene(context);
    const [zone] = imagesOf(scene, 'JukeboxTimeProgress');
    assert.equal(zone?.editable?.kind, 'area');
    assert.equal(zone?.alpha, 0);
    const bar = scene.find(
      (p) => p.kind === 'rect' && zone && p.x === zone.x && p.y === zone.y && p.h === zone.h,
    );
    assert.ok(bar?.kind === 'rect');
    assert.equal(bar.w, (zone?.w ?? 0) * 0.4);
    const menu = context.resolver.sectionList('JukeboxSongMenuTimeProgress');
    assert.ok(menu.length > 0);
    const dark = context.colors.get('ColorDark');
    assert.deepEqual(bar.color, [dark?.r, dark?.g, dark?.b]);
  });

  it('lecture : pochette position seulement, image SongCover, alpha 0,7', async () => {
    const [cover] = imagesOf(buildJukeboxScene(await createThemeContext()), 'JukeboxSongCover');
    assert.equal(cover?.texture, 'SongCover');
    assert.equal(cover?.alpha, 0.7);
    assert.equal(cover?.editable?.kind, 'area');
    assert.deepEqual([cover?.x, cover?.y, cover?.w, cover?.h], [160, 385, 110, 100]);
  });

  it('thème sans ces sections : paroles seules (fond noir)', () => {
    const context = {
      resolver: createSectionResolver(parseIni(''), null),
      colors: new Map(),
      translate: (/** @type {string} */ id) => id,
    };
    assert.deepEqual(buildJukeboxPlaylistScene(context), []);
    const scene = buildJukeboxScene(context);
    assert.deepEqual([...new Set(scene.map((p) => p.kind))], ['rect', 'lyric']);
    const lyrics = scene.filter((p) => p.kind === 'lyric');
    assert.deepEqual(
      lyrics.map((p) => (p.kind === 'lyric' ? [p.x, p.y, p.w, p.h] : [])),
      [
        [JUKEBOX_LYRIC_BARS.upper.x, JUKEBOX_LYRIC_BARS.upper.y, 720, 52],
        [JUKEBOX_LYRIC_BARS.lower.x, JUKEBOX_LYRIC_BARS.lower.y, 720, 52],
      ],
    );
  });
});
