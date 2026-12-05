// @ts-check
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  createEditSession,
  hexToIniColor,
  hitAt,
  rgbToHex,
  sectionBox,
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
  });

  it('couleurs : RVB ↔ #rrggbb ↔ « R G B »', () => {
    assert.equal(rgbToHex([255, 0, 16]), '#ff0010');
    assert.equal(hexToIniColor('#FF0010'), '255 0 16');
    assert.equal(hexToIniColor('red'), null);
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
});
