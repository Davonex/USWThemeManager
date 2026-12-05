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
