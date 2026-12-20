// @ts-check
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { parseIni } from '../../../src/parsers/iniFile.js';
import { buildAboutScene } from '../../../src/parsers/screens/aboutScreen.js';
import { createSectionResolver } from '../../../src/parsers/sectionResolver.js';
import { createThemeContext } from '../../helpers/themeContext.js';

/** @typedef {import('../../../src/parsers/drawList.js').Primitive} Primitive */

/**
 * Couleur de l'image d'un bouton.
 * @param {Primitive[]} primitives
 * @param {string} section
 */
const colorOf = (primitives, section) => {
  const image = primitives.find((p) => p.kind === 'image' && p.editable?.section === section);
  return image?.kind === 'image' ? image.color : null;
};

describe('écran À propos', () => {
  it('présentation traduite avant les textes numérotés', async () => {
    const context = await createThemeContext();
    const texts = buildAboutScene(context).filter((p) => p.kind === 'text');
    assert.equal(texts[0]?.kind === 'text' && texts[0].section, 'AboutMainTextOverview');
    assert.equal(texts[0]?.kind === 'text' && texts[0].text, context.translate('ABOUT_OVERVIEW'));
    assert.equal(texts[1]?.kind === 'text' && texts[1].section, 'AboutMainText1');
  });

  it('Crédits sélectionné, Retour non', async () => {
    const context = await createThemeContext();
    const scene = buildAboutScene(context);
    const light = context.colors.get('ColorLight');
    const dark = context.colors.get('ColorDark');
    assert.deepEqual(colorOf(scene, 'AboutMainButtonCredits'), [light?.r, light?.g, light?.b]);
    assert.deepEqual(colorOf(scene, 'AboutMainButtonExit'), [dark?.r, dark?.g, dark?.b]);
  });

  it('thème sans ces sections : scène vide', () => {
    const context = {
      resolver: createSectionResolver(parseIni(''), null),
      colors: new Map(),
      translate: (/** @type {string} */ id) => id,
    };
    assert.deepEqual(buildAboutScene(context), []);
  });
});
