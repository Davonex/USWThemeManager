// @ts-check
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { parseIni, readString } from '../../src/parsers/iniFile.js';
import {
  applyEdits,
  isValidEdits,
  isValidSkinEdits,
  removeTextureFiles,
  retargetTextureFiles,
} from '../../src/parsers/themeEdits.js';

const BASE = parseIni(
  [
    '[Colors]',
    'White = 255 255 255',
    'Gold = 255 223 31',
    '[MainText1]',
    'Inherits = DefaultText',
    'X = 70',
    'Size = 54',
    'Color = White',
  ].join('\n'),
);

describe('applyEdits', () => {
  const theme = [
    '[Theme]',
    'Name = NouvelAn',
    '',
    '; Titre du menu',
    '[MainText2]',
    'X=70',
    'Size=30',
    '',
    '[Colors]',
    'NA_Principal = 212 175 55',
    '',
  ].join('\r\n');

  it('ne modifie que la ligne de la clé, en gardant sa mise en forme et les CRLF', () => {
    const result = applyEdits(theme, { MainText2: { Size: '36' } }, BASE);
    assert.equal(result, theme.replace('Size=30', 'Size=36'));
  });

  it('section en double : la modification compte', () => {
    // Modern déclare [HelpPopupSelectVolAudio] deux fois ; la première valeur est lue.
    const doubled = [
      '[HelpPopupSelectVolAudio]',
      'X = 140',
      '',
      '[HelpPopupSelectVolAudio]',
      'X = 140',
      '',
    ].join('\r\n');
    const result = applyEdits(doubled, { HelpPopupSelectVolAudio: { X: '200' } }, BASE);
    assert.equal(readString(parseIni(result), 'HelpPopupSelectVolAudio', 'X'), '200');
  });

  it('casse des sections et des clés ignorée', () => {
    const result = applyEdits(theme, { maintext2: { size: '36' } }, BASE);
    assert.match(result, /\r\nSize=36\r\n/);
  });

  it('clé absente : ajoutée à la fin de sa section, avec le même séparateur', () => {
    const result = applyEdits(theme, { MainText2: { Color: 'NA_Principal' } }, BASE);
    assert.match(result, /\r\nSize=30\r\nColor=NA_Principal\r\n\r\n\[Colors\]/);
  });

  it('section du BaseTheme : recopiée dans le thème avec la modification', () => {
    const result = applyEdits(theme, { MainText1: { Size: '60', Align: '1' } }, BASE);
    assert.ok(
      result.endsWith(
        [
          '',
          '[MainText1]',
          'Inherits = DefaultText',
          'X = 70',
          'Size = 60',
          'Color = White',
          'Align = 1',
          '',
        ].join('\r\n'),
      ),
    );
    assert.equal(readString(parseIni(result), 'MainText1', 'Inherits'), 'DefaultText');
  });

  it('couleur modifiée dans la section [Colors] du thème', () => {
    const result = applyEdits(theme, { Colors: { NA_Principal: '230 190 60' } }, BASE);
    assert.equal(readString(parseIni(result), 'Colors', 'NA_Principal'), '230 190 60');
  });

  it('thème sans [Colors] : celle du BaseTheme est recopiée entièrement', () => {
    const result = applyEdits('[Theme]\nName = X\n', { Colors: { Gold: '250 200 0' } }, BASE);
    const ini = parseIni(result);
    assert.equal(readString(ini, 'Colors', 'White'), '255 255 255');
    assert.equal(readString(ini, 'Colors', 'Gold'), '250 200 0');
  });

  it('sans modification : texte identique', () => {
    assert.equal(applyEdits(theme, {}, BASE), theme);
  });
});

describe('isValidEdits', () => {
  it('accepte les couleurs « R V B » et les propriétés de texte prévues', () => {
    assert.ok(isValidEdits({ Colors: { NA_Principal: '212 175 55' } }));
    assert.ok(isValidEdits({ MainText1: { Size: '60', Align: '2', Font: '1', Style: '3' } }));
    assert.ok(isValidEdits({ MainText1: { Color: 'NA_Clair' } }));
    assert.ok(isValidEdits({ MainButtonSoloText1: { X: '-2000', Y: '35' } }), 'position');
    assert.ok(isValidEdits({ StatMainButtonExitText1: { Text: '', Inherits: '' } }), 'masqué');
    assert.ok(isValidEdits({ StatMainButtonExitText1: { Inherits: 'StatMainButtonScoresText1' } }));
    assert.equal(
      isValidEdits({ StatMainButtonExitText1: { Inherits: 'a b' } }),
      false,
      'nom invalide',
    );
    assert.equal(isValidEdits({ MainText1: { Inherits: '' } }), false, 'pas un texte de bouton');
    assert.ok(isValidEdits({ MainStatic1: { Enabled: '0' }, MainButtonMulti: { Visible: '1' } }));
    assert.equal(isValidEdits({ MainStatic1: { Enabled: '2' } }), false, 'booléen 0 ou 1');
    assert.ok(
      isValidEdits({
        SongMenuSelectSlide3: {
          TexSBG: 'SongMenuSelectSlide3SBGImg',
          TypeSBG: 'Transparent',
          SBGColor: 'NA_Principal',
          SBGDColor: 'NA_Fonce',
          SBGW: '300',
          TextSize: '24',
          STColor: 'White',
        },
      }),
      'liste de choix',
    );
    assert.equal(isValidEdits({ SongMenuSelectSlide3: { TypeSBG: 'Other' } }), false);
    assert.equal(isValidEdits({ SongMenuSelectSlide3: { SBGW: '-1' } }), false);
    assert.equal(isValidEdits({ SongMenuSelectSlide3: { TextSize: '0' } }), false);
    assert.equal(isValidEdits({ MainText1: { X: '-2001' } }), false);
    assert.equal(isValidEdits({ MainText1: { Y: '1.5' } }), false);
  });

  it('groupe de boutons : Parent entier de 0 à 255 (octet dans le jeu)', () => {
    assert.ok(isValidEdits({ MainButtonStats: { Parent: '0' } }));
    assert.ok(isValidEdits({ MainButtonStats: { Parent: '1' } }));
    for (const value of ['-1', '256', '1.5', 'a', '']) {
      assert.equal(isValidEdits({ MainButtonStats: { Parent: value } }), false, value);
    }
  });

  it('accepte les réglages de bouton (image, affichage, couleurs, tailles, texte masqué)', () => {
    assert.ok(
      isValidEdits({
        OptionsButtonGame: {
          Tex: 'OptionsButtonGameImg',
          Type: 'Transparent',
          DColor: 'Gray',
          W: '150',
          SelectH: '165',
          Fade: '0',
        },
        OptionsButtonGameText1: { Text: '' },
        OptionsButtonSoundText1: { Text: 'SING_OPTIONS_SOUND' },
      }),
    );
    assert.equal(isValidEdits({ OptionsButtonGame: { Type: 'Video' } }), false);
    assert.equal(isValidEdits({ OptionsButtonGameText1: { Text: 'Jeu !' } }), false);
    assert.ok(isValidSkinEdits({ Textures: { OptionsButtonGameImg: '[options]jeu.png' } }));
    assert.equal(isValidSkinEdits({ Textures: { Button: '[options]jeu.png' } }), false);
  });

  it('accepte le reflet et l’opacité d’une image fixe', () => {
    assert.ok(
      isValidEdits({ MainStatic2: { Reflection: '1', ReflectionSpacing: '20', Alpha: '0.5' } }),
    );
    assert.ok(isValidEdits({ MainStatic2: { Alpha: '1' } }));
    assert.equal(isValidEdits({ MainStatic2: { Alpha: '1.5' } }), false, 'hors plage');
    assert.equal(isValidEdits({ MainStatic2: { Alpha: '0.123' } }), false, 'trois décimales');
    assert.equal(isValidEdits({ MainStatic2: { ReflectionSpacing: '2001' } }), false, 'hors plage');
    assert.equal(isValidEdits({ MainStatic2: { Reflection: '2' } }), false, 'pas un booléen');
  });

  it('accepte le reflet d’un bouton, écart non sélectionné compris', () => {
    assert.ok(
      isValidEdits({
        MainButtonOptions: {
          Reflection: '1',
          ReflectionSpacing: '15',
          DeSelectReflectionSpacing: '280',
        },
      }),
    );
    assert.equal(
      isValidEdits({ MainButtonOptions: { DeSelectReflectionSpacing: '-1' } }),
      false,
      'négatif',
    );
  });

  it('refuse le reste', () => {
    const invalid = [
      null,
      [],
      { Colors: { Gold: '300 0 0' } },
      { Colors: { Gold: '255,0,0' } },
      { MainText1: { Inherits: 'Button' } },
      { MainText1: { Size: '0' } },
      { MainText1: { Align: '3' } },
      { MainText1: { Color: 'Or pâle' } },
      { 'Main Text': { Size: '30' } },
      { MainText1: { Size: '30\n[Theme]' } },
      { MainText1: { Size: 30 } },
    ];
    for (const edits of invalid) assert.equal(isValidEdits(edits), false, JSON.stringify(edits));
  });
});

describe('isValidSkinEdits', () => {
  it('accepte les images des 8 notes de l’écran Score (Rating_0 à Rating_7)', () => {
    for (let index = 0; index < 8; index += 1) {
      assert.ok(isValidSkinEdits({ Textures: { [`Rating_${index}`]: '[score]rating.png' } }));
    }
    for (const key of ['Rating_8', 'Rating_10', 'Rating_', 'rating_1']) {
      assert.equal(isValidSkinEdits({ Textures: { [key]: '[score]rating.png' } }), false, key);
    }
  });

  it('accepte les icônes partagées (nom contenant « icon »)', () => {
    for (const key of ['PartyIcon', 'IconEdit', 'icon_song_video', 'MainIcon']) {
      assert.ok(isValidSkinEdits({ Textures: { [key]: '../Modern/[icon]party.png' } }), key);
    }
    for (const key of ['Button', 'Icon-Edit', `${'x'.repeat(61)}Icon`]) {
      assert.equal(isValidSkinEdits({ Textures: { [key]: '[icon]a.png' } }), false, key);
    }
  });

  it('accepte un fond du skin, d’un thème voisin ou de la racine', () => {
    assert.equal(isValidSkinEdits({}), true);
    for (const value of ['[bg-main]2026.jpg', '../Modern/[bg-main]blue.JPG', '../[bg-load]x.png']) {
      assert.equal(isValidSkinEdits({ Textures: { MainBG: value } }), true, value);
    }
    assert.equal(
      isValidSkinEdits({ Textures: { interface_dialog_background: '[popup]quitter.png' } }),
      true,
      'fond de la fenêtre Quitter',
    );
  });

  it('refuse autre chose qu’un fond ou un chemin dangereux', () => {
    for (const edits of [
      { Skin: { Theme: 'X' } },
      { Textures: { Button: 'a.png' } },
      { Textures: { MainBG: '../../etc/x.jpg' } },
      { Textures: { MainBG: '../a/../x.jpg' } },
      { Textures: { MainBG: 'C:/x.jpg' } },
      { Textures: { MainBG: '/x.jpg' } },
      { Textures: { MainBG: 'sub\\x.jpg' } },
      { Textures: { MainBG: 'video.mov' } },
      { Textures: { MainBG: '..jpg' } },
      { Textures: { MainBG: 3 } },
      [],
      null,
    ]) {
      assert.equal(isValidSkinEdits(edits), false, JSON.stringify(edits));
    }
  });
});

describe('isValidEdits — texte ajouté par le jeu', () => {
  it('accepte Texts et la couleur en composantes 0 à 1', () => {
    assert.ok(
      isValidEdits({
        SongJumptoButtonSearchText: { Texts: '1' },
        SongJumptoButtonSearchTextText1: { ColR: '1', ColG: '0.5', ColB: '0' },
      }),
    );
  });

  it('refuse une composante hors de 0 à 1, ou trop de textes', () => {
    assert.equal(isValidEdits({ A: { ColR: '2' } }), false);
    assert.equal(isValidEdits({ A: { Texts: '21' } }), false);
  });
});

describe('removeTextureFiles', () => {
  it('retire la ligne et garde le reste', () => {
    const text =
      '[Skin]\r\nName = S\r\n[Textures]\r\n; fonds\r\nMainBG = [bg-main]a.jpg\r\nOldBG = old.png\r\n';
    const result = removeTextureFiles(text, new Set(['old.png']));
    assert.equal(
      result.text,
      '[Skin]\r\nName = S\r\n[Textures]\r\n; fonds\r\nMainBG = [bg-main]a.jpg\r\n',
    );
    assert.deepEqual(result.removed, ['OldBG']);
  });

  it('casse et barres obliques', () => {
    const text = '[Textures]\nOld = .\\[BG-main]X.JPG\nKeep = b.png\n';
    const result = removeTextureFiles(text, new Set(['[bg-main]x.jpg']));
    assert.equal(result.text, '[Textures]\nKeep = b.png\n');
    assert.deepEqual(result.removed, ['Old']);
  });

  it('plusieurs lignes, plusieurs blocs [Textures]', () => {
    const text = '[Textures]\nA = x.png\n[Skin]\nName = S\n[textures]\nB=x.png\nC = y.png\n';
    const result = removeTextureFiles(text, new Set(['x.png']));
    assert.equal(result.text, '[Textures]\n[Skin]\nName = S\n[textures]\nC = y.png\n');
    assert.deepEqual(result.removed, ['A', 'B']);
  });

  it('rien à retirer : texte identique', () => {
    const text = '[Textures]\nA = x.png';
    const result = removeTextureFiles(text, new Set(['z.png']));
    assert.strictEqual(result.text, text);
    assert.deepEqual(result.removed, []);
  });

  it('ne touche pas aux autres sections', () => {
    const text = '[Skin]\nOld = old.png\n[Textures]\nOld = old.png\n';
    const result = removeTextureFiles(text, new Set(['old.png']));
    assert.equal(result.text, '[Skin]\nOld = old.png\n[Textures]\n');
  });
});

describe('retargetTextureFiles', () => {
  it('renomme le fichier et garde le reste du texte', () => {
    const text =
      '[Skin]\r\nOld = a.png\r\n[Textures]\r\n; fonds\r\nMainBG = [bg-main]a.jpg\r\nX=b.png\r\n';
    const result = retargetTextureFiles(text, new Map([['[bg-main]a.jpg', '[bg-main]b.jpg']]));
    assert.equal(
      result.text,
      '[Skin]\r\nOld = a.png\r\n[Textures]\r\n; fonds\r\nMainBG = [bg-main]b.jpg\r\nX=b.png\r\n',
    );
    assert.deepEqual(result.changed, ['MainBG']);
  });

  it('garde le dossier écrit dans la ligne, casse et barres obliques ignorées', () => {
    const text =
      '[Textures]\nA = ../NouvelAn/[MAIN]X.PNG\nB = ..\\NouvelAn\\[main]x.png\nC = .\\[main]x.png\n';
    const keys = ['[main]x.png', '../nouvelan/[main]x.png'];
    const result = retargetTextureFiles(text, new Map(keys.map((key) => [key, '[main]y.png'])));
    assert.equal(
      result.text,
      '[Textures]\nA = ../NouvelAn/[main]y.png\nB = ..\\NouvelAn\\[main]y.png\nC = .\\[main]y.png\n',
    );
    assert.deepEqual(result.changed, ['A', 'B', 'C']);
  });

  it('valeur entière remplacée (wholeValue) : dossier écrit dans la ligne abandonné', () => {
    const text = '[Textures]\r\nA = ../Deluxe/x.png\r\nB = ..\\Deluxe\\x.png\r\n';
    const result = retargetTextureFiles(text, new Map([['../deluxe/x.png', 'x.png']]), {
      wholeValue: true,
    });
    assert.equal(result.text, '[Textures]\r\nA = x.png\r\nB = x.png\r\n');
    assert.deepEqual(result.changed, ['A', 'B']);
  });

  it('plusieurs fichiers vers un seul (doublons)', () => {
    const text = '[Textures]\nA = a.png\nB = b.png\nC = c.png';
    const result = retargetTextureFiles(
      text,
      new Map([
        ['b.png', 'a.png'],
        ['c.png', 'a.png'],
      ]),
    );
    assert.equal(result.text, '[Textures]\nA = a.png\nB = a.png\nC = a.png');
    assert.deepEqual(result.changed, ['B', 'C']);
  });

  it('rien à changer : texte identique', () => {
    const text = '[Textures]\nA = x.png\n';
    const result = retargetTextureFiles(text, new Map([['z.png', 'y.png']]));
    assert.strictEqual(result.text, text);
    assert.deepEqual(result.changed, []);
  });
});
