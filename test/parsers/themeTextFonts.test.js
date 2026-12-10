// @ts-check
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { parseIni } from '../../src/parsers/iniFile.js';
import { listTextFonts, planFontChange } from '../../src/parsers/themeTextFonts.js';

const BASE = parseIni(`[Theme]
Name = Base
[Colors]
White = 255 255 255
[DefaultButtonText]
Font = 1
Size = 20
[ButtonAText1]
Inherits = DefaultButtonText
Text = A
[ButtonBText1]
Inherits = DefaultButtonText
Text = B
[ButtonCText1]
Inherits = DefaultButtonText
Font = 2
[Title]
Text = Titre
Size = 40
[ButtonA]
Tex = button
Size = 10
`);

describe('listTextFonts', () => {
  it('trouve les textes, leur police et la section qui la porte', () => {
    const texts = listTextFonts(BASE, null);
    const byName = Object.fromEntries(texts.map((text) => [text.section, text]));
    assert.deepEqual(Object.keys(byName).sort(), [
      'ButtonAText1',
      'ButtonBText1',
      'ButtonCText1',
      'DefaultButtonText',
      'Title',
    ]);
    assert.equal(byName.ButtonAText1.font, 1);
    assert.equal(byName.ButtonAText1.owner, 'DefaultButtonText');
    assert.equal(byName.ButtonCText1.owner, 'ButtonCText1');
    assert.equal(byName.Title.font, 0, 'sans clé Font : police 0');
    assert.equal(byName.Title.owner, 'Title');
  });

  it('signale les sections du BaseTheme', () => {
    const theme = parseIni('[Theme]\nName = T\nBaseTheme = Base\n[Title]\nText = X\n');
    const texts = listTextFonts(theme, BASE);
    const byName = Object.fromEntries(texts.map((text) => [text.section, text]));
    assert.equal(byName.Title.ownerInBase, false);
    assert.equal(byName.ButtonAText1.ownerInBase, true);
  });
});

describe('planFontChange', () => {
  const texts = listTextFonts(BASE, null);

  it('tous les textes : une modification par section qui porte la police', () => {
    const change = planFontChange(texts, 3, null);
    assert.deepEqual(change.edits, {
      DefaultButtonText: { Font: '3' },
      ButtonCText1: { Font: '3' },
      Title: { Font: '3' },
    });
    assert.equal(change.texts, 5);
    assert.equal(change.copied, 0);
  });

  it('seulement une police ; rien si la police est déjà la bonne', () => {
    assert.deepEqual(planFontChange(texts, 3, 0).edits, { Title: { Font: '3' } });
    assert.deepEqual(planFontChange(texts, 2, 2).edits, {});
    assert.equal(planFontChange(texts, 2, 2).texts, 0);
  });

  it('compte les sections à recopier depuis le BaseTheme', () => {
    const theme = parseIni('[Theme]\nName = T\nBaseTheme = Base\n');
    assert.equal(planFontChange(listTextFonts(theme, BASE), 3, null).copied, 3);
  });
});
