// @ts-check
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { buttonPrimitives, staticPrimitives, textPrimitives } from '../../src/parsers/drawList.js';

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
