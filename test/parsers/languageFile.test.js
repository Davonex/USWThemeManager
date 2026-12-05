// @ts-check
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { createTranslator, parseLanguage } from '../../src/parsers/languageFile.js';
import { loadIniFixture } from '../helpers/fixtures.js';

describe('languageFile', () => {
  it('traduit, casse ignorée, avec repli sur la langue par défaut puis sur l’identifiant', async () => {
    const french = parseLanguage(await loadIniFixture('languages/French.ini'));
    const english = parseLanguage(await loadIniFixture('languages/English.ini'));
    const translate = createTranslator(french, english);
    assert.equal(translate('SING_SING'), 'Chanter');
    assert.equal(translate('sing_menu'), 'Menu principal');
    assert.equal(translate('SING_LOADING'), 'Loading...');
    assert.equal(translate('SING_INCONNU'), 'SING_INCONNU');
  });

  it('US_VERSION : constante du jeu (version inconnue ici)', () => {
    const translate = createTranslator(new Map(), new Map());
    assert.equal(translate('US_VERSION'), 'UltraStar Deluxe - www.usdx.eu');
  });
});
