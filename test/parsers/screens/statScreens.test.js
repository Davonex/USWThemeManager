// @ts-check
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { parseIni } from '../../../src/parsers/iniFile.js';
import { readButton } from '../../../src/parsers/menuElements.js';
import {
  buildStatDetailScene,
  buildStatMainScene,
  statDetailWarnings,
  statType,
} from '../../../src/parsers/screens/statScreens.js';
import { createSectionResolver } from '../../../src/parsers/sectionResolver.js';
import { formatDelphi } from '../../../src/utils/delphiFormat.js';
import { loadIniFixture } from '../../helpers/fixtures.js';
import { createThemeContext } from '../../helpers/themeContext.js';

/** @typedef {import('../../../src/parsers/drawList.js').Primitive} Primitive */

/**
 * Texte dessiné pour une section.
 * @param {Primitive[]} primitives
 * @param {string} section
 */
const textOf = (primitives, section) => {
  const text = primitives.find((p) => p.kind === 'text' && p.section === section);
  return text?.kind === 'text' ? text.text : null;
};

/**
 * Couleur de l'image d'un bouton.
 * @param {Primitive[]} primitives
 * @param {string} section
 */
const colorOf = (primitives, section) => {
  const image = primitives.find((p) => p.kind === 'image' && p.editable?.section === section);
  return image?.kind === 'image' ? image.color : null;
};

/**
 * Contexte d'un thème dérivé de Modern (fixtures) avec ses propres sections.
 * @param {string} ini
 */
const derivedContext = async (ini) => {
  const base = await createThemeContext();
  return {
    ...base,
    resolver: createSectionResolver(parseIni(ini), await loadIniFixture('themes/Modern.ini')),
  };
};

describe('écrans Statistiques', () => {
  it('accueil : présentation en 3 morceaux séparés par \\n \\n', async () => {
    const context = await createThemeContext();
    const t = context.translate;
    const expected = [
      formatDelphi(t('STAT_OVERVIEW_INTRO'), [t('US_VERSION'), 1, 1, 2026]),
      formatDelphi(t('STAT_OVERVIEW_SONG'), [1250, 412, 838, 300, 'Queen', 'Bohemian Rhapsody']),
      formatDelphi(t('STAT_OVERVIEW_PLAYER'), [6, 'Anna', 7420, 'Marc', 9870]),
    ].join('\\n \\n');
    assert.equal(textOf(buildStatMainScene(context), 'StatMainTextOverview'), expected);
  });

  it('accueil : Scores sélectionné', async () => {
    const context = await createThemeContext();
    const scene = buildStatMainScene(context);
    assert.deepEqual(
      colorOf(scene, 'StatMainButtonScores'),
      readButton(context, 'StatMainButtonScores').color,
    );
    assert.deepEqual(
      colorOf(scene, 'StatMainButtonSingers'),
      readButton(context, 'StatMainButtonSingers').dColor,
    );
  });

  it('bouton sans texte : description du jeu', async () => {
    const context = await derivedContext(
      '[StatMainButtonScores]\nTexts = 0\n[StatMainButtonExit]\nTexts = 0\n',
    );
    const scene = buildStatMainScene(context);
    assert.equal(textOf(scene, 'StatMainButtonScoresText1'), context.translate('STAT_DESC_SCORES'));
    assert.equal(textOf(scene, 'StatMainButtonExitText1'), context.translate('SING_OPTIONS_EXIT'));
  });

  it('bouton sans texte : sa création écrit aussi Text (clé de langue)', async () => {
    const context = await derivedContext('[StatMainButtonScores]\nTexts = 0\n');
    const text = buildStatMainScene(context).find(
      (p) => p.kind === 'text' && p.section === 'StatMainButtonScoresText1',
    );
    assert.ok(text?.kind === 'text');
    assert.equal(text.create?.StatMainButtonScoresText1?.Text, 'STAT_DESC_SCORES');
    assert.equal(text.create?.StatMainButtonScores?.Texts, '1');
  });

  it('détail : 10 lignes de meilleurs scores, page 1 sur 3', async () => {
    const context = await createThemeContext();
    const t = context.translate;
    const scene = buildStatDetailScene(context);
    assert.equal(textOf(scene, 'StatDetailTextDescription'), t('STAT_DESC_SCORES'));
    const date = formatDelphi(t('STAT_FORMAT_DATE'), [14, 3, 2026]);
    assert.equal(
      textOf(scene, 'StatDetailTextList1'),
      formatDelphi(t('STAT_FORMAT_SCORES'), [
        'Marc',
        9870,
        t('SING_MEDIUM'),
        'Queen',
        'Bohemian Rhapsody',
        date,
      ]),
    );
    for (let row = 1; row <= 10; row += 1) {
      assert.ok(textOf(scene, `StatDetailTextList${row}`), `ligne ${row}`);
    }
    assert.equal(textOf(scene, 'StatDetailTextPage'), formatDelphi(t('STAT_PAGE'), [1, 3, 10, 27]));
    assert.deepEqual(
      colorOf(scene, 'StatDetailButtonNext'),
      readButton(context, 'StatDetailButtonNext').color,
    );
    assert.deepEqual(
      colorOf(scene, 'StatDetailButtonPrev'),
      readButton(context, 'StatDetailButtonPrev').dColor,
    );
  });

  it('détail : type 2 = chansons favorites', async () => {
    const context = { ...(await createThemeContext()), stat: '2' };
    const t = context.translate;
    const scene = buildStatDetailScene(context);
    assert.equal(textOf(scene, 'StatDetailTextDescription'), t('STAT_DESC_SONGS'));
    assert.equal(
      textOf(scene, 'StatDetailTextList1'),
      formatDelphi(t('STAT_FORMAT_SONGS'), ['Queen', 'Bohemian Rhapsody', 42]),
    );
  });

  it('statType : invalide → 0', () => {
    assert.equal(statType('9'), 0);
    assert.equal(statType('abc'), 0);
    assert.equal(statType(undefined), 0);
    assert.equal(statType('3'), 3);
    assert.equal(statType(1), 1);
  });

  it("détail sans lignes : avertissement, pas d'exception", async () => {
    // Thème qui renomme la première ligne : plus aucune StatDetailTextList<n> numérotée à
    // partir de 1 (le jeu divise alors par zéro).
    const modern = await loadIniFixture('themes/Modern.ini');
    const base = await createThemeContext();
    const kept = new Map([...modern.sections].filter(([name]) => name !== 'statdetailtextlist1'));
    const context = {
      ...base,
      resolver: createSectionResolver({ ...modern, sections: kept }, null),
    };
    const scene = buildStatDetailScene(context);
    assert.equal(textOf(scene, 'StatDetailTextList2'), null);
    assert.deepEqual(
      statDetailWarnings(context).map((w) => w.code),
      ['EMPTY_STAT_LIST'],
    );
    assert.deepEqual(statDetailWarnings(base), []);
  });

  it('Retour du détail sans texte : description Réseau', async () => {
    const context = await derivedContext('[StatDetailButtonExit]\nTexts = 0\n');
    assert.equal(
      textOf(buildStatDetailScene(context), 'StatDetailButtonExitText1'),
      context.translate('SING_OPTIONS_NETWORK_DESC'),
    );
  });
});
