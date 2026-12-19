// @ts-check
/**
 * Écrans Statistiques, à l'ouverture (UScreenStatMain.pas, UScreenStatDetail.pas), dans l'ordre
 * de TMenu.DrawFG : images fixes, textes, boutons. Les textes ajoutés par le code (présentation,
 * lignes de la liste, titre, page) passent avant les textes numérotés du thème (AddText avant
 * LoadFromTheme). Le premier bouton est sélectionné (Interaction 0).
 * Les chiffres viennent de la base de scores du jeu : l'outil montre des données d'exemple
 * fixes, formatées par les textes du fichier de langue (STAT_…).
 * @module parsers/screens/statScreens
 */
import { formatDelphi } from '../../utils/delphiFormat.js';
import { buttonPrimitives, textPrimitives } from '../drawList.js';
import { numberedSections, readButton, readText } from '../menuElements.js';
import { themeWarning } from '../themeWarning.js';
import { basicElements } from './partyScreens.js';
import { gameButtonText } from './quitPopup.js';

/** @typedef {import('../menuElements.js').ThemeContext} ThemeContext */
/** @typedef {import('../drawList.js').Primitive} Primitive */

/** Types de liste du détail (TStatType) : meilleurs scores, chanteurs, chansons, artistes. */
export const STAT_TYPES = /** @type {const} */ (['scores', 'singers', 'songs', 'bands']);

/** Clés de langue de chaque type (UThemes.pas, bloc StatDetail). */
const TYPE_KEYS = Object.freeze(['SCORES', 'SINGERS', 'SONGS', 'BANDS']);

/**
 * Type de liste montré par le détail (choix d'aperçu `stat`) : 0 à 3, sinon 0.
 * @param {unknown} value
 * @returns {number}
 */
export function statType(value) {
  const index = Number(value);
  return Number.isInteger(index) && index >= 0 && index < STAT_TYPES.length ? index : 0;
}

// ─── Données d'exemple ─────────────────────────────────────────────────────────────────────

/** Date de la dernière remise à zéro des statistiques (jour, mois, année). */
const RESET_DATE = Object.freeze([1, 1, 2026]);
/** Chansons d'exemple [artiste, titre], de la plus chantée à la moins chantée. */
const SAMPLE_SONGS = Object.freeze([
  ['Queen', 'Bohemian Rhapsody'],
  ['ABBA', 'Dancing Queen'],
  ['Daft Punk', 'Get Lucky'],
  ['Indochine', "L'aventurier"],
  ['Céline Dion', "Pour que tu m'aimes encore"],
  ['The Beatles', 'Hey Jude'],
  ['Adele', 'Rolling in the Deep'],
  ['Stromae', 'Alors on danse'],
  ['Michael Jackson', 'Billie Jean'],
  ['Édith Piaf', 'La vie en rose'],
]);
/** Chanteurs d'exemple. */
const SAMPLE_SINGERS = Object.freeze([
  'Marc',
  'Anna',
  'Léa',
  'Tom',
  'Julie',
  'Hugo',
  'Emma',
  'Lucas',
  'Chloé',
  'Noah',
]);
/** Entrées par type (page 1 sur 3 avec les 10 lignes de Modern). */
const SAMPLE_ENTRIES = 27;
/** Niveau des meilleurs scores d'exemple : Moyen (Theme.ILevel[1]). */
const SAMPLE_LEVEL = 'SING_MEDIUM';

/**
 * Valeurs d'une ligne de la liste (arguments de STAT_FORMAT_<TYPE>, TScreenStatDetail.SetPage).
 * @param {number} type
 * @param {number} row  0 à 9.
 * @param {(key: string) => string} translate
 * @returns {(string | number)[]}
 */
function sampleRow(type, row, translate) {
  const [artist, title] = SAMPLE_SONGS[row % SAMPLE_SONGS.length];
  switch (type) {
    case 0: {
      // [chanteur, score, niveau, artiste, titre, date] ; date formatée par STAT_FORMAT_DATE.
      const date = formatDelphi(translate('STAT_FORMAT_DATE'), [14 - row, 3, 2026]);
      const singer = SAMPLE_SINGERS[row % SAMPLE_SINGERS.length];
      return [singer, 9870 - row * 180, translate(SAMPLE_LEVEL), artist, title, date];
    }
    case 1: {
      // Meilleurs chanteurs : Anna d'abord (moyenne 7420), comme dans la présentation.
      const singer = SAMPLE_SINGERS[(row + 1) % SAMPLE_SINGERS.length];
      return [singer, 7420 - row * 150];
    }
    case 2:
      return [artist, title, 42 - row * 3];
    default:
      return [artist, 57 - row * 4];
  }
}

// ─── Boutons ───────────────────────────────────────────────────────────────────────────────

/**
 * Bouton tel que l'ajoute l'écran : sans texte dans le thème, le jeu en ajoute un
 * (AddButtonText(14, 20, …), voir gameButtonText).
 * @param {ThemeContext} context
 * @param {string} section
 * @param {string} fallback  Texte déjà traduit.
 * @param {boolean} isSelected
 * @returns {Primitive[]}
 */
function statButton(context, section, fallback, isSelected) {
  if (context.resolver.sectionList(section).length === 0) return [];
  const button = readButton(context, section);
  const texts = button.texts.length === 0 ? [gameButtonText(section, fallback)] : button.texts;
  return buttonPrimitives({ ...button, texts }, isSelected);
}

/**
 * Texte ajouté par le code, au contenu imposé ; rien si la section est absente.
 * @param {ThemeContext} context
 * @param {string} section
 * @param {string} text
 * @returns {Primitive[]}
 */
function codeText(context, section, text) {
  return context.resolver.sectionList(section).length === 0
    ? []
    : textPrimitives(readText(context, section, text));
}

// ─── Accueil ───────────────────────────────────────────────────────────────────────────────

/**
 * Accueil des statistiques : présentation (SetOverview) et 5 boutons, Scores sélectionné.
 * @param {ThemeContext} context
 * @returns {Primitive[]}
 */
export function buildStatMainScene(context) {
  const t = context.translate;
  const { statics, texts } = basicElements(context, 'StatMain');
  const [mostArtist, mostTitle] = SAMPLE_SONGS[0];
  // Trois morceaux joints par « \n \n » (sauts de ligne de TText).
  const overview = [
    formatDelphi(t('STAT_OVERVIEW_INTRO'), [t('US_VERSION'), ...RESET_DATE]),
    formatDelphi(t('STAT_OVERVIEW_SONG'), [1250, 412, 838, 300, mostArtist, mostTitle]),
    formatDelphi(t('STAT_OVERVIEW_PLAYER'), [6, 'Anna', 7420, 'Marc', 9870]),
  ].join('\\n \\n');
  const buttons = [
    ...TYPE_KEYS.map((key) => ({
      section: `StatMainButton${key[0]}${key.slice(1).toLowerCase()}`,
      text: t(`STAT_DESC_${key}`),
    })),
    // Retour : description « Retour » des options (OPTIONS_DESC_INDEX_BACK).
    { section: 'StatMainButtonExit', text: t('SING_OPTIONS_EXIT') },
  ];
  return [
    ...statics,
    ...codeText(context, 'StatMainTextOverview', overview),
    ...texts,
    ...buttons.flatMap(({ section, text }, index) =>
      statButton(context, section, text, index === 0),
    ),
  ];
}

// ─── Détail ────────────────────────────────────────────────────────────────────────────────

/**
 * Détail des statistiques, page 1 du type choisi (`context.stat`, non inversé) ; Page suivante
 * sélectionné.
 * @param {ThemeContext} context
 * @returns {Primitive[]}
 */
export function buildStatDetailScene(context) {
  const t = context.translate;
  const type = statType(context.stat);
  const key = TYPE_KEYS[type];
  const { statics, texts } = basicElements(context, 'StatDetail');
  const rows = numberedSections(context.resolver, 'StatDetailTextList');
  const count = rows.length;
  const pages = count === 0 ? 0 : Math.ceil(SAMPLE_ENTRIES / count);
  // Entrées sur cette page : SAMPLE_ENTRIES mod Count sur la dernière, sinon Count.
  const perPage = pages === 1 ? SAMPLE_ENTRIES % count || count : count;
  const list = rows.flatMap((section, row) =>
    codeText(context, section, formatDelphi(t(`STAT_FORMAT_${key}`), sampleRow(type, row, t))),
  );
  const buttons = [
    { section: 'StatDetailButtonNext', text: t('STAT_NEXT') },
    { section: 'StatDetailButtonPrev', text: t('STAT_PREV') },
    { section: 'StatDetailButtonReverse', text: t('STAT_REVERSE') },
    // Le jeu donne au bouton Retour la description « Réseau » (OPTIONS_DESC_INDEX_NETWORK).
    { section: 'StatDetailButtonExit', text: t('SING_OPTIONS_NETWORK_DESC') },
  ];
  return [
    ...statics,
    ...list,
    ...codeText(context, 'StatDetailTextDescription', t(`STAT_DESC_${key}`)),
    ...(count === 0
      ? []
      : codeText(
          context,
          'StatDetailTextPage',
          formatDelphi(t('STAT_PAGE'), [1, pages, perPage, SAMPLE_ENTRIES]),
        )),
    ...texts,
    ...buttons.flatMap(({ section, text }, index) =>
      statButton(context, section, text, index === 0),
    ),
  ];
}

/**
 * Thème qui a l'écran Détail mais aucune ligne de liste (`[StatDetailTextList1]`) : le jeu
 * divise par zéro à l'ouverture de l'écran (TotEntrys / Count).
 * @param {ThemeContext} context
 * @returns {import('../themeWarning.js').ThemeWarning[]}
 */
export function statDetailWarnings(context) {
  const { resolver } = context;
  const hasScreen = ['StatDetailButtonNext', 'StatDetailTextDescription'].some(
    (section) => resolver.sectionList(section).length > 0,
  );
  if (!hasScreen || numberedSections(resolver, 'StatDetailTextList').length > 0) return [];
  return [
    themeWarning(
      'EMPTY_STAT_LIST',
      'No [StatDetailTextList1] section: the game crashes when the statistics detail opens',
    ),
  ];
}
