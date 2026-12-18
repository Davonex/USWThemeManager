// @ts-check
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { hiddenPrimitives, revealingResolver } from '../../src/parsers/hiddenElements.js';
import { parseIni } from '../../src/parsers/iniFile.js';
import { buildMainScene } from '../../src/parsers/screens/mainScreen.js';
import { createSectionResolver } from '../../src/parsers/sectionResolver.js';
import { loadIniFixture } from '../helpers/fixtures.js';
import { createThemeContext } from '../helpers/themeContext.js';

/**
 * Contexte : `override` par-dessus le Modern d'exemple, et le même sans rien masquer.
 * @param {string} override
 */
async function contexts(override) {
  const base = await createThemeContext();
  const resolver = createSectionResolver(
    parseIni(override),
    await loadIniFixture('themes/Modern.ini'),
  );
  return {
    shown: { ...base, resolver },
    revealed: { ...base, resolver: revealingResolver(resolver), revealHidden: true },
  };
}

/** @param {import('../../src/parsers/drawList.js').Primitive[]} primitives */
const sections = (primitives) =>
  primitives.map((p) =>
    p.kind === 'image' ? p.editable?.section : p.kind === 'text' ? p.section : null,
  );

describe('éléments masqués', () => {
  it('revealingResolver : une section désactivée est vue comme active', async () => {
    const resolver = createSectionResolver(parseIni('[A]\nEnabled = 0\n'), null);
    assert.equal(resolver.sectionState('A').isEnabled, false);
    assert.equal(revealingResolver(resolver).sectionState('A').isEnabled, true);
    assert.equal(revealingResolver(resolver).sectionState('B').isEnabled, false, 'absente');
  });

  it('image désactivée (Enabled = 0), bouton caché (Visible = 0) et son texte : hidden', async () => {
    const { shown, revealed } = await contexts(
      // Section du BaseTheme recopiée dans le thème avant d'être masquée (themeEdits.js).
      '[MainStatic1]\nX = 65\nY = 205\nW = 25\nH = 23\nTex = MainIcon\nEnabled = 0\n' +
        '[MainButtonMulti]\nInherits = MainButtonSolo\nY = 200\nVisible = 0\n',
    );
    const scene = buildMainScene(shown);
    const hidden = hiddenPrimitives(scene, buildMainScene(revealed));
    assert.ok(hidden.every((p) => p.hidden === true));
    assert.deepEqual([...new Set(sections(hidden))].sort(), [
      'MainButtonMulti',
      'MainButtonMultiText1',
      'MainStatic1',
    ]);
    // Rien de ce qui est déjà dessiné n'est repris.
    assert.equal(
      sections(hidden).some((section) => sections(scene).includes(section)),
      false,
    );
  });

  it('rien de masqué : aucune primitive en plus', async () => {
    const { shown, revealed } = await contexts('');
    assert.deepEqual(hiddenPrimitives(buildMainScene(shown), buildMainScene(revealed)), []);
  });
});
