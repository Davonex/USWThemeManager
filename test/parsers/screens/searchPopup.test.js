// @ts-check
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { parseIni } from '../../../src/parsers/iniFile.js';
import { buildSearchPopupScene } from '../../../src/parsers/screens/searchPopup.js';
import { createSectionResolver } from '../../../src/parsers/sectionResolver.js';
import { applyEdits } from '../../../src/parsers/themeEdits.js';
import { loadIniFixture } from '../../helpers/fixtures.js';
import { createThemeContext } from '../../helpers/themeContext.js';

/** Champ de saisie comme dans Modern : bouton sans image ni texte. */
const SEARCH_FIELD = `[SongJumptoButtonSearchText]
X = 255
Y = 70
W = 290
H = 50
`;

/**
 * Fenêtre Recherche d'un thème dérivé de l'exemple Modern.
 * @param {string} themeText
 */
async function searchScene(themeText) {
  const context = await createThemeContext();
  const modern = await loadIniFixture('themes/Modern.ini');
  const resolver = createSectionResolver(parseIni(themeText), modern);
  return buildSearchPopupScene({ ...context, resolver }).filter((p) => !p.under);
}

describe('fenêtre Recherche : champ de saisie', () => {
  it('bouton sans image : zone cliquable invisible, texte d’exemple ajouté par le jeu', async () => {
    const scene = await searchScene(SEARCH_FIELD);
    const zone = scene.find((p) => p.kind === 'image' && p.editable?.kind === 'button');
    if (zone?.kind !== 'image') return assert.fail('zone du champ attendue');
    assert.deepEqual(
      [zone.texture, zone.x, zone.y, zone.w, zone.h, zone.editable?.section],
      ['', 255, 70, 290, 50, 'SongJumptoButtonSearchText'],
    );
    const text = scene.find((p) => p.kind === 'text' && p.text === 'Queen');
    if (text?.kind !== 'text') return assert.fail('texte d’exemple attendu');
    // AddButtonText(14, 20, '') : police 0, taille 30, blanc, à gauche.
    assert.deepEqual(
      [text.section, text.x, text.y, text.size, text.font, text.align, text.color],
      ['SongJumptoButtonSearchTextText1', 269, 90, 30, 0, 0, [1, 1, 1]],
    );
    assert.deepEqual(text.create, {
      SongJumptoButtonSearchText: { Texts: '1' },
      SongJumptoButtonSearchTextText1: {
        X: '14',
        Y: '20',
        Font: '0',
        Style: '0',
        Size: '30',
        Align: '0',
        ColR: '1',
        ColG: '1',
        ColB: '1',
      },
    });
  });

  it('une fois écrit (create puis une modification), le texte est lu dans le thème', async () => {
    const first = (await searchScene(SEARCH_FIELD)).find((p) => p.kind === 'text' && p.create);
    if (first?.kind !== 'text' || !first.create) return assert.fail('texte à créer attendu');
    const edits = structuredClone(first.create);
    edits.SongJumptoButtonSearchTextText1.Size = '40';
    const scene = await searchScene(applyEdits(SEARCH_FIELD, edits, null));
    const text = scene.find((p) => p.kind === 'text' && p.text === 'Queen');
    if (text?.kind !== 'text') return assert.fail('texte attendu');
    assert.deepEqual([text.x, text.y, text.size, text.create], [269, 90, 40, undefined]);
  });

  it('liste du type de recherche : modifiable même sans fond (TexSBG)', async () => {
    const scene = await searchScene(SEARCH_FIELD);
    const list = scene.filter((p) => p.kind === 'image' && p.editable?.kind === 'selectSlide');
    assert.ok(list.length > 0);
    assert.ok(scene.some((p) => p.kind === 'text' && p.text === 'SONG_JUMPTO_TYPE1'));
  });
});
