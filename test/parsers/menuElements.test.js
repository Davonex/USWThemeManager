// @ts-check
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  numberedSections,
  readButton,
  readStatic,
  readText,
} from '../../src/parsers/menuElements.js';
import { createThemeContext } from '../helpers/themeContext.js';

/** @param {number[]} values */
const rounded = (values) => values.map((value) => Math.round(value * 255));

describe('menuElements', () => {
  it('readStatic : position, type, couleur nommée, reflet', async () => {
    const element = readStatic(await createThemeContext(), 'LoadingStatic1');
    assert.equal(element.texture, 'Leiste1');
    assert.equal(element.type, 'colorized');
    assert.deepEqual([element.x, element.y, element.w, element.h], [0, 545, 250, 30]);
    assert.deepEqual(rounded(element.color), [255, 223, 31]);
    assert.equal(element.reflection, true);
    assert.equal(element.reflectionSpacing, 2);
  });

  it('readStatic : section absente = sans texture, noir', async () => {
    const element = readStatic(await createThemeContext(), 'Absente');
    assert.equal(element.texture, '');
    assert.deepEqual(element.color, [0, 0, 0]);
  });

  it('readText : texte traduit et couleur, ou texte imposé par le jeu', async () => {
    const context = await createThemeContext();
    const title = readText(context, 'MainText1');
    assert.equal(title.text, 'Menu principal');
    assert.equal(title.size, 54);
    assert.deepEqual(title.color, [1, 1, 1]);
    assert.equal(readText(context, 'MainText1', 'Autre').text, 'Autre');
  });

  it('readButton : héritage, tailles sélectionné / non sélectionné, textes', async () => {
    const button = readButton(await createThemeContext(), 'MainButtonMulti');
    assert.equal(button.visible, true);
    assert.deepEqual([button.x, button.y, button.w, button.h], [250, 270, 150, 50]);
    assert.deepEqual([button.selectW, button.selectH], [150, 150]);
    assert.equal(button.fade, true);
    assert.equal(button.fadeTexture, 'ButtonFade');
    assert.equal(button.deselectReflectionSpacing, 280);
    assert.deepEqual(
      button.texts.map((text) => text.text),
      ['SING_MULTI'],
    );
  });

  it('readButton : couleur personnelle du thème dérivé', async () => {
    const button = readButton(await createThemeContext({ derived: true }), 'MainButtonSolo');
    assert.deepEqual(rounded(button.color), [212, 175, 55]);
  });

  it('readButton : absent = invisible ; enfant d’un groupe = parent renseigné', async () => {
    const context = await createThemeContext();
    assert.equal(readButton(context, 'MainButtonAbsent').visible, false);
    assert.equal(readButton(context, 'MainButtonStats').parent, 1);
  });

  it('readButton : section désactivée (Enabled = 0) = hors de tout groupe, comme dans le jeu', async () => {
    const { parseIni } = await import('../../src/parsers/iniFile.js');
    const { createSectionResolver } = await import('../../src/parsers/sectionResolver.js');
    const context = {
      ...(await createThemeContext()),
      resolver: createSectionResolver(
        parseIni('[MainButtonStats]\nEnabled = 0\nParent = 1\n'),
        null,
      ),
    };
    assert.equal(readButton(context, 'MainButtonStats').parent, 0);
  });

  it('numberedSections : s’arrête au premier numéro absent, ignore Enabled = 0', async () => {
    const derived = await createThemeContext({ derived: true });
    assert.deepEqual(numberedSections(derived.resolver, 'MainText'), ['MainText1']);
    const modern = await createThemeContext();
    assert.deepEqual(numberedSections(modern.resolver, 'MainText'), ['MainText1', 'MainText2']);
  });
});
