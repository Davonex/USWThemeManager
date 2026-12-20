// @ts-check
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  arrowStep,
  availableTabs,
  buttonTextEdits,
  chooseTab,
  createEditSession,
  groupSetting,
  groupVisibleX,
  HIDDEN_GROUP_X,
  hexToIniColor,
  hitAt,
  keepRatio,
  kindOfSelection,
  mainButtonEntries,
  ownTexture,
  PROPERTY_TABS,
  raiseHits,
  rgbToHex,
  SCREEN_SELECTION,
  sectionBox,
  themeKey,
  visibilityKey,
} from '../../public/js/editState.js';

describe('editState', () => {
  it('session : modifications regroupées par section, copie protégée, remise à zéro', () => {
    const session = createEditSession();
    assert.equal(session.isDirty(), false);
    session.set('MainText1', 'Size', '40');
    session.set('MainText1', 'Color', 'NA_Or');
    session.set('Colors', 'NA_Or', '1 2 3');
    const edits = session.edits();
    assert.deepEqual(edits, {
      MainText1: { Size: '40', Color: 'NA_Or' },
      Colors: { NA_Or: '1 2 3' },
    });
    edits.MainText1.Size = '99';
    assert.equal(session.edits().MainText1.Size, '40');
    assert.equal(session.isDirty(), true);
    assert.deepEqual(session.skinEdits(), {});
    session.setBackground('MainBG', '../Modern/[bg-main]blue.jpg');
    assert.deepEqual(session.skinEdits(), { Textures: { MainBG: '../Modern/[bg-main]blue.jpg' } });
    session.reset();
    assert.deepEqual(session.edits(), {});
    assert.deepEqual(session.skinEdits(), {});
    session.setBackground('MainBG', 'x.jpg');
    assert.equal(session.isDirty(), true, 'un fond suffit');
    assert.equal(session.hasThemeEdits(), false, 'choix du skin seulement');
    session.set('PartyOptionsStatic3', 'Tex', 'PartyIcon');
    assert.equal(session.hasThemeEdits(), true);
  });

  it('session : une section écrite avec une autre casse reste une seule entrée', () => {
    const session = createEditSession();
    session.set('MainText1', 'Size', '40');
    session.set('maintext1', 'Font', '3');
    assert.deepEqual(session.edits(), { MainText1: { Size: '40', Font: '3' } });
  });

  it('couleurs : RVB ↔ #rrggbb ↔ « R G B »', () => {
    assert.equal(rgbToHex([255, 0, 16]), '#ff0010');
    assert.equal(hexToIniColor('#FF0010'), '255 0 16');
    assert.equal(hexToIniColor('red'), null);
  });

  it('onglets : ceux qui s’appliquent à chaque type d’élément', () => {
    assert.deepEqual(PROPERTY_TABS, ['style', 'text', 'arrange']);
    assert.deepEqual(availableTabs('screen'), ['style', 'text']);
    assert.deepEqual(availableTabs('text'), ['text', 'arrange']);
    assert.deepEqual(availableTabs('button'), ['style', 'text', 'arrange']);
    assert.deepEqual(availableTabs('static'), ['style', 'arrange']);
    assert.deepEqual(availableTabs('selectSlide'), ['style', 'text', 'arrange']);
  });

  it('themeKey : liste de choix → clés du fond de la zone des choix ; boutons inchangés', () => {
    assert.deepEqual(
      ['Tex', 'Type', 'Color', 'DColor', 'W', 'H', 'X', 'Y'].map((key) =>
        themeKey('selectSlide', key),
      ),
      ['TexSBG', 'TypeSBG', 'SBGColor', 'SBGDColor', 'SBGW', 'H', 'X', 'Y'],
    );
    assert.equal(themeKey('button', 'Color'), 'Color');
    assert.equal(themeKey('static', 'W'), 'W');
  });

  it('ownTexture : texture propre à l’élément', () => {
    assert.equal(ownTexture('button', 'MainButtonSolo'), 'MainButtonSoloImg');
    assert.equal(ownTexture('static', 'MainStatic1'), 'MainStatic1Img');
    assert.equal(ownTexture('selectSlide', 'SongMenuSelectSlide3'), 'SongMenuSelectSlide3SBGImg');
  });

  it('barre de volume (Aide) : onglet Organiser seul, largeur écrite dans W', () => {
    assert.deepEqual(availableTabs('volumeBar'), ['arrange']);
    assert.equal(themeKey('volumeBar', 'W'), 'W');
  });

  it('zone (pochette, barre de temps du Jukebox) : onglet Organiser seul', () => {
    assert.deepEqual(availableTabs('area'), ['arrange']);
    assert.equal(themeKey('area', 'H'), 'H');
  });

  it('avatar : onglets Style (opacité) et Organiser', () => {
    assert.deepEqual(availableTabs('avatar'), ['style', 'arrange']);
    assert.equal(kindOfSelection('ScorePlayer1Avatar', 'avatar'), 'avatar');
  });

  it('image de la note : onglets Style et Organiser (pas de texte)', () => {
    assert.deepEqual(availableTabs('rating'), ['style', 'arrange']);
    assert.equal(chooseTab('text', 'rating'), 'style');
    assert.equal(kindOfSelection('ScoreStaticRatingPicture1', 'rating'), 'rating');
  });

  it('chooseTab : onglet conservé s’il s’applique, sinon le premier qui s’applique', () => {
    assert.equal(chooseTab('arrange', 'button'), 'arrange');
    assert.equal(chooseTab('arrange', 'static'), 'arrange');
    assert.equal(chooseTab('arrange', 'screen'), 'style');
    assert.equal(chooseTab('style', 'text'), 'text');
    assert.equal(chooseTab('text', 'static'), 'style');
  });

  it('keepRatio : proportions conservées, arrondi ; largeur nulle → hauteur inchangée', () => {
    assert.equal(keepRatio(200, 100, 300), 150);
    assert.equal(keepRatio(3, 1, 10), 3);
    assert.equal(keepRatio(0, 40, 300), 40);
  });

  it('raiseHits : les zones choisies passent au-dessus, l’ordre des autres est gardé', () => {
    const hits = [
      { section: 'Note', x: 0, y: 0, w: 75, h: 75 },
      { section: 'Cadre', x: 0, y: 0, w: 75, h: 75 },
      { section: 'Texte', x: 0, y: 80, w: 75, h: 10 },
    ];
    const raised = raiseHits(hits, new Set(['Note']));
    assert.deepEqual(
      raised.map((box) => box.section),
      ['Cadre', 'Texte', 'Note'],
    );
    assert.equal(hitAt(raised, 10, 10)?.section, 'Note');
    assert.equal(raiseHits(hits, new Set()), hits);
  });

  it('hitAt : texte le plus haut sous le point, avec une marge ; sectionBox englobe', () => {
    const hits = [
      { section: 'A', x: 0, y: 0, w: 100, h: 20 },
      { section: 'B', x: 50, y: 10, w: 100, h: 20 },
      { section: 'A', x: 0, y: 100, w: 10, h: 10 },
    ];
    assert.equal(hitAt(hits, 60, 15)?.section, 'B');
    assert.equal(hitAt(hits, 5, 5)?.section, 'A');
    assert.equal(hitAt(hits, 12, 112)?.section, 'A', 'marge de 3');
    assert.equal(hitAt(hits, 300, 300), null);
    assert.deepEqual(sectionBox(hits, 'A'), { x: 0, y: 0, w: 100, h: 110 });
    assert.equal(sectionBox(hits, 'Z'), null);
  });
  it('sélection : rien, écran, image, texte', () => {
    assert.equal(kindOfSelection(null, null), 'none');
    assert.equal(kindOfSelection(SCREEN_SELECTION, null), 'screen');
    assert.equal(kindOfSelection('MainButtonSolo', 'button'), 'button');
    assert.equal(kindOfSelection('MainStatic1', 'static'), 'static');
    assert.equal(kindOfSelection('MainText1', null), 'text');
    assert.deepEqual(availableTabs('none'), []);
    assert.equal(chooseTab('arrange', 'none'), 'arrange');
  });
  it('session : replaceSection remet une section telle qu’au départ', () => {
    const session = createEditSession();
    session.set('Colors', 'White', '1 2 3');
    const before = session.section('colors');
    session.set('Colors', 'Gold', '4 5 6');
    session.replaceSection('Colors', before);
    assert.deepEqual(session.edits(), { Colors: { White: '1 2 3' } });
    session.replaceSection('colors', null);
    assert.equal(session.isDirty(), false);
    assert.equal(session.section('Colors'), null);
  });
});

describe('editState — texte ajouté par le jeu', () => {
  const creations = {
    SongJumptoButtonSearchTextText1: {
      SongJumptoButtonSearchText: { Texts: '1' },
      SongJumptoButtonSearchTextText1: { X: '14', Y: '20', Size: '30' },
    },
  };

  it('première modification : la section est d’abord écrite avec ses valeurs', () => {
    const session = createEditSession();
    session.setCreations(creations);
    session.set('SongJumptoButtonSearchTextText1', 'Size', '40');
    assert.deepEqual(session.edits(), {
      SongJumptoButtonSearchText: { Texts: '1' },
      SongJumptoButtonSearchTextText1: { X: '14', Y: '20', Size: '40' },
    });
  });

  it('ne remplace pas une modification déjà en attente', () => {
    const session = createEditSession();
    session.set('SongJumptoButtonSearchText', 'X', '300');
    session.setCreations(creations);
    session.set('SongJumptoButtonSearchTextText1', 'Y', '25');
    assert.deepEqual(session.edits(), {
      SongJumptoButtonSearchText: { X: '300', Texts: '1' },
      SongJumptoButtonSearchTextText1: { X: '14', Y: '25', Size: '30' },
    });
  });

  it('les autres sections ne sont pas concernées', () => {
    const session = createEditSession();
    session.setCreations(creations);
    session.set('MainText1', 'Size', '20');
    assert.deepEqual(session.edits(), { MainText1: { Size: '20' } });
  });
});

describe('arrowStep', () => {
  it('flèche seule : 1 unité dans sa direction', () => {
    assert.deepEqual(arrowStep('ArrowLeft', false, 10), { dx: -1, dy: 0 });
    assert.deepEqual(arrowStep('ArrowRight', false, 10), { dx: 1, dy: 0 });
    assert.deepEqual(arrowStep('ArrowUp', false, 10), { dx: 0, dy: -1 });
    assert.deepEqual(arrowStep('ArrowDown', false, 10), { dx: 0, dy: 1 });
  });

  it('Maj + flèche : un pas de la grille', () => {
    assert.deepEqual(arrowStep('ArrowDown', true, 25), { dx: 0, dy: 25 });
    assert.deepEqual(arrowStep('ArrowLeft', true, 10), { dx: -10, dy: 0 });
  });

  it('autre touche : rien', () => {
    assert.equal(arrowStep('a', false, 10), null);
    assert.equal(arrowStep('Enter', true, 10), null);
  });
});

describe('groupes de boutons (menu principal)', () => {
  /** @type {import('../../public/js/api.js').GroupPreview[]} */
  const groups = [
    {
      index: 1,
      section: 'MainButtonCollection1',
      label: 'Outils',
      hasButtons: true,
      hidden: false,
      restoreX: 560,
    },
    {
      index: 2,
      section: 'MainButtonCollection2',
      label: 'Vide',
      hasButtons: false,
      hidden: true,
      restoreX: 0,
    },
  ];

  it('groupSetting : un groupe se masque, un bouton choisit son groupe, sinon rien', () => {
    assert.deepEqual(groupSetting(groups, 'MainButtonCollection1', 'button', 0), {
      kind: 'group',
      group: groups[0],
    });
    assert.deepEqual(groupSetting(groups, 'mainbuttonstats', 'button', 1), {
      kind: 'member',
      parent: 1,
    });
    assert.deepEqual(groupSetting(groups, 'MainStatic1', 'static', 0), { kind: 'none' });
    assert.deepEqual(groupSetting([], 'OptionsButtonGame', 'button', 0), { kind: 'none' });
  });

  it('groupVisibleX : masquer = X hors de l’écran, réafficher = X du thème enregistré', () => {
    assert.equal(groupVisibleX(groups[0], false), String(HIDDEN_GROUP_X));
    assert.equal(groupVisibleX(groups[0], true), '560');
    assert.equal(groupVisibleX(groups[1], true), '0');
  });

  it('buttonTextEdits : Text vide, et Inherits coupé si la chaîne donnerait un texte', () => {
    const text = (
      /** @type {Partial<import('../../public/js/api.js').ButtonTextPreview>} */ v,
    ) => ({
      section: 'MainButtonEditorText1',
      textId: 'SING_EDITOR',
      enabled: true,
      restore: 'SING_EDITOR',
      inherited: '',
      inherits: '',
      restoreInherits: '',
      ...v,
    });
    assert.deepEqual(buttonTextEdits([text({})], false), [
      { section: 'MainButtonEditorText1', key: 'Text', value: '' },
    ]);
    // Hérite de [MainButtonStatsText1] (Text = SING_STATS) : un Text vide afficherait
    // Statistiques. Pas Enabled = 0 : sans texte, certains écrans (Options, Statistiques)
    // ajoutent celui du jeu.
    const inheriting = { inherited: 'SING_STATS', inherits: 'MainButtonStatsText1' };
    assert.deepEqual(
      buttonTextEdits([text({ ...inheriting, restoreInherits: 'MainButtonStatsText1' })], false),
      [
        { section: 'MainButtonEditorText1', key: 'Text', value: '' },
        { section: 'MainButtonEditorText1', key: 'Inherits', value: '' },
      ],
    );
    assert.deepEqual(
      buttonTextEdits([text({ textId: '', restoreInherits: 'MainButtonStatsText1' })], true),
      [
        { section: 'MainButtonEditorText1', key: 'Text', value: 'SING_EDITOR' },
        { section: 'MainButtonEditorText1', key: 'Inherits', value: 'MainButtonStatsText1' },
      ],
      'réafficher : héritage remis',
    );
    // Réafficher : réactiver la section et remettre la valeur d'origine.
    assert.deepEqual(buttonTextEdits([text({ enabled: false, textId: '' })], true), [
      { section: 'MainButtonEditorText1', key: 'Enabled', value: '1' },
      { section: 'MainButtonEditorText1', key: 'Text', value: 'SING_EDITOR' },
    ]);
    assert.deepEqual(buttonTextEdits([text({ textId: '' })], true), [
      { section: 'MainButtonEditorText1', key: 'Text', value: 'SING_EDITOR' },
    ]);
    assert.deepEqual(buttonTextEdits([text({})], true), [], 'déjà affiché');
  });

  it('visibilityKey : Visible (bouton), Enabled (image ou texte numéroté), sinon rien', () => {
    assert.equal(visibilityKey('MainButtonSolo', 'button', false), 'Visible');
    assert.equal(visibilityKey('MainStatic3', 'static', false), 'Enabled');
    assert.equal(visibilityKey('MainText1', 'text', false), 'Enabled');
    assert.equal(visibilityKey('MainButtonSoloText1', 'text', true), null, 'texte de bouton');
    assert.equal(visibilityKey('MainTextDescription', 'text', false), null, 'non numéroté');
    assert.equal(visibilityKey('ScoreStaticRatingPicture1', 'rating', false), null);
    assert.equal(visibilityKey('SongMenuSelectSlide3', 'selectSlide', false), null);
  });

  it('mainButtonEntries : boutons dans l’ordre, ceux d’un groupe réunis sous son nom', () => {
    const button = (/** @type {number} */ index, /** @type {number} */ parent) => ({
      index,
      section: `B${index}`,
      label: `L${index}`,
      parent,
      selectable: true,
    });
    const buttons = [button(0, 0), button(1, 1), button(2, 0), button(3, 1), button(4, 9)];
    const entries = mainButtonEntries(buttons, groups);
    assert.deepEqual(
      entries.map((entry) =>
        entry.kind === 'button'
          ? entry.button.index
          : `${entry.group.label}:${entry.buttons.map((b) => b.index)}`,
      ),
      [0, `${groups[0].label}:1,3`, 2, 4],
    );
  });

  it('HIDDEN_GROUP_X : même valeur que le serveur (mainScreen.js)', async () => {
    const { HIDDEN_GROUP_X: server } = await import('../../src/parsers/screens/mainScreen.js');
    assert.equal(HIDDEN_GROUP_X, server);
  });
});
