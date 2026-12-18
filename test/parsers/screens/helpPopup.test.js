// @ts-check
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { describe, it } from 'node:test';
import { parseHelp } from '../../../src/parsers/helpFile.js';
import { parseIni } from '../../../src/parsers/iniFile.js';
import { buildHelpPopupScene } from '../../../src/parsers/screens/helpPopup.js';
import { createSectionResolver } from '../../../src/parsers/sectionResolver.js';
import { loadIniFixture } from '../../helpers/fixtures.js';
import { createThemeContext } from '../../helpers/themeContext.js';

const english = await readFile(
  new URL('../../fixtures/languages/English.ini', import.meta.url),
  'utf8',
);

/** @typedef {import('../../../src/parsers/drawList.js').Primitive} Primitive */

/** @param {Primitive[]} scene */
const editedSections = (scene) => [
  ...new Set(
    scene.flatMap((p) =>
      p.kind === 'image' && p.editable && !p.under ? [p.editable.section] : [],
    ),
  ),
];

describe('popup Aide', () => {
  it('menu principal dessous, aide, 4 barres de volume', async () => {
    const context = { ...(await createThemeContext()), help: parseHelp(english, 'ID_001') };
    const scene = buildHelpPopupScene(context);
    assert.ok(scene.some((p) => p.under));
    const help = scene.filter((p) => p.kind === 'help');
    assert.equal(help.length, 1);
    assert.equal(help[0].kind === 'help' && help[0].title, 'Aide: Main Menu');
    assert.deepEqual(editedSections(scene), [
      'HelpPopupSelectVolAudio',
      'HelpPopupSelectVolVocals',
      'HelpPopupSelectVolSfx',
      'HelpPopupSelectVolPreview',
    ]);
    // Barres modifiables à part : seules position et taille comptent (couleurs fixes du jeu).
    assert.ok(
      scene.every((p) => p.under || p.kind !== 'image' || p.editable?.kind === 'volumeBar'),
    );
    // Remplissage : 100, 100, 100 et 30 % de la largeur (260).
    const fills = scene.filter((p) => p.kind === 'rect' && p.alpha === 0.9 && p.h === 28);
    assert.deepEqual(
      fills.map((p) => p.kind === 'rect' && p.w),
      [260, 260, 260, 78],
    );
    // Libellés : Audio sélectionnée (TColor blanc), les autres en TDColor.
    const labels = scene.filter((p) => p.kind === 'text' && !p.under);
    assert.deepEqual(
      labels.map((p) => p.kind === 'text' && p.text),
      ['Audio Volume', 'Vocals Volume', 'SFX Volume', 'Preview Volume'],
    );
    assert.deepEqual(labels[0].kind === 'text' && labels[0].color, [1, 1, 1]);
    assert.notDeepEqual(labels[1].kind === 'text' && labels[1].color, [1, 1, 1]);
    assert.deepEqual(
      labels[0].kind === 'text' && [labels[0].x, labels[0].y, labels[0].align, labels[0].size],
      [140 + 130, 26 + (28 - 24) / 2, 1, 24],
    );
    // Rien de [HelpPopupBackground], HelpPopupStatic<n>, HelpPopupButton1 (jamais dessinés).
    assert.ok(!scene.some((p) => !p.under && p.kind === 'image' && p.texture === 'Rectangle'));
  });

  it('liste de largeur 0 et aide absente', async () => {
    const base = await createThemeContext();
    const scene = buildHelpPopupScene({ ...base, help: null });
    assert.ok(!scene.some((p) => p.kind === 'help'));
    // Barre Vocals de largeur 0 dans un thème dérivé : cachée, comme SyncVolumeSliders.
    const modern = await loadIniFixture('themes/Modern.ini');
    const derived = createSectionResolver(parseIni('[HelpPopupSelectVolVocals]\nW = 0\n'), modern);
    const sections = editedSections(
      buildHelpPopupScene({ ...base, resolver: derived, help: null }),
    );
    assert.ok(sections.includes('HelpPopupSelectVolAudio'));
    assert.ok(!sections.includes('HelpPopupSelectVolVocals'));
  });
});
