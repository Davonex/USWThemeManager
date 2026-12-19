// @ts-check
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { buildLoadingScene } from '../../../src/parsers/screens/loadingScreen.js';
import { buildMainScene } from '../../../src/parsers/screens/mainScreen.js';
import { buildOptionsScene } from '../../../src/parsers/screens/optionsScreen.js';
import { buildQuitPopupScene } from '../../../src/parsers/screens/quitPopup.js';
import { createThemeContext } from '../../helpers/themeContext.js';

/** @param {import('../../../src/parsers/drawList.js').Primitive[]} primitives */
const summary = (primitives) =>
  primitives.map((p) => (p.kind === 'text' ? `T:${p.text}` : `I:${p.texture}`));

describe('écran de chargement', () => {
  it('barre à moitié transparente, puis sa copie remplie à 50 %, puis les textes', async () => {
    const scene = buildLoadingScene(await createThemeContext());
    assert.deepEqual(summary(scene), ['I:Leiste1', 'I:Leiste1', 'T:Loading...']);
    const [base, fill] = scene;
    if (base.kind !== 'image' || fill.kind !== 'image') return;
    assert.deepEqual([base.w, base.alpha], [250, 0.5]);
    assert.deepEqual([fill.w, fill.alpha], [125, 1]);
  });
});

describe('menu principal', () => {
  // MainText2 n'a pas de taille (Size) dans l'exemple : invisible, comme dans le jeu.
  it('ordre du jeu : groupes, statiques, textes, boutons ; Chanter sélectionné', async () => {
    const scene = buildMainScene(await createThemeContext());
    assert.deepEqual(summary(scene), [
      'I:Button',
      'T:Tools',
      'I:MainIcon',
      'T:Compete in solos',
      'T:Menu principal',
      'I:Button',
      'I:ButtonFade',
      'T:Chanter',
      'I:Button',
      'T:SING_MULTI',
    ]);
  });

  it('le groupe « Outils » reste non sélectionné, ses enfants sont cachés', async () => {
    const scene = buildMainScene(await createThemeContext());
    const [collection] = scene;
    if (collection.kind !== 'image') return;
    assert.deepEqual([collection.x, collection.y, collection.h], [560, 270, 50]);
    assert.equal(
      scene.some((p) => p.kind === 'image' && p.y === 310),
      false,
    );
  });

  /**
   * Contexte NouvelAn-like : `override` par-dessus le Modern d'exemple (thème de base).
   * @param {string} override
   */
  async function overridden(override) {
    const { parseIni } = await import('../../../src/parsers/iniFile.js');
    const { createSectionResolver } = await import('../../../src/parsers/sectionResolver.js');
    const { loadIniFixture } = await import('../../helpers/fixtures.js');
    return {
      ...(await createThemeContext()),
      resolver: createSectionResolver(
        parseIni(override),
        await loadIniFixture('themes/Modern.ini'),
      ),
    };
  }

  it('groupe « Outils » ouvert : groupe et premier enfant sélectionnés, sa description', async () => {
    const scene = buildMainScene(await createThemeContext(), 1);
    assert.deepEqual(summary(scene), [
      'I:Button',
      'I:ButtonFade',
      'T:Tools',
      'I:MainIcon',
      'T:SING_STATS_DESC',
      'T:Menu principal',
      'I:Button',
      'T:Chanter',
      'I:Button',
      'T:SING_MULTI',
      'I:Button',
    ]);
    const stats = scene.at(-1);
    assert.ok(stats?.kind === 'image' && stats.y === 310);
    // Le bouton dessiné garde son vrai groupe (réglage « Groupe » du panneau).
    assert.equal(stats.editable?.parent, 1);
  });

  it('groupe ouvert : FirstChild choisit le bouton sélectionné', async () => {
    const context = await overridden(
      '[MainButtonCollection1]\nInherits = MainButtonSolo\nX = 560\nFirstChild = 5\n' +
        '[MainButtonEditor]\nX = 565\nY = 345\nW = 140\nH = 30\nTex = Button\nParent = 1\n',
    );
    const scene = buildMainScene(context, 1);
    assert.ok(scene.some((p) => p.kind === 'text' && p.text === 'SING_EDITOR_DESC'));
  });

  it('groupe sans bouton ou numéro inconnu : rien d’ouvert (aperçu d’ouverture)', async () => {
    const context = await overridden(
      '[MainButtonStats]\nInherits = DefaultFadeButton\nParent = 0\n',
    );
    assert.deepEqual(summary(buildMainScene(context, 1)), summary(buildMainScene(context)));
    const modern = await createThemeContext();
    assert.deepEqual(summary(buildMainScene(modern, 7)), summary(buildMainScene(modern)));
  });

  it('bouton sélectionné : sa description ; un bouton d’un groupe ouvre ce groupe', async () => {
    const context = await createThemeContext();
    const multi = buildMainScene(context, 0, '1');
    assert.ok(multi.some((p) => p.kind === 'text' && p.text === 'SING_MULTI_DESC'));
    assert.equal(
      multi.some((p) => p.kind === 'image' && p.y === 310),
      false,
      'Outils reste fermé',
    );
    // Statistiques (rang 3) est dans « Outils » : le groupe s'ouvre, Statistiques sélectionné.
    assert.deepEqual(summary(buildMainScene(context, 0, 3)), summary(buildMainScene(context, 1)));
    // Prioritaire sur le groupe ouvert ; valeur invalide : comme sans choix.
    assert.deepEqual(summary(buildMainScene(context, 1, 0)), summary(buildMainScene(context)));
    assert.deepEqual(summary(buildMainScene(context, 0, 'x')), summary(buildMainScene(context)));
  });

  it('texte de bouton désactivé (Enabled = 0) : non dessiné, transmis à l’éditeur', async () => {
    const context = await overridden(
      '[MainButtonMultiText1]\nInherits = MainButtonSoloText1\nText = SING_MULTI\nEnabled = 0\n',
    );
    const scene = buildMainScene(context);
    assert.equal(
      scene.some((p) => p.kind === 'text' && p.text === 'SING_MULTI'),
      false,
    );
    const multi = scene.find(
      (p) => p.kind === 'image' && p.editable?.section === 'MainButtonMulti',
    );
    assert.ok(multi?.kind === 'image');
    assert.deepEqual(multi.editable?.texts, [
      { section: 'MainButtonMultiText1', textId: '', enabled: false },
    ]);
  });

  it('mainButtons : les 8 boutons, libellé traduit, groupe, sélectionnable', async () => {
    const { mainButtons, selectedButton } = await import(
      '../../../src/parsers/screens/mainScreen.js'
    );
    const context = await overridden(
      '[MainButtonJukebox]\nInherits = MainButtonSolo\nVisible = 0\n',
    );
    const buttons = mainButtons(context);
    assert.equal(buttons.length, 8);
    assert.deepEqual(buttons[0], {
      index: 0,
      section: 'MainButtonSolo',
      label: 'Chanter',
      parent: 0,
      selectable: true,
    });
    assert.equal(buttons[2].selectable, false, 'Jukebox caché (Visible = 0)');
    assert.equal(buttons[3].parent, 1);
    assert.equal(buttons[3].selectable, true, 'dans un groupe qui existe');
    assert.equal(selectedButton(2, buttons), null);
    assert.equal(selectedButton('3', buttons), 3);
    assert.equal(selectedButton(8, buttons), null);
  });

  it('mainGroups : groupes du thème, libellé traduit, boutons rattachés, masqué', async () => {
    const { mainGroups } = await import('../../../src/parsers/screens/mainScreen.js');
    assert.deepEqual(mainGroups(await createThemeContext()), [
      {
        index: 1,
        section: 'MainButtonCollection1',
        label: 'Tools',
        hasButtons: true,
        hidden: false,
      },
    ]);
    const hidden = await overridden(
      '[MainButtonCollection1]\nInherits = MainButtonSolo\nX = -1000\n' +
        '[MainButtonStats]\nX = 560\nParent = 0\n',
    );
    assert.deepEqual(
      mainGroups(hidden).map(({ hasButtons, hidden: isHidden }) => [hasButtons, isHidden]),
      [[false, true]],
    );
  });

  it('openGroup : numéro d’un groupe qui a des boutons, sinon 0', async () => {
    const { mainGroups, openGroup } = await import('../../../src/parsers/screens/mainScreen.js');
    const groups = mainGroups(await createThemeContext());
    assert.equal(openGroup('1', groups), 1);
    assert.equal(openGroup(1, groups), 1);
    for (const value of ['2', '0', 'abc', '', undefined, ['1'], '1.5']) {
      assert.equal(openGroup(value, groups), 0, String(value));
    }
    assert.equal(openGroup('1', [{ ...groups[0], hasButtons: false }]), 0);
  });

  it('buttonGroupWarnings : groupe visible sans bouton, Parent sans groupe', async () => {
    const { buttonGroupWarnings } = await import('../../../src/parsers/screens/mainScreen.js');
    assert.deepEqual(buttonGroupWarnings(await createThemeContext()), []);
    const empty = await overridden('[MainButtonStats]\nX = 560\nParent = 0\n');
    assert.deepEqual(
      buttonGroupWarnings(empty).map(({ code, params }) => [code, params]),
      [['EMPTY_BUTTON_GROUP', { section: 'MainButtonCollection1', label: 'Tools' }]],
    );
    // Groupe vide mais masqué (hors de l'écran) : voulu, pas d'avertissement.
    const hidden = await overridden(
      '[MainButtonCollection1]\nInherits = MainButtonSolo\nX = -1000\n' +
        '[MainButtonStats]\nX = 560\nParent = 0\n',
    );
    assert.deepEqual(buttonGroupWarnings(hidden), []);
    const unknown = await overridden('[MainButtonStats]\nX = 560\nParent = 3\n');
    assert.deepEqual(
      buttonGroupWarnings(unknown).map(({ code, params }) => [code, params]),
      [
        ['EMPTY_BUTTON_GROUP', { section: 'MainButtonCollection1', label: 'Tools' }],
        ['UNKNOWN_BUTTON_GROUP', { section: 'MainButtonStats', parent: 3 }],
      ],
    );
  });
});

describe('grille des options', () => {
  it('description du bouton Jeu, titres, puis boutons ; Jeu sélectionné', async () => {
    const scene = buildOptionsScene(await createThemeContext());
    assert.deepEqual(summary(scene), [
      'T:Options générales du jeu',
      'T:SING_OPTIONS',
      'I:Button',
      'I:ButtonFade',
      'T:Options générales du jeu',
      'I:Button',
      'T:Retour',
    ]);
  });

  it('bouton sans texte dans le thème : le jeu ajoute sa description (14 / 20, taille 30)', async () => {
    const scene = buildOptionsScene(await createThemeContext());
    const added = scene.findLast((p) => p.kind === 'text' && p.text === 'Options générales du jeu');
    assert.ok(added && added.kind === 'text');
    // FadeText = 1 (hérité de DefaultFadeButton) : le texte descend avec le bouton (100 - 50)
    assert.deepEqual([added.x, added.y, added.size, added.align], [95 + 14, 165 + 20 + 50, 30, 0]);
  });
});

describe('popup « Quitter le jeu ? »', () => {
  it('par-dessus le menu principal : voile, message, Oui / Non imposés par le jeu', async () => {
    const context = await createThemeContext();
    const main = buildMainScene(context);
    const scene = buildQuitPopupScene(context);
    const popup = scene.slice(main.length);
    assert.deepEqual(
      popup.map((p) => (p.kind === 'text' ? `T:${p.text}` : `${p.kind}`)),
      ['rect', 'image', 'T:Quitter le jeu ?', 'image', 'T:Oui', 'image', 'T:Non'],
    );
    const [veil, window] = popup;
    assert.ok(window.kind === 'image' && window.texture === 'interface_dialog_background');
    assert.ok(veil.kind === 'rect');
    assert.deepEqual([veil.color, veil.alpha, veil.w, veil.h], [[0, 0, 0], 0.4, 800, 600]);
    // Menu dessous : marqué « under », textes non modifiables depuis cet écran.
    const under = scene.slice(0, main.length);
    assert.ok(under.every((p) => p.under === true));
    assert.ok(under.every((p) => p.kind !== 'text' || p.section === null));
    assert.ok(popup.every((p) => !p.under));
  });

  it('« Non » est sélectionné ; bouton sans texte : texte ajouté par le jeu (14 / 20)', async () => {
    const context = await createThemeContext();
    const popup = buildQuitPopupScene(context).slice(buildMainScene(context).length);
    const [, , , yes, , no, noText] = popup;
    assert.ok(yes.kind === 'image' && no.kind === 'image' && noText.kind === 'text');
    const light = /** @type {any} */ (context.colors.get('ColorLight'));
    assert.deepEqual(no.color, [light.r, light.g, light.b]);
    assert.deepEqual([noText.x, noText.y, noText.size], [415 + 14, 310 + 20, 30]);
  });
});

describe('choix des chansons (Roulette)', () => {
  it('5 pochettes de gauche à droite, celle du milieu sélectionnée et plus grande', async () => {
    const { buildSongScene } = await import('../../../src/parsers/screens/songScreen.js');
    const scene = buildSongScene(await createThemeContext());
    const covers = scene.filter((p) => p.kind === 'image' && p.texture === 'SongCover');
    assert.equal(covers.length, 5);
    const xs = covers.map((p) => (p.kind === 'image' ? p.x : 0));
    assert.deepEqual(
      [...xs].sort((a, b) => a - b),
      xs,
      'dessinées de gauche à droite',
    );
    const [, , middle, right] = covers;
    assert.ok(middle.kind === 'image' && right.kind === 'image');
    assert.ok(middle.w > right.w);
    assert.deepEqual(middle.color, [1, 1, 1], 'sélectionnée : pleine intensité');
    assert.deepEqual(right.color, [0.5, 0.5, 0.5], 'autres : 50 %');
  });
});

describe('écran de chant', () => {
  it('paroles (chanté / à chanter / ligne suivante), notes teintées, score sur 5 chiffres', async () => {
    const { buildSingScene } = await import('../../../src/parsers/screens/singScreen.js');
    const scene = buildSingScene(await createThemeContext());
    const lyrics = scene.filter((p) => p.kind === 'lyric');
    assert.equal(lyrics.length, 2);
    assert.ok(lyrics[0].kind === 'lyric' && lyrics[0].parts.length === 2);
    const notes = scene.filter((p) => p.kind === 'image' && p.texture.startsWith('NotePlain'));
    assert.equal(notes.length, 7 * 3, 'gauche, milieu, droite pour chaque note');
    assert.ok(notes.every((p) => p.kind === 'image' && p.type === 'colorized'));
  });
});

describe('écran de score', () => {
  it('note obtenue selon le total (paliers du jeu)', async () => {
    const { ratingFor } = await import('../../../src/parsers/screens/scoreScreen.js');
    assert.deepEqual(ratingFor(0), { index: 0, text: 'SING_SCORE_TONE_DEAF' });
    assert.deepEqual(ratingFor(8460), { index: 5, text: 'SING_SCORE_LEAD_SINGER' });
    assert.deepEqual(ratingFor(10000), { index: 7, text: 'SING_SCORE_ULTRASTAR' });
  });

  /** Contexte avec la zone de l'image de la note (absente de la fixture Modern). */
  async function ratingContext() {
    const { parseIni } = await import('../../../src/parsers/iniFile.js');
    const { createSectionResolver } = await import('../../../src/parsers/sectionResolver.js');
    const ini = parseIni('[ScoreStaticRatingPicture1]\nX = 100\nY = 200\nW = 120\nH = 120\n');
    return { ...(await createThemeContext()), resolver: createSectionResolver(ini, null) };
  }

  it('un score d’exemple par note, dans les paliers du jeu', async () => {
    const { ratingFor, sampleScores } = await import('../../../src/parsers/screens/scoreScreen.js');
    for (let rating = 0; rating < 8; rating += 1) {
      const { notes, line, golden } = sampleScores(rating);
      assert.equal(ratingFor(notes + line + golden).index, rating, `note ${rating}`);
    }
    assert.deepEqual(sampleScores(5), { notes: 6230, line: 1580, golden: 650 });
  });

  it('note demandée : entier de 0 à 7, sinon 5', async () => {
    const { ratingIndex } = await import('../../../src/parsers/screens/scoreScreen.js');
    assert.deepEqual([0, 7, '3'].map(ratingIndex), [0, 7, 3]);
    assert.deepEqual(
      [undefined, 'abc', -1, 8, 2.5, null, '', ' 2'].map(ratingIndex),
      [5, 5, 5, 5, 5, 5, 5, 5],
    );
  });

  it('image et texte de la note choisie ; image sélectionnable (type rating)', async () => {
    const { buildScoreScene } = await import('../../../src/parsers/screens/scoreScreen.js');
    const scene = buildScoreScene({ ...(await ratingContext()), rating: 2 });
    const picture = scene.find((p) => p.kind === 'image' && p.texture === 'Rating_2');
    assert.ok(picture?.kind === 'image');
    assert.deepEqual(
      [picture.editable?.kind, picture.editable?.section, picture.editable?.texture],
      ['rating', 'ScoreStaticRatingPicture1', 'Rating_2'],
    );
    assert.ok(!scene.some((p) => p.kind === 'image' && p.texture === 'Rating_5'));
  });

  it('image de la note : valeurs du thème modifiables, carré de côté W centré dessiné', async () => {
    const { buildScoreScene } = await import('../../../src/parsers/screens/scoreScreen.js');
    const { parseIni } = await import('../../../src/parsers/iniFile.js');
    const { createSectionResolver } = await import('../../../src/parsers/sectionResolver.js');
    const ini = parseIni('[ScoreStaticRatingPicture1]\nX = 100\nY = 200\nW = 120\nH = 80\n');
    const context = { ...(await createThemeContext()), resolver: createSectionResolver(ini, null) };
    const picture = buildScoreScene(context).find((p) => p.kind === 'image' && p.editable);
    assert.ok(picture?.kind === 'image' && picture.editable);
    const { x, y, w, h } = picture.editable;
    assert.deepEqual([x, y, w, h], [100, 200, 120, 80], 'clés du thème');
    // USDX : centre (X + W/2, Y + H/2) = (160, 240), côté W = 120.
    assert.deepEqual([picture.x, picture.y, picture.w, picture.h], [100, 180, 120, 120]);
  });

  it('avatar du joueur : sélectionnable (type avatar), dessiné à sa taille W × H', async () => {
    const { buildScoreScene } = await import('../../../src/parsers/screens/scoreScreen.js');
    const { parseIni } = await import('../../../src/parsers/iniFile.js');
    const { createSectionResolver } = await import('../../../src/parsers/sectionResolver.js');
    const ini = parseIni('[ScorePlayer1Avatar]\nX = 40\nY = 90\nW = 100\nH = 80\nAlpha = 0.5\n');
    const context = { ...(await createThemeContext()), resolver: createSectionResolver(ini, null) };
    const avatar = buildScoreScene(context).find(
      (p) => p.kind === 'image' && p.texture === 'NoAvatar_P1',
    );
    assert.ok(avatar?.kind === 'image' && avatar.editable);
    assert.equal(avatar.editable.kind, 'avatar');
    assert.equal(avatar.editable.section, 'ScorePlayer1Avatar');
    const { x, y, w, h, alpha } = avatar.editable;
    assert.deepEqual([x, y, w, h, alpha], [40, 90, 100, 80, 0.5]);
    assert.deepEqual([avatar.x, avatar.y, avatar.w, avatar.h], [40, 90, 100, 80]);
  });

  it('sans note demandée : note 5 (aperçu inchangé)', async () => {
    const { buildScoreScene } = await import('../../../src/parsers/screens/scoreScreen.js');
    const scene = buildScoreScene(await ratingContext());
    assert.ok(scene.some((p) => p.kind === 'image' && p.texture === 'Rating_5'));
  });

  /** @param {string} iniText */
  async function contextWith(iniText) {
    const { parseIni } = await import('../../../src/parsers/iniFile.js');
    const { createSectionResolver } = await import('../../../src/parsers/sectionResolver.js');
    return {
      ...(await createThemeContext()),
      resolver: createSectionResolver(parseIni(iniText), null),
    };
  }
  /** @param {string} name */
  const box = (name) => `[${name}]\nX = 10\nY = 20\nW = 60\nH = 60\n`;
  /** @param {import('../../../src/parsers/drawList.js').Primitive[]} scene */
  const ratingPictures = (scene) =>
    scene.flatMap((p) =>
      p.kind === 'image' && p.editable?.kind === 'rating' ? [[p.editable.section, p.texture]] : [],
    );

  it('nombre de joueurs demandé : 1, 2, 3, 4 ou 6, sinon 1', async () => {
    const { playerCount } = await import('../../../src/parsers/screens/scoreScreen.js');
    assert.deepEqual([1, 2, 3, 4, 6, '4'].map(playerCount), [1, 2, 3, 4, 6, 4]);
    assert.deepEqual(
      [5, 0, 7, 'abc', '', undefined, null, 2.5, '12', [2]].map(playerCount),
      [1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
    );
  });

  it('dispositions du jeu : préfixe et numéros des sections', async () => {
    const { scoreLayout } = await import('../../../src/parsers/screens/scoreScreen.js');
    assert.deepEqual(scoreLayout(1), { prefix: '', places: [1] });
    assert.deepEqual(scoreLayout(2), { prefix: '', places: [2, 3] });
    assert.deepEqual(scoreLayout(3), { prefix: '', places: [4, 5, 6] });
    assert.deepEqual(scoreLayout(4), { prefix: 'FourP', places: [1, 2, 3, 4] });
    assert.deepEqual(scoreLayout(6), { prefix: 'SixP', places: [1, 2, 3, 4, 5, 6] });
  });

  it('une note par joueur : la note choisie, puis une de moins (après 0 : 7)', async () => {
    const { playerRatings } = await import('../../../src/parsers/screens/scoreScreen.js');
    assert.deepEqual(playerRatings(5, 6), [5, 4, 3, 2, 1, 0]);
    assert.deepEqual(playerRatings(1, 3), [1, 0, 7]);
    assert.deepEqual(playerRatings(2, 1), [2]);
  });

  it('2 joueurs : sections 2 et 3, notes, avatars et noms de chaque joueur', async () => {
    const { buildScoreScene } = await import('../../../src/parsers/screens/scoreScreen.js');
    const ini = [
      box('ScoreStaticRatingPicture1'),
      box('ScoreStaticRatingPicture2'),
      box('ScoreStaticRatingPicture3'),
      box('ScorePlayer2Avatar'),
      box('ScorePlayer3Avatar'),
      '[ScoreTextName2]\nX = 10\nY = 10\nSize = 20\n',
      '[ScoreTextName3]\nX = 300\nY = 10\nSize = 20\n',
    ].join('');
    const scene = buildScoreScene({ ...(await contextWith(ini)), players: 2, rating: 5 });
    assert.deepEqual(ratingPictures(scene), [
      ['ScoreStaticRatingPicture2', 'Rating_5'],
      ['ScoreStaticRatingPicture3', 'Rating_4'],
    ]);
    const avatars = scene.flatMap((p) =>
      p.kind === 'image' && p.editable?.kind === 'avatar' ? [[p.editable.section, p.texture]] : [],
    );
    assert.deepEqual(avatars, [
      ['ScorePlayer2Avatar', 'NoAvatar_P1'],
      ['ScorePlayer3Avatar', 'NoAvatar_P2'],
    ]);
    const names = scene.flatMap((p) => (p.kind === 'text' ? [p.text] : []));
    assert.deepEqual(names, ['Joueur 1', 'Joueur 2']);
  });

  it('4 joueurs : sections ScoreFourP…, celles sans préfixe ignorées', async () => {
    const { buildScoreScene } = await import('../../../src/parsers/screens/scoreScreen.js');
    const ini = [
      box('ScoreStaticRatingPicture1'),
      ...[1, 2, 3, 4].map((n) => box(`ScoreFourPStaticRatingPicture${n}`)),
    ].join('');
    const scene = buildScoreScene({ ...(await contextWith(ini)), players: 4 });
    assert.deepEqual(ratingPictures(scene), [
      ['ScoreFourPStaticRatingPicture1', 'Rating_5'],
      ['ScoreFourPStaticRatingPicture2', 'Rating_4'],
      ['ScoreFourPStaticRatingPicture3', 'Rating_3'],
      ['ScoreFourPStaticRatingPicture4', 'Rating_2'],
    ]);
  });

  it('barres teintées à la couleur du joueur, pas de sa place', async () => {
    const { buildScoreScene } = await import('../../../src/parsers/screens/scoreScreen.js');
    const ini = [
      '[ScoreStaticBackLevel2]\nX = 10\nY = 100\nW = 40\nH = 300\n',
      '[ScoreStaticBackLevel3]\nX = 400\nY = 100\nW = 40\nH = 300\n',
    ].join('');
    const context = await contextWith(ini);
    const scene = buildScoreScene({ ...context, players: 2 });
    const rgb = (/** @type {string} */ name) => {
      const color = context.colors.get(name);
      return color ? [color.r, color.g, color.b] : null;
    };
    const darkBars = scene.flatMap((p) =>
      p.kind === 'image' && p.texture === 'ScoreLevel_Dark' ? [[p.x, p.color]] : [],
    );
    assert.deepEqual(darkBars, [
      [10, rgb('P1Dark')],
      [400, rgb('P2Dark')],
    ]);
    assert.notDeepEqual(rgb('P1Dark'), rgb('P2Dark'));
  });

  it('6 joueurs sans sections propres (comme Modern) : rien de dessiné, pas d’erreur', async () => {
    const { buildScoreScene } = await import('../../../src/parsers/screens/scoreScreen.js');
    const scene = buildScoreScene({
      ...(await contextWith(box('ScoreStaticRatingPicture1'))),
      players: 6,
    });
    assert.ok(!scene.some((p) => p.kind === 'image' && p.texture.startsWith('Rating_')));
    assert.ok(!scene.some((p) => p.kind === 'image' && p.texture.startsWith('ScoreLevel_')));
  });
});

describe('fenêtre Recherche', () => {
  it('par-dessus le choix des chansons (masquable), message « aucune chanson »', async () => {
    const { buildSearchPopupScene } = await import('../../../src/parsers/screens/searchPopup.js');
    const scene = buildSearchPopupScene(await createThemeContext());
    assert.ok(
      scene.some((p) => p.under === true),
      'écran des chansons dessous',
    );
    assert.ok(scene.filter((p) => p.under).every((p) => p.kind !== 'text' || p.section === null));
    const own = scene.filter((p) => !p.under);
    const texts = own.flatMap((p) => (p.kind === 'text' ? [p.text] : []));
    // Textes du jeu (non traduits dans les fichiers de langue de test).
    assert.deepEqual(texts, ['SONG_JUMPTO_NOSONGSFOUND', 'SONG_JUMPTO_TYPE1']);
    // Liste à un seul choix : flèche droite seulement (pas de choix avant le premier).
    const arrows = own.filter((p) => p.kind === 'image' && p.texture.startsWith('Select_Arrow'));
    assert.deepEqual(
      arrows.map((p) => (p.kind === 'image' ? [p.texture, p.x] : [])),
      [['Select_ArrowRight', 255 + 290 - 20]],
    );
  });
});

describe('fenêtre d’erreur', () => {
  it('par-dessus le menu principal : voile, fenêtre, message, titre, bouton OK sélectionné', async () => {
    const { buildErrorPopupScene } = await import('../../../src/parsers/screens/errorPopup.js');
    const context = await createThemeContext();
    const main = buildMainScene(context);
    const scene = buildErrorPopupScene(context);
    assert.ok(scene.slice(0, main.length).every((p) => p.under === true));
    const popup = scene.slice(main.length);
    // Textes du jeu (absents des fichiers de langue de test) ; « OK » n'est pas traduit.
    assert.deepEqual(
      popup.map((p) => (p.kind === 'text' ? `T:${p.text}` : p.kind)),
      ['rect', 'image', 'T:ERROR_NO_SONGS', 'T:MSG_ERROR_TITLE', 'image', 'T:OK'],
    );
    const [, window, message, , button, ok] = popup;
    assert.ok(window.kind === 'image' && window.texture === 'interface_dialog_background');
    // [ErrorPopupText] hérite de [CheckPopupText] et change seulement W.
    assert.ok(message.kind === 'text' && message.section === 'ErrorPopupText');
    assert.deepEqual([message.x, message.y], [400, 210]);
    assert.ok(button.kind === 'image' && ok.kind === 'text');
    const light = /** @type {any} */ (context.colors.get('ColorLight'));
    assert.deepEqual(button.color, [light.r, light.g, light.b], 'sélectionné');
    assert.deepEqual([button.x, ok.x, ok.y], [350, 350 + 14, 310 + 20]);
  });
});

describe('pause pendant le chant', () => {
  it('écran de chant dessous, puis l’image de pause sur tout l’écran', async () => {
    const { buildPausePopupScene } = await import('../../../src/parsers/screens/pausePopup.js');
    const { buildSingScene } = await import('../../../src/parsers/screens/singScreen.js');
    const context = await createThemeContext();
    const sing = buildSingScene(context);
    const scene = buildPausePopupScene(context);
    assert.ok(scene.slice(0, sing.length).every((p) => p.under === true));
    const own = scene.slice(sing.length);
    assert.equal(own.length, 1);
    const [pause] = own;
    assert.ok(pause.kind === 'image');
    assert.deepEqual(
      [pause.texture, pause.type, pause.x, pause.y, pause.w, pause.h],
      ['Pause', 'colorized', 0, 0, 800, 600],
    );
  });
});

describe('menu de la chanson', () => {
  it('par-dessus le choix des chansons : titre et 5 boutons imposés, le premier sélectionné', async () => {
    const { buildSongMenuPopupScene } = await import(
      '../../../src/parsers/screens/songMenuPopup.js'
    );
    const context = await createThemeContext();
    const scene = buildSongMenuPopupScene(context);
    assert.ok(scene.some((p) => p.under === true));
    const own = scene.filter((p) => !p.under);
    assert.deepEqual(
      own.flatMap((p) => (p.kind === 'text' ? [p.text] : [])),
      [
        'SONG_MENU_NAME_SONG',
        'SONG_MENU_PLAY',
        'SONG_MENU_CHANGEPLAYERS',
        'SONG_MENU_PLAYLIST_ADD',
        'SONG_MENU_EDIT',
        'SONG_MENU_CANCEL',
      ],
    );
    const buttons = own.filter((p) => p.kind === 'image' && p.texture === 'Rectangle');
    assert.deepEqual(
      buttons.map((p) => (p.kind === 'image' ? p.y : 0)),
      [178, 205, 232, 259, 286],
    );
    const light = /** @type {any} */ (context.colors.get('ColorLight'));
    const dark = /** @type {any} */ (context.colors.get('ColorDark'));
    const [first, second] = buttons;
    assert.ok(first.kind === 'image' && second.kind === 'image');
    assert.deepEqual(first.color, [light.r, light.g, light.b]);
    assert.deepEqual(second.color, [dark.r, dark.g, dark.b]);
  });
});

describe('ajouter à une playlist (menu de la chanson)', () => {
  it('boutons 1, 4 et 5, puis la liste des playlists à la place du bouton 3', async () => {
    const { buildPlaylistPopupScene } = await import(
      '../../../src/parsers/screens/songMenuPopup.js'
    );
    const context = await createThemeContext();
    const own = buildPlaylistPopupScene(context).filter((p) => !p.under);
    assert.deepEqual(
      own.flatMap((p) => (p.kind === 'text' ? [p.text] : [])),
      [
        'SONG_MENU_NAME_PLAYLIST_ADD',
        'SONG_MENU_PLAYLIST_ADD_NEW',
        'SONG_MENU_PLAYLIST_ADD_EXISTING',
        'SONG_MENU_CANCEL',
        'Favoris',
      ],
    );
    const rectangles = own.filter((p) => p.kind === 'image' && p.texture === 'Rectangle');
    // Boutons 1, 4, 5, puis le fond de la liste (Y du bouton 3), non sélectionné.
    assert.deepEqual(
      rectangles.map((p) => (p.kind === 'image' ? [p.x, p.y, p.w, p.h] : [])),
      [
        [530, 178, 220, 25],
        [530, 259, 220, 25],
        [530, 286, 220, 25],
        [530, 232, 220, 25],
      ],
    );
    const dark = /** @type {any} */ (context.colors.get('ColorDark'));
    const list = rectangles[3];
    assert.ok(list.kind === 'image');
    assert.deepEqual([list.type, list.color], ['colorized', [dark.r, dark.g, dark.b]]);
    // Premier choix : flèche droite seulement, choix centré dans la zone.
    const arrows = own.filter((p) => p.kind === 'image' && p.texture.startsWith('Select_Arrow'));
    assert.deepEqual(
      arrows.map((p) => (p.kind === 'image' ? [p.texture, p.x] : [])),
      [['Select_ArrowRight', 530 + 220 - 20]],
    );
    const option = own.at(-1);
    assert.ok(option?.kind === 'text');
    assert.deepEqual([option.x, option.y, option.align, option.size], [640, 232.5, 1, 24]);
  });
});

describe('modes du menu de la chanson', () => {
  /**
   * Textes et bouton sélectionné d'un mode (le bouton sélectionné a sa couleur « Color »).
   * @param {import('../../../src/parsers/screens/songMenuPopup.js').SongMenuScreen} screen
   * @param {(id: string) => string} [translate]
   */
  const modeSummary = async (screen, translate) => {
    const { buildSongMenuModeScene } = await import(
      '../../../src/parsers/screens/songMenuPopup.js'
    );
    const context = await createThemeContext();
    const own = buildSongMenuModeScene(
      translate ? { ...context, translate } : context,
      screen,
    ).filter((p) => !p.under);
    const light = /** @type {any} */ (context.colors.get('ColorLight'));
    const buttons = own.filter((p) => p.kind === 'image' && p.texture === 'Rectangle');
    return {
      texts: own.flatMap((p) => (p.kind === 'text' ? [p.text] : [])),
      // Y du bouton sélectionné (178, 205, 232, 259, 286 : boutons 1 à 5).
      selectedY: buttons.flatMap((p) =>
        p.kind === 'image' && p.color.join() === [light.r, light.g, light.b].join() ? [p.y] : [],
      ),
    };
  };

  it('principal : boutons 1, 2 et 4, le premier sélectionné', async () => {
    assert.deepEqual(await modeSummary('songMenuMain'), {
      texts: [
        'SONG_MENU_NAME_MAIN',
        'SONG_MENU_SONG',
        'SONG_MENU_MEDLEY',
        'SONG_MENU_REFRESH_SCORES',
      ],
      selectedY: [178],
    });
  });

  it('medley : 5 boutons, nombre de chansons placé dans « %0:d »', async () => {
    const { texts } = await modeSummary('songMenuMedley', (id) =>
      id === 'SONG_MENU_START_5_MEDLEY' ? 'Chanter %0:d chansons !' : id,
    );
    assert.equal(texts.length, 6);
    assert.equal(texts[4], 'Chanter 5 chansons !');
  });

  it('nouvelle playlist : le champ du nom (bouton 2) est sélectionné', async () => {
    assert.deepEqual(await modeSummary('songMenuPlaylistNew'), {
      texts: [
        'SONG_MENU_NAME_PLAYLIST_NEW',
        'SONG_MENU_PLAYLIST_NEW_UNNAMED',
        'SONG_MENU_PLAYLIST_NEW_CREATE',
        'SONG_MENU_CANCEL',
      ],
      selectedY: [205],
    });
  });

  it('ouvrir une playlist : liste des playlists, « Ouvrir » (bouton 4) sélectionné', async () => {
    assert.deepEqual(await modeSummary('songMenuPlaylistLoad'), {
      texts: ['SONG_MENU_NAME_PLAYLIST_LOAD', 'SONG_MENU_PLAYLIST_LOAD', 'Favoris'],
      selectedY: [259],
    });
  });

  it('jukebox : sans onglets de catégories, le bouton 1 est caché, le 2 sélectionné', async () => {
    assert.deepEqual(await modeSummary('songMenuJukebox'), {
      texts: [
        'SONG_MENU_NAME_JUKEBOX',
        'SONG_MENU_ADD_SONG',
        'SONG_MENU_DELETE_SONG',
        'SONG_MENU_START_JUKEBOX',
      ],
      selectedY: [205],
    });
  });
});
