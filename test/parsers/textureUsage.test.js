// @ts-check
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { parseIni } from '../../src/parsers/iniFile.js';
import { parseSkin } from '../../src/parsers/skinFile.js';
import {
  checkSkinImages,
  SCREEN_KEYS,
  screenOfSection,
  textureUses,
  verdictFor,
} from '../../src/parsers/textureUsage.js';

const THEME = `[DefaultFadeButton]
Tex = Button
FadeTex = ButtonFade
[MainButtonSolo]
Inherits = DefaultFadeButton
[MainButtonSoloText1]
Text = SING_SING
FadeText = 1
[SongMenuSelectSlide1]
TexSBG = Rectangle
[OptionsBackground]
Tex = OptionsBG
[OptionsStatic1]
Tex = optionsbg
`;
const BASE = `[OptionsBackground]
Tex = OldBG
[LoadingStatic1]
Tex = Leiste1
`;
const uses = textureUses(parseIni(THEME), parseIni(BASE));

describe('screenOfSection', () => {
  it('préfixe le plus long, casse ignorée', () => {
    assert.equal(screenOfSection('MainButton1'), 'main');
    assert.equal(screenOfSection('mainbackground'), 'main');
    assert.equal(screenOfSection('SongJumptoButtonSearchText'), 'popupSearch');
    assert.equal(screenOfSection('SongMenuButton1'), 'popupSongMenu');
    assert.equal(screenOfSection('SongRouletteCover'), 'songSelection');
    assert.equal(screenOfSection('ScoreDownloadPopupStatic1'), 'popupScoreDownload');
    assert.equal(screenOfSection('ScoreFourPPlayer1Static1'), 'score');
    assert.equal(screenOfSection('OptionsSubArea'), 'optionsSub');
    assert.equal(screenOfSection('OptionsButtonGame'), 'options');
    assert.equal(screenOfSection('PartyTournamentPlayerBackground'), 'partyTournament');
    assert.equal(screenOfSection('PausePopUpStatic'), 'popupPause');
    assert.equal(screenOfSection('SingLyricsDuetP1'), 'sing');
  });

  it('section Default… : aucun écran ; préfixe inconnu : « other »', () => {
    assert.equal(screenOfSection('DefaultFadeButton'), null);
    assert.equal(screenOfSection('Bidule'), 'other');
  });

  it('chaque écran renvoyé fait partie de SCREEN_KEYS', () => {
    for (const section of ['MainButton1', 'Bidule', 'SongRouletteCover', 'EditSub']) {
      assert.ok(SCREEN_KEYS.includes(/** @type {any} */ (screenOfSection(section))), section);
    }
  });
});

describe('textureUses', () => {
  it('clés Tex*, héritage, BaseTheme masqué, Text ignoré', () => {
    assert.deepEqual(uses.get('ButtonFade'), [{ screen: 'main', section: 'MainButtonSolo' }]);
    assert.deepEqual(uses.get('Button'), [{ screen: 'main', section: 'MainButtonSolo' }]);
    assert.deepEqual(uses.get('Rectangle'), [
      { screen: 'popupSongMenu', section: 'SongMenuSelectSlide1' },
    ]);
    assert.deepEqual(uses.get('OptionsBG'), [{ screen: 'options', section: 'OptionsBackground' }]);
    assert.deepEqual(uses.get('optionsbg'), [{ screen: 'options', section: 'OptionsStatic1' }]);
    assert.deepEqual(uses.get('Leiste1'), [{ screen: 'loading', section: 'LoadingStatic1' }]);
    assert.equal(uses.has('OldBG'), false);
    assert.equal(uses.has('SING_SING'), false);
    assert.equal(uses.has('1'), false);
  });

  it('texture remplacée par le code du jeu (fond de l’éditeur) : pas un usage', () => {
    const editor = textureUses(
      parseIni('[EditSubBackgroundImage]\nTex = prevbackground\n[EditSubStatic1]\nTex = Bar\n'),
      null,
    );
    assert.equal(editor.has('prevbackground'), false);
    assert.deepEqual(editor.get('Bar'), [{ screen: 'editor', section: 'EditSubStatic1' }]);
  });

  it('textures chargées par le code du jeu', () => {
    assert.deepEqual(uses.get('Rating_3'), [{ screen: 'score', section: null }]);
    assert.deepEqual(uses.get('SongCover'), [
      { screen: 'songSelection', section: null },
      { screen: 'jukebox', section: null },
    ]);
    assert.deepEqual(uses.get('NoAvatar_P6'), [
      { screen: 'name', section: null },
      { screen: 'score', section: null },
    ]);
    assert.deepEqual(uses.get('Cursor'), [{ screen: 'all', section: null }]);
    assert.deepEqual(uses.get('NoteBGRightRap'), [{ screen: 'sing', section: null }]);
  });
});

describe('verdictFor', () => {
  it('union des usages de plusieurs noms', () => {
    assert.deepEqual(verdictFor(['Inconnue'], uses), { verdict: 'harmless', uses: [] });
    assert.deepEqual(verdictFor(['Inconnue', 'Leiste1'], uses), {
      verdict: 'fix',
      uses: [{ screen: 'loading', section: 'LoadingStatic1' }],
    });
  });
});

describe('checkSkinImages', () => {
  const skin = parseSkin(
    parseIni('[Textures]\nOptionsBG = a.mov\nMissing = b.jpg\nMainBG = c.jpg\nEmpty =\n'),
  );
  const items = checkSkinImages(skin, uses, new Set(['a.mov', 'b.jpg']));
  /** @param {string} name */
  const byName = (name) => items.find((item) => item.texture === name);

  it('image manquante utilisée : À corriger ; inutilisée : Sans effet', () => {
    assert.deepEqual(byName('OptionsBG'), {
      texture: 'OptionsBG',
      file: 'a.mov',
      verdict: 'fix',
      uses: [{ screen: 'options', section: 'OptionsBackground' }],
    });
    assert.deepEqual(byName('Missing'), {
      texture: 'Missing',
      file: 'b.jpg',
      verdict: 'harmless',
      uses: [],
    });
  });

  it('texture demandée mais absente du skin (casse respectée) : À corriger, sans fichier', () => {
    assert.deepEqual(byName('optionsbg'), {
      texture: 'optionsbg',
      file: null,
      verdict: 'fix',
      uses: [{ screen: 'options', section: 'OptionsStatic1' }],
    });
    assert.equal(byName('ButtonFade')?.file, null);
  });

  it('images trouvées et textures vides inutilisées : absentes', () => {
    assert.equal(byName('MainBG'), undefined);
    assert.equal(byName('Empty'), undefined);
  });

  it('tri : À corriger (ordre alphabétique) puis Sans effet', () => {
    const verdicts = items.map((item) => item.verdict);
    assert.ok(verdicts.lastIndexOf('fix') < verdicts.indexOf('harmless'));
    const fixNames = items.filter((item) => item.verdict === 'fix').map((item) => item.texture);
    assert.deepEqual(
      fixNames,
      [...fixNames].sort((a, b) => a.localeCompare(b, 'en')),
    );
  });
});
