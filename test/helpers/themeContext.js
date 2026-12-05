// @ts-check
/**
 * Contexte de thème des tests : NouvelAn (dérivé) ou Modern seul, couleurs et traduction.
 */
import { buildColorTable } from '../../src/parsers/colorTable.js';
import { createTranslator, parseLanguage } from '../../src/parsers/languageFile.js';
import { createSectionResolver } from '../../src/parsers/sectionResolver.js';
import { loadIniFixture } from './fixtures.js';

/**
 * @param {{ derived?: boolean, skinColor?: number }} [options]
 * @returns {Promise<import('../../src/parsers/menuElements.js').ThemeContext>}
 */
export async function createThemeContext({ derived = false, skinColor = 0 } = {}) {
  const modern = await loadIniFixture('themes/Modern.ini');
  const resolver = derived
    ? createSectionResolver(await loadIniFixture('themes/NouvelAn.ini'), modern)
    : createSectionResolver(modern, null);
  const { colors } = buildColorTable(resolver.fileFor('Colors'), skinColor);
  const translate = createTranslator(
    parseLanguage(await loadIniFixture('languages/French.ini')),
    parseLanguage(await loadIniFixture('languages/English.ini')),
  );
  return { resolver, colors, translate };
}
