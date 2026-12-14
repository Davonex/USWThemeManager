// @ts-check
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { gamePlayerColor } from '../../../src/parsers/colorTable.js';
import {
  buildPartyOptionsScene,
  buildPartyPlayerScene,
  buildPartyRoundsScene,
} from '../../../src/parsers/screens/partyScreens.js';
import { createThemeContext } from '../../helpers/themeContext.js';

/** @typedef {import('../../../src/parsers/drawList.js').Primitive} Primitive */

/** @param {Primitive[]} primitives */
const texts = (primitives) => primitives.flatMap((p) => (p.kind === 'text' ? [p.text] : []));

/**
 * Couleur de la première image d'une section (bouton, ou fond des choix d'une liste).
 * @param {Primitive[]} primitives
 * @param {string} section
 */
const colorOf = (primitives, section) => {
  const image = primitives.find((p) => p.kind === 'image' && p.editable?.section === section);
  return image?.kind === 'image' ? image.color : null;
};

/** @param {Primitive[]} primitives */
const sections = (primitives) => [
  ...new Set(
    primitives.flatMap((p) => (p.kind === 'image' && p.editable ? [p.editable.section] : [])),
  ),
];

describe('écrans du mode Fête', () => {
  it('Options : Mode sélectionné, Classique, Facile, toutes les chansons, ---', async () => {
    const context = await createThemeContext();
    const scene = buildPartyOptionsScene(context);
    const all = texts(scene);
    for (const option of ['Classique', 'Facile', 'Toutes les chansons', '---']) {
      assert.ok(all.includes(option), option);
    }
    const light = context.colors.get('ColorLight');
    const dark = context.colors.get('ColorDark');
    assert.deepEqual(colorOf(scene, 'PartyOptionsSelectMode'), [light?.r, light?.g, light?.b]);
    assert.deepEqual(colorOf(scene, 'PartyOptionsSelectLevel'), [dark?.r, dark?.g, dark?.b]);
    // Listes ordinaires (sans ShowArrows dans le thème) : pas de flèches.
    assert.ok(!scene.some((p) => p.kind === 'image' && p.texture.startsWith('Select_Arrow')));
  });

  it("Joueurs : 2 équipes d'un joueur", async () => {
    const scene = buildPartyPlayerScene(await createThemeContext());
    const all = texts(scene);
    for (const name of ['Team1', 'Player1', 'Team2', 'Player5', "Nbre d'équipes", '2', '1']) {
      assert.ok(all.includes(name), name);
    }
    assert.ok(!all.includes('Team3') && !all.includes('Player2') && !all.includes('Player9'));
    assert.deepEqual(sections(scene), [
      'PartyPlayerTeam1Name',
      'PartyPlayerPlayer1Name',
      'PartyPlayerTeam2Name',
      'PartyPlayerPlayer5Name',
      'PartyPlayerSelectTeams',
      'PartyPlayerSelectPlayers1',
      'PartyPlayerSelectPlayers2',
    ]);
    // Couleurs d'équipe (TeamColorButton) : boutons non sélectionnés en couleur foncée.
    assert.deepEqual(colorOf(scene, 'PartyPlayerTeam1Name'), gamePlayerColor(1));
    assert.deepEqual(colorOf(scene, 'PartyPlayerPlayer5Name'), gamePlayerColor(2));
    assert.deepEqual(colorOf(scene, 'PartyPlayerSelectPlayers2'), gamePlayerColor(2));
  });

  it('Manches : 7 manches, mode hasard', async () => {
    const scene = buildPartyRoundsScene(await createThemeContext());
    const all = texts(scene);
    assert.ok(all.includes('7'));
    for (let round = 1; round <= 7; round++) assert.ok(all.includes(`Manche ${round}`), `${round}`);
    assert.equal(all.filter((text) => text === 'Mode hasard').length, 7);
    assert.equal(sections(scene).length, 8);
  });
});
