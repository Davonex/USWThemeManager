// @ts-check
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { gamePlayerColor } from '../../../src/parsers/colorTable.js';
import { parseIni } from '../../../src/parsers/iniFile.js';
import {
  buildTournamentOptionsScene,
  buildTournamentPlayerScene,
  buildTournamentRoundsScene,
  buildTournamentWinScene,
} from '../../../src/parsers/screens/tournamentScreens.js';
import { createSectionResolver } from '../../../src/parsers/sectionResolver.js';
import { createThemeContext } from '../../helpers/themeContext.js';

/** @typedef {import('../../../src/parsers/drawList.js').Primitive} Primitive */

/** @param {Primitive[]} primitives */
const texts = (primitives) => primitives.flatMap((p) => (p.kind === 'text' ? [p.text] : []));

/** @param {Primitive[]} primitives */
const sections = (primitives) => [
  ...new Set(
    primitives.flatMap((p) => (p.kind === 'image' && p.editable ? [p.editable.section] : [])),
  ),
];

/**
 * @param {Primitive[]} primitives
 * @param {string} section
 */
const imageOf = (primitives, section) =>
  primitives.find((p) => p.kind === 'image' && p.editable?.section === section);

describe('écrans du Tournoi', () => {
  it('Joueurs : 2 joueurs, noms traduits', async () => {
    const scene = buildTournamentPlayerScene(await createThemeContext());
    assert.deepEqual(sections(scene), [
      'PartyTournamentPlayerPlayer1Name',
      'PartyTournamentPlayerPlayer2Name',
      'PartyTournamentPlayerSelectPlayers',
    ]);
    const all = texts(scene);
    assert.ok(all.includes('Joueur 1') && all.includes('Joueur 2') && all.includes('2'));
    assert.ok(!all.includes('Joueur 3'));
  });

  it('Options : seule la finale, 1 manche', async () => {
    const scene = buildTournamentOptionsScene(await createThemeContext());
    assert.deepEqual(sections(scene), ['PartyTournamentOptionsSelectRoundsFinal']);
    assert.ok(texts(scene).includes('1'));
  });

  it('Manches : 8 joueurs sur les boutons 0, 3, 4, 7, 8, 11, 12, 15', async () => {
    const scene = buildTournamentRoundsScene(await createThemeContext());
    const block = (/** @type {number} */ b, /** @type {number} */ p) =>
      `PartyTournamentRoundsTextNameBlock${b}Player${p}`;
    assert.deepEqual(sections(scene), [
      block(1, 1),
      block(1, 4),
      block(1, 5),
      block(1, 8),
      block(2, 1),
      block(2, 4),
      block(2, 5),
      block(2, 8),
    ]);
    const names = texts(scene).filter((text) => text.startsWith('Joueur'));
    assert.deepEqual(
      names,
      Array.from({ length: 8 }, (_, index) => `Joueur ${index + 1}`),
    );
    // Marqueurs du duel : P1 sur le bouton 0, P2 sur le bouton 3 (NextPlayers X 6, Y -8).
    const marks = scene.flatMap((p) =>
      p.kind === 'text' && (p.text === 'P1' || p.text === 'P2') ? [[p.text, p.x, p.y]] : [],
    );
    assert.deepEqual(marks, [
      ['P1', 6 + 20 + 120, -8 + 130],
      ['P2', 6 + 20 + 120, -8 + 280],
    ]);
    // Bouton 0 sélectionné (couleur foncée du joueur 1), bouton 3 au repos (claire du 2).
    const first = imageOf(scene, block(1, 1));
    const second = imageOf(scene, block(1, 4));
    assert.deepEqual(first?.kind === 'image' && first.color, gamePlayerColor(1));
    assert.deepEqual(second?.kind === 'image' && second.color, gamePlayerColor(2, true));
    // Tableau (DrawGrid) avant tout le reste : 44 traits blancs, puis 8 traits du duel.
    const rects = scene.filter((p) => p.kind === 'rect');
    assert.equal(rects.length, 52);
    assert.ok(scene.slice(0, 52).every((p) => p.kind === 'rect'));
    assert.deepEqual(rects[0], {
      kind: 'rect',
      x: 140,
      y: 142.5,
      w: 50,
      h: 5,
      color: [1, 1, 1],
      alpha: 0.4,
    });
    const colored = rects.filter((p) => p.kind === 'rect' && p.alpha === 1);
    assert.equal(colored.length, 8);
    assert.deepEqual(colored[0], {
      kind: 'rect',
      x: 140,
      y: 142.5,
      w: 50,
      h: 5,
      color: gamePlayerColor(1),
      alpha: 1,
    });
  });

  it('Vainqueur : deux noms, 1 à 0, fonds aux couleurs des joueurs', async () => {
    const scene = buildTournamentWinScene(await createThemeContext());
    assert.deepEqual(texts(scene), ['1', '0', 'Joueur 1', 'Joueur 2']);
    const bg1 = imageOf(scene, 'PartyTournamentWinStaticBGPlayer1');
    const bg2 = imageOf(scene, 'PartyTournamentWinStaticBGPlayer2');
    assert.deepEqual(bg1?.kind === 'image' && bg1.color, gamePlayerColor(1));
    assert.deepEqual(bg2?.kind === 'image' && bg2.color, gamePlayerColor(4));
  });

  it('thème sans ces sections : écrans vides', () => {
    const context = {
      resolver: createSectionResolver(parseIni(''), null),
      colors: new Map(),
      translate: (/** @type {string} */ id) => id,
    };
    for (const build of [
      buildTournamentPlayerScene,
      buildTournamentOptionsScene,
      buildTournamentRoundsScene,
      buildTournamentWinScene,
    ]) {
      assert.deepEqual(build(context), []);
    }
  });
});
