// @ts-check
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  buttonPrimitives,
  selectSlidePrimitives,
  staticPrimitives,
  strayFadeWarnings,
  textPrimitives,
} from '../../src/parsers/drawList.js';

/** @returns {import('../../src/parsers/menuElements.js').ThemeButton} */
const fadeButton = () => ({
  visible: true,
  texture: 'Button',
  type: 'transparent',
  x: 95,
  y: 270,
  w: 150,
  h: 50,
  selectW: 150,
  selectH: 150,
  color: [1, 0.5, 0],
  dColor: [0, 0, 1],
  int: 1,
  dInt: 1,
  reflection: true,
  reflectionSpacing: 15,
  deselectReflectionSpacing: 280,
  fade: true,
  fadeText: true,
  fadeTexture: 'ButtonFade',
  fadeTexturePosition: 0,
  parent: 0,
  texts: [
    {
      x: 75,
      y: 10,
      font: 0,
      style: 0,
      size: 30,
      align: 1,
      text: 'Chanter',
      color: [1, 1, 1],
      reflection: false,
      reflectionSpacing: 0,
    },
  ],
});

describe('buttonPrimitives — bouton fondu (menu principal)', () => {
  it('sélectionné : dégradé au-dessus, bouton en bas, texte descendu', () => {
    const [main, fade, text] = buttonPrimitives(fadeButton(), true);
    assert.equal(main.kind, 'image');
    assert.equal(fade.kind, 'image');
    assert.equal(text.kind, 'text');
    if (main.kind !== 'image' || fade.kind !== 'image' || text.kind !== 'text') return;
    assert.deepEqual([main.x, main.y, main.w, main.h], [95, 370, 150, 50]);
    assert.deepEqual(main.reflection, { spacing: 15 });
    assert.deepEqual(main.color, [1, 0.5, 0]);
    assert.equal(fade.texture, 'ButtonFade');
    assert.deepEqual([fade.x, fade.y, fade.w, fade.h], [95, 270, 150, 100]);
    assert.deepEqual(fade.crop, [0, 0, 1, 0.9]);
    assert.equal(fade.reflection, null);
    assert.deepEqual([text.x, text.y], [170, 380]);
  });

  it('non sélectionné : taille de base, couleur DColor, reflet repoussé hors écran', () => {
    const primitives = buttonPrimitives(fadeButton(), false);
    assert.equal(primitives.length, 2);
    const [main, text] = primitives;
    if (main.kind !== 'image' || text.kind !== 'text') return;
    assert.deepEqual([main.x, main.y, main.w, main.h], [95, 270, 150, 50]);
    assert.deepEqual(main.color, [0, 0, 1]);
    assert.deepEqual(main.reflection, { spacing: 280 });
    assert.deepEqual([text.x, text.y], [170, 280]);
  });

  it('l’éditeur reçoit le reflet du bouton : actif, écart sélectionné et non sélectionné', () => {
    const [main] = buttonPrimitives({ ...fadeButton(), section: 'MainButtonSolo' }, true);
    if (main.kind !== 'image') return assert.fail('image attendue');
    const editable = main.editable;
    assert.deepEqual(
      editable && [
        editable.reflection,
        editable.reflectionSpacing,
        editable.deselectReflectionSpacing,
      ],
      [true, 15, 280],
    );
  });

  it('sans image de dégradé, le bouton lui-même grandit', () => {
    const [main] = buttonPrimitives({ ...fadeButton(), fadeTexture: '' }, true);
    if (main.kind !== 'image') return;
    assert.deepEqual([main.x, main.y, main.w, main.h], [95, 270, 150, 150]);
  });

  it('invisible ou enfant d’un groupe fermé : rien', () => {
    assert.deepEqual(buttonPrimitives({ ...fadeButton(), visible: false }, true), []);
    assert.deepEqual(buttonPrimitives({ ...fadeButton(), parent: 1 }, false), []);
  });

  it('intensité (Int / DInt) appliquée à la couleur', () => {
    const [main] = buttonPrimitives({ ...fadeButton(), dInt: 0.5 }, false);
    if (main.kind !== 'image') return;
    assert.deepEqual(main.color, [0, 0, 0.5]);
  });
});

describe('buttonPrimitives — Fade = 0 avec une image de dégradé héritée', () => {
  /** Groupe « Outils » de Champagne : Fade = 0, FadeTex hérité de DefaultFadeButton. */
  const noFade = () => ({ ...fadeButton(), section: 'MainButtonCollection1', fade: false });

  it('le jeu dessine quand même le dégradé, en (0, 0) à la taille du fichier, en blanc', () => {
    const primitives = buttonPrimitives(noFade(), false);
    const [main, stray, text] = primitives;
    assert.equal(primitives.length, 3);
    if (main.kind !== 'image' || stray.kind !== 'image' || text.kind !== 'text') return;
    assert.deepEqual([main.x, main.y, main.w, main.h], [95, 270, 150, 50]);
    assert.equal(stray.texture, 'ButtonFade');
    assert.deepEqual([stray.x, stray.y, stray.nativeSize], [0, 0, true]);
    assert.deepEqual(stray.color, [1, 1, 1]);
    assert.deepEqual(stray.crop, [0, 0, 1, 1]);
    assert.equal(stray.strayFadeOf, 'MainButtonCollection1');
    assert.equal(stray.editable, undefined);
  });

  it('type Colorized : colorisé de Color (texture colorisée au chargement)', () => {
    const [, stray] = buttonPrimitives({ ...noFade(), type: 'colorized' }, false);
    if (stray.kind !== 'image') return;
    assert.deepEqual(stray.color, [1, 0.5, 0]);
  });

  it('rien sans FadeTex, ni pour un bouton fondu ou invisible', () => {
    const strays = (/** @type {import('../../src/parsers/drawList.js').Primitive[]} */ list) =>
      list.filter((p) => p.kind === 'image' && p.strayFadeOf);
    assert.deepEqual(strays(buttonPrimitives({ ...noFade(), fadeTexture: '' }, false)), []);
    assert.deepEqual(strays(buttonPrimitives(fadeButton(), true)), []);
    assert.deepEqual(buttonPrimitives({ ...noFade(), visible: false }, false), []);
  });

  it('strayFadeWarnings : un avertissement par bouton concerné', () => {
    const warnings = strayFadeWarnings([
      ...buttonPrimitives(noFade(), false),
      ...buttonPrimitives(fadeButton(), true),
    ]);
    assert.deepEqual(
      warnings.map(({ code, params }) => [code, params]),
      [['STRAY_FADE_TEXTURE', { section: 'MainButtonCollection1', texture: 'ButtonFade' }]],
    );
  });
});

describe('staticPrimitives / textPrimitives', () => {
  /** @type {import('../../src/parsers/menuElements.js').ThemeStatic} */
  const bar = {
    texture: 'Leiste1',
    x: 0,
    y: 545,
    w: 250,
    h: 30,
    alpha: 1,
    type: 'colorized',
    color: [1, 0.8, 0],
    crop: [0, 0, 1, 1],
    reflection: true,
    reflectionSpacing: 2,
  };

  it('statique : reprise telle quelle, ou modifiée (barre de chargement)', () => {
    const [image] = staticPrimitives(bar);
    assert.deepEqual(image.reflection, { spacing: 2 });
    const [half] = staticPrimitives(bar, { alpha: 0.5, widthRatio: 0.5 });
    assert.deepEqual([half.w, half.alpha], [125, 0.5]);
    assert.deepEqual(staticPrimitives({ ...bar, texture: '' }), []);
  });

  it('statique d’une section : modifiable dans l’éditeur (sauf copie remplie d’une barre)', () => {
    const [image] = staticPrimitives({ ...bar, section: 'MainStatic2', colorName: 'ColorLight' });
    assert.deepEqual(image.editable && [image.editable.kind, image.editable.section], [
      'static',
      'MainStatic2',
    ]);
    assert.equal(image.editable?.colorName, 'ColorLight');
    assert.deepEqual(
      image.editable && [
        image.editable.reflection,
        image.editable.reflectionSpacing,
        image.editable.alpha,
      ],
      [true, 2, 1],
    );
    assert.equal(staticPrimitives(bar)[0].editable, undefined, 'sans section');
    const [fill] = staticPrimitives({ ...bar, section: 'LoadingStatic1' }, { widthRatio: 0.5 });
    assert.equal(fill.editable, undefined);
  });

  it('texte vide ou de taille nulle : rien (comme dans le jeu)', () => {
    const text = fadeButton().texts[0];
    assert.equal(textPrimitives(text).length, 1);
    assert.deepEqual(textPrimitives({ ...text, text: '' }), []);
    assert.deepEqual(textPrimitives({ ...text, size: 0 }), []);
  });
});

describe('selectSlidePrimitives', () => {
  /** @param {[number, number, number]} color @param {[number, number, number]} dColor */
  const pair = (color, dColor) => ({ color, dColor, int: 1, dInt: 1 });
  /** @type {import('../../src/parsers/menuElements.js').ThemeSelectSlide} */
  const slide = {
    section: 'Slide',
    caption: 'Mode',
    texture: 'Left',
    type: 'plain',
    textureSBG: 'Zone',
    typeSBG: 'transparent',
    x: 100,
    y: 50,
    w: 80,
    h: 30,
    skipX: 10,
    sbgW: 200,
    textSize: 20,
    arrowW: 0,
    arrowH: 0,
    showArrows: true,
    oneItemOnly: true,
    sbgColorName: '',
    sbgDColorName: '',
    stColorName: '',
    colors: {
      main: pair([1, 0, 0], [0.5, 0, 0]),
      caption: pair([0, 1, 0], [0, 0.5, 0]),
      sbg: pair([0, 0, 1], [0, 0, 0.5]),
      option: pair([1, 1, 1], [0.2, 0.2, 0.2]),
    },
  };

  it('sélectionnée, choix au milieu : deux flèches, couleurs Color / TColor / SBGColor / STColor', () => {
    const primitives = selectSlidePrimitives(slide, {
      isSelected: true,
      option: 'Titre',
      hasPrevious: true,
      hasNext: true,
    });
    assert.deepEqual(
      primitives.map((p) => (p.kind === 'image' ? [p.texture, p.x, p.w] : [p.kind, p.x])),
      [
        ['Left', 100, 80],
        ['Zone', 190, 200],
        ['Select_ArrowLeft', 190, 20],
        ['Select_ArrowRight', 370, 20],
        ['text', 120],
        ['text', 290],
      ],
    );
    assert.deepEqual(
      primitives.map((p) => (p.kind === 'image' || p.kind === 'text' ? p.color : null)),
      [
        [1, 0, 0],
        [0, 0, 1],
        [1, 1, 1],
        [1, 1, 1],
        [0, 1, 0],
        [1, 1, 1],
      ],
    );
  });

  it('zone des choix et flèches modifiables (clés SBG), pas l’image de gauche ni les textes', () => {
    const primitives = selectSlidePrimitives(
      { ...slide, sbgColorName: 'Blue', sbgDColorName: 'Gray', stColorName: 'White' },
      { isSelected: false, option: 'Titre', hasPrevious: true, hasNext: true },
    );
    assert.deepEqual(
      primitives.map((p) => (p.kind === 'image' ? Boolean(p.editable) : p.kind)),
      [false, true, true, true, 'text', 'text'],
    );
    const zone = primitives[1];
    assert.ok(zone.kind === 'image' && zone.editable);
    assert.deepEqual(
      [
        zone.editable.kind,
        zone.editable.section,
        zone.editable.texture,
        zone.editable.type,
        zone.editable.colorName,
        zone.editable.dColorName,
        zone.editable.x,
        zone.editable.y,
        zone.editable.w,
        zone.editable.h,
      ],
      ['selectSlide', 'Slide', 'Zone', 'transparent', 'Blue', 'Gray', 100, 50, 200, 30],
    );
    // Textes : taille et couleur du choix réglables, pas la police (toujours la police 0).
    assert.deepEqual(zone.editable.optionText, { size: 20, colorName: 'White' });
  });

  it('sans fond de zone des choix : zone cliquable invisible, flèches modifiables', () => {
    const primitives = selectSlidePrimitives(
      { ...slide, textureSBG: '' },
      { isSelected: false, option: 'Titre', hasPrevious: true, hasNext: true },
    );
    const editable = primitives.filter((p) => p.kind === 'image' && p.editable);
    assert.deepEqual(
      editable.map((p) => (p.kind === 'image' ? [p.texture, p.alpha] : null)),
      [
        ['', 0],
        ['Select_ArrowLeft', 1],
        ['Select_ArrowRight', 1],
      ],
    );
    const [zone] = editable;
    if (zone.kind !== 'image') return;
    assert.deepEqual(
      [zone.x, zone.y, zone.w, zone.h],
      [slide.x + slide.w + slide.skipX, slide.y, slide.sbgW, slide.h],
    );
  });

  it('bouton sans image : zone cliquable invisible à sa place', () => {
    const button = {
      ...fadeButton(),
      section: 'SongJumptoButtonSearchText',
      texture: '',
      fade: false,
      fadeTexture: '',
      texts: [],
    };
    const primitives = buttonPrimitives(button, false);
    assert.equal(primitives.length, 1);
    const [zone] = primitives;
    if (zone.kind !== 'image') return assert.fail('zone attendue');
    assert.deepEqual([zone.texture, zone.alpha, zone.editable?.section], ['', 0, button.section]);
  });

  it('non sélectionnée : DColor, TDColor, SBGDColor ; le choix affiché garde STColor', () => {
    const primitives = selectSlidePrimitives(slide, {
      isSelected: false,
      option: 'Titre',
      hasPrevious: false,
      hasNext: false,
    });
    assert.deepEqual(
      primitives.map((p) => (p.kind === 'image' || p.kind === 'text' ? p.color : null)),
      [
        [0.5, 0, 0],
        [0, 0, 0.5],
        [0, 0.5, 0],
        [1, 1, 1],
      ],
    );
  });
});
