// @ts-check
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { describeUses } from '../../public/js/imageCheckText.js';

/** Traduction factice : renvoie la clé. */
const t = (/** @type {string} */ key) => key;

describe('describeUses', () => {
  it('groupé par écran, écran seul pour le code du jeu', () => {
    assert.equal(
      describeUses(
        [
          { screen: 'main', section: 'MainButtonSolo' },
          { screen: 'main', section: 'MainButtonMulti' },
          { screen: 'score', section: null },
        ],
        t,
      ),
      'gameScreens.main : MainButtonSolo, MainButtonMulti ; gameScreens.score',
    );
  });

  it('un écran utilisé par une section et par le code : sections seulement', () => {
    assert.equal(
      describeUses(
        [
          { screen: 'score', section: 'ScoreStatic1' },
          { screen: 'score', section: null },
        ],
        t,
      ),
      'gameScreens.score : ScoreStatic1',
    );
  });

  it('aucun usage : chaîne vide', () => {
    assert.equal(describeUses([], t), '');
  });
});
