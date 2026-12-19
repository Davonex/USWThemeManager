// @ts-check
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { parseIni } from '../../src/parsers/iniFile.js';
import { pinnedEdit } from '../../src/parsers/pinnedEdits.js';

const BASE = parseIni(`[OptionsButtonGame]
Tex = Button
W = 150
[OptionsButtonGraphics]
Inherits = OptionsButtonGame
X = 250
[OptionsButtonSound]
Inherits = OptionsButtonGame
Tex = Other
[OptionsButtonLyrics]
Inherits = OptionsButtonGraphics
`);

describe('pinnedEdit', () => {
  it('Visible : les boutons qui en héritaient restent visibles (valeur par défaut 1)', () => {
    assert.deepEqual(pinnedEdit(BASE, null, 'OptionsButtonGame', 'Visible', '0'), {
      OptionsButtonGame: { Visible: '0' },
      OptionsButtonGraphics: { Visible: '1' },
      OptionsButtonSound: { Visible: '1' },
    });
  });

  it('les sections qui héritaient de la clé gardent leur valeur (une fois par branche)', () => {
    assert.deepEqual(pinnedEdit(BASE, null, 'OptionsButtonGame', 'Tex', 'OptionsButtonGameImg'), {
      OptionsButtonGame: { Tex: 'OptionsButtonGameImg' },
      OptionsButtonGraphics: { Tex: 'Button' },
    });
  });

  it('thème dérivé : sections du BaseTheme comprises ; rien à épingler si la valeur ne change pas', () => {
    const theme = parseIni('[Theme]\nBaseTheme = Base\n');
    const edits = pinnedEdit(theme, BASE, 'OptionsButtonGraphics', 'Tex', 'Mine');
    assert.deepEqual(edits, {
      OptionsButtonGraphics: { Tex: 'Mine' },
      // Lyrics hérite de Graphics, qui tenait son image de Game : il garde « Button ».
      OptionsButtonLyrics: { Tex: 'Button' },
    });
    assert.deepEqual(pinnedEdit(BASE, null, 'OptionsButtonGame', 'Tex', 'Button'), {
      OptionsButtonGame: { Tex: 'Button' },
    });
  });
});

describe('pinnedEdit : clé absente de la chaîne', () => {
  it('DeSelectReflectionSpacing : par défaut, l’écart du reflet (ReflectionSpacing)', () => {
    const ini = parseIni(`[MainButtonStats]
Reflection = 0
[MainButtonOptions]
Inherits = MainButtonStats
ReflectionSpacing = 20
[MainButtonEditor]
Inherits = MainButtonOptions
[MainButtonAbout]
Inherits = MainButtonStats
`);
    assert.deepEqual(pinnedEdit(ini, null, 'MainButtonStats', 'DeSelectReflectionSpacing', '280'), {
      MainButtonStats: { DeSelectReflectionSpacing: '280' },
      MainButtonOptions: { DeSelectReflectionSpacing: '20' },
      MainButtonAbout: { DeSelectReflectionSpacing: '15' },
    });
  });

  it('épingle la valeur par défaut du jeu (SelectH = H, Type = Plain)', () => {
    const ini = parseIni(`[A]
H = 50
[B]
Inherits = A
H = 60
[C]
Inherits = B
`);
    assert.deepEqual(pinnedEdit(ini, null, 'A', 'SelectH', '165'), {
      A: { SelectH: '165' },
      B: { SelectH: '60' },
    });
    assert.deepEqual(pinnedEdit(ini, null, 'B', 'X', '40'), { B: { X: '40' }, C: { X: '0' } });
    assert.deepEqual(pinnedEdit(ini, null, 'B', 'Type', 'Transparent'), {
      B: { Type: 'Transparent' },
      C: { Type: 'Plain' },
    });
  });

  it('idem pour le reflet et l’opacité d’une image fixe (Reflection = 0, Alpha = 1)', () => {
    const ini = parseIni(`[A]
[B]
Inherits = A
`);
    assert.deepEqual(pinnedEdit(ini, null, 'A', 'Reflection', '1'), {
      A: { Reflection: '1' },
      B: { Reflection: '0' },
    });
    assert.deepEqual(pinnedEdit(ini, null, 'A', 'Alpha', '0.5'), {
      A: { Alpha: '0.5' },
      B: { Alpha: '1' },
    });
  });

  it('liste de choix : TypeSBG = Plain, SBGW = 400 ; SBGColor de la liste épinglé', () => {
    const ini = parseIni(`[Slide1]
SBGColor = ColorLight
[Slide2]
Inherits = Slide1
`);
    assert.deepEqual(pinnedEdit(ini, null, 'Slide1', 'SBGW', '300'), {
      Slide1: { SBGW: '300' },
      Slide2: { SBGW: '400' },
    });
    assert.deepEqual(pinnedEdit(ini, null, 'Slide1', 'TypeSBG', 'Transparent'), {
      Slide1: { TypeSBG: 'Transparent' },
      Slide2: { TypeSBG: 'Plain' },
    });
    assert.deepEqual(pinnedEdit(ini, null, 'Slide1', 'TextSize', '24'), {
      Slide1: { TextSize: '24' },
      Slide2: { TextSize: '30' },
    });
    assert.deepEqual(pinnedEdit(ini, null, 'Slide1', 'SBGColor', 'Gold'), {
      Slide1: { SBGColor: 'Gold' },
      Slide2: { SBGColor: 'ColorLight' },
    });
  });
});

describe('pinnedEdit : groupe de boutons (Parent)', () => {
  it('sortir Statistiques du groupe : Éditeur et Options (Inherits) y restent', () => {
    const ini = parseIni(`[MainButtonStats]
Parent = 1
[MainButtonEditor]
Inherits = MainButtonStats
[MainButtonOptions]
Inherits = MainButtonStats
`);
    assert.deepEqual(pinnedEdit(ini, null, 'MainButtonStats', 'Parent', '0'), {
      MainButtonStats: { Parent: '0' },
      MainButtonEditor: { Parent: '1' },
      MainButtonOptions: { Parent: '1' },
    });
  });

  it('rattacher un bouton à un groupe : ceux qui en héritent restent hors groupe (Parent = 0)', () => {
    const ini = parseIni(`[A]
[B]
Inherits = A
`);
    assert.deepEqual(pinnedEdit(ini, null, 'A', 'Parent', '1'), {
      A: { Parent: '1' },
      B: { Parent: '0' },
    });
  });
});
