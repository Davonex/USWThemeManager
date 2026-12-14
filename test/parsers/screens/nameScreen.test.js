// @ts-check
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { gamePlayerColor } from '../../../src/parsers/colorTable.js';
import { parseIni } from '../../../src/parsers/iniFile.js';
import { buildNameScene } from '../../../src/parsers/screens/nameScreen.js';
import { createSectionResolver } from '../../../src/parsers/sectionResolver.js';
import { loadIniFixture } from '../../helpers/fixtures.js';
import { createThemeContext } from '../../helpers/themeContext.js';

/** @typedef {import('../../../src/parsers/drawList.js').Primitive} Primitive */

/** @param {unknown} [players] */
async function scene(players) {
  return buildNameScene({ ...(await createThemeContext()), players });
}

/** @param {Primitive[]} primitives */
const texts = (primitives) => primitives.flatMap((p) => (p.kind === 'text' ? [p.text] : []));

/**
 * Images d'une section (bouton, image fixe ou liste).
 * @param {Primitive[]} primitives
 * @param {string} section
 */
const imagesOf = (primitives, section) =>
  primitives.filter((p) => p.kind === 'image' && p.editable?.section === section);

describe('écran Noms des joueurs', () => {
  it('1 joueur : emplacement 1, nom Player1, liste du nombre sélectionnée', async () => {
    const primitives = await scene();
    const all = texts(primitives);
    assert.equal(all.filter((text) => text === 'Player1').length, 2, 'emplacement et bouton');
    assert.ok(!all.includes('Player2'));
    assert.ok(!all.some((text) => text.includes('|')), 'pas de curseur de saisie');
    assert.ok(all.includes('Nombre de joueurs'));
    // Choix affiché de la liste du nombre : « 1 ».
    assert.ok(all.includes('1'));
    const count = imagesOf(primitives, 'NameSelectPlayerCount');
    const color = imagesOf(primitives, 'NameSelectPlayerColor');
    assert.ok(count.length > 0 && color.length > 0);
  });

  it('listes : couleur et niveau du joueur 1', async () => {
    const all = texts(await scene());
    assert.ok(all.includes('Bleu'));
    assert.ok(all.includes('Moyen'));
  });

  it('Joueurs = 3 : trois emplacements, cadre courant sur le joueur 1', async () => {
    const primitives = await scene(3);
    const all = texts(primitives);
    for (const name of ['Player1', 'Player2', 'Player3']) assert.ok(all.includes(name), name);
    const [frame] = imagesOf(primitives, 'NamePlayerSelectCurrent');
    assert.equal(frame?.kind === 'image' && frame.x, 100 - 10);
    assert.equal(frame?.kind === 'image' && frame.y, 175);
  });

  it('Joueurs invalide (5) : 1 joueur', async () => {
    assert.ok(!texts(await scene(5)).includes('Player2'));
  });

  it('avatars : image « sans avatar » teintée, carrousel de Count places', async () => {
    const primitives = await scene();
    const slot = imagesOf(primitives, 'NamePlayerSelectStatic1Avatar');
    assert.equal(slot.length, 1);
    const [avatar] = slot;
    if (avatar.kind !== 'image') return;
    assert.equal(avatar.editable?.kind, 'avatar');
    assert.equal(avatar.texture, 'NoAvatar_P1');
    assert.deepEqual(avatar.color, [5 / 255, 153 / 255, 204 / 255]);
    // Carrousel : 5 places (Count), celle du centre en taille réelle (seule modifiable).
    const carousel = primitives.filter(
      (p) =>
        p.kind === 'image' &&
        p.texture === 'NoAvatar_P1' &&
        (!p.editable || p.editable.section === 'NamePlayerAvatar'),
    );
    assert.equal(carousel.length, 5);
    const widths = carousel.map((p) => (p.kind === 'image' ? p.w : 0));
    assert.equal(Math.max(...widths), 126);
    assert.equal(widths.filter((w) => w === 126).length, 1);
  });

  it('cadre du joueur courant : dessiné sur son emplacement, X du thème dans l’éditeur', async () => {
    const [frame] = imagesOf(await scene(), 'NamePlayerSelectCurrent');
    assert.equal(frame?.kind === 'image' && frame.x, 90);
    assert.equal(frame?.kind === 'image' && frame.editable?.x, -10);
  });

  it('carrousel : la place du centre modifiable (modèle NamePlayerAvatar)', async () => {
    const centre = imagesOf(await scene(), 'NamePlayerAvatar');
    assert.equal(centre.length, 1);
    assert.deepEqual(
      centre[0].kind === 'image' && [
        centre[0].x,
        centre[0].y,
        centre[0].w,
        centre[0].h,
        centre[0].editable?.kind,
      ],
      [340, 299, 126, 118, 'avatar'],
    );
  });

  it('cadres des emplacements : couleur du joueur imposée par le jeu', async () => {
    // Thème qui donne une autre couleur (blanc) : le jeu l'ignore (PlayerColorButton).
    const base = await createThemeContext();
    const modern = await loadIniFixture('themes/Modern.ini');
    const resolver = createSectionResolver(
      parseIni(
        '[NamePlayerSelectStatic2]\nInherits = NamePlayerSelectStatic1\nX = 206\nColor = White\n',
      ),
      modern,
    );
    const [second] = imagesOf(
      buildNameScene({ ...base, resolver, players: 3 }),
      'NamePlayerSelectStatic2',
    );
    assert.deepEqual(second?.kind === 'image' && second.color, gamePlayerColor(4));
  });
});
