// @ts-check
/**
 * Écrans du Jukebox, à l'ouverture :
 * - choix de la playlist (UScreenJukeboxPlaylist.pas), dans l'ordre de TMenu.DrawFG ;
 * - lecture, liste des chansons ouverte (UScreenJukebox.pas : Draw, DrawPlaylist ; UDraw.pas :
 *   SingDrawJukebox, SingDrawJukeboxTimeBar). Draw n'appelle pas TMenu.Draw : seuls les
 *   éléments de DrawPlaylist sont dessinés, dans son ordre ; les sections JukeboxStatic<n> et
 *   JukeboxText<n> sont chargées mais jamais dessinées. Menu de la chanson, options et bloc
 *   « chanson en cours » (visibles seulement liste fermée) ne sont pas montrés.
 * @module parsers/screens/jukeboxScreens
 */
import {
  buttonPrimitives,
  selectSlidePrimitives,
  staticPrimitives,
  textPrimitives,
} from '../drawList.js';
import { readButton, readSelectSlide, readStatic, readText } from '../menuElements.js';
import { basicElements } from './partyScreens.js';
import { sampleLyricPrimitives } from './singScreen.js';

/** @typedef {import('../menuElements.js').ThemeContext} ThemeContext */
/** @typedef {import('../drawList.js').Primitive} Primitive */

// ─── Choix de la playlist ──────────────────────────────────────────────────────────────────

/** Choix de la première liste (IPlaylist) : Toutes les chansons, Catégorie, Playlist, Manuel. */
const PLAYLIST_MODES = 4;

/**
 * Liste de choix avec ses flèches imposées par le code (showArrows := true).
 * @param {ThemeContext} context
 * @param {string} section
 * @param {{ option: string, count: number, isSelected: boolean }} state
 * @returns {Primitive[]}
 */
function arrowSlide(context, section, { option, count, isSelected }) {
  if (context.resolver.sectionList(section).length === 0) return [];
  return selectSlidePrimitives(
    { ...readSelectSlide(context, section), showArrows: true },
    { isSelected, option, hasPrevious: false, hasNext: count > 1 },
  );
}

/**
 * Choix de la playlist : « Toutes les chansons » (sélectionnée, Interaction 0), puis « --- ».
 * @param {ThemeContext} context
 * @returns {Primitive[]}
 */
export function buildJukeboxPlaylistScene(context) {
  const { statics, texts } = basicElements(context, 'JukeboxPlaylist');
  return [
    ...statics,
    ...texts,
    ...arrowSlide(context, 'JukeboxPlaylistSelectPlayList', {
      option: context.translate('PARTY_PLAYLIST_ALL'),
      count: PLAYLIST_MODES,
      isSelected: true,
    }),
    // Seconde liste : « --- » pour Toutes les chansons (texte non traduit).
    ...arrowSlide(context, 'JukeboxPlaylistSelectPlayList2', {
      option: '---',
      count: 1,
      isSelected: false,
    }),
  ];
}

// ─── Lecture ───────────────────────────────────────────────────────────────────────────────

/** Barres des paroles du Jukebox : fixées dans UThemes.pas (LyricBarJukebox), pas dans le thème. */
export const JUKEBOX_LYRIC_BARS = Object.freeze({
  upper: Object.freeze({ x: 40, y: 490, w: 720, h: 52 }),
  lower: Object.freeze({ x: 40, y: 540, w: 720, h: 52 }),
});

/** Lignes de la liste (DrawPlaylist : I = 0 à 9). */
const LIST_ROWS = 10;
/** Chansons d'exemple, triées par artiste (Ini.Sorting par défaut) ; les 10 premières. */
const SAMPLE_SONGS = Object.freeze([
  ['ABBA', 'Dancing Queen'],
  ['Adele', 'Rolling in the Deep'],
  ['Céline Dion', "Pour que tu m'aimes encore"],
  ['Daft Punk', 'Get Lucky'],
  ['Indochine', "L'aventurier"],
  ['Michael Jackson', 'Billie Jean'],
  ['Queen', 'Bohemian Rhapsody'],
  ['Stromae', 'Alors on danse'],
  ['The Beatles', 'Hey Jude'],
  ['U2', 'One'],
]);
/** Nombre de chansons de la playlist d'exemple (compteur « 1/25 »). */
const SAMPLE_SONG_COUNT = 25;
/** Avancement dans la chanson en cours. */
const SAMPLE_PROGRESS = 0.4;
/** Pochette de la liste : alpha 0,7 (RefreshCover). */
const LIST_COVER_ALPHA = 0.7;
/** Écran virtuel d'USDX. */
const SCREEN = Object.freeze({ w: 800, h: 600 });

/**
 * Zone réglable en position et en taille seulement (editable « area ») : pochette
 * (ThemeLoadPosition) ou rectangle de la barre de temps.
 * @param {ThemeContext} context
 * @param {string} section
 * @param {{ texture: string, alpha: number }} look  Texture vide : rien de dessiné.
 * @returns {Primitive[]}
 */
function areaPrimitives(context, section, { texture, alpha }) {
  if (context.resolver.sectionList(section).length === 0) return [];
  const read = readStatic(context, section);
  return staticPrimitives({
    ...read,
    texture: texture || 'SongCover',
    type: 'plain',
    color: [1, 1, 1],
    alpha,
    reflection: false,
  }).map((primitive) => ({
    ...primitive,
    texture,
    ...(primitive.editable
      ? { editable: { ...primitive.editable, kind: /** @type {const} */ ('area') } }
      : {}),
  }));
}

/**
 * Bouton de la liste, jamais sélectionné (Selectable := false) ; `first` remplace son premier
 * texte quand le code l'impose.
 * @param {ThemeContext} context
 * @param {string} section
 * @param {string} [first]
 * @returns {Primitive[]}
 */
function listButton(context, section, first) {
  if (context.resolver.sectionList(section).length === 0) return [];
  const button = readButton(context, section);
  const texts = oneLine(button.texts).map((text, index) =>
    index === 0 && first !== undefined ? { ...text, text: first } : text,
  );
  return buttonPrimitives({ ...button, texts }, false);
}

/**
 * Textes d'un bouton : AddButtonText ne leur donne ni W ni H (UMenu.pas), ils restent sur une
 * ligne quoi que dise le thème.
 * @param {import('../menuElements.js').ThemeText[]} texts
 * @returns {import('../menuElements.js').ThemeText[]}
 */
function oneLine(texts) {
  return texts.map((text) => ({ ...text, w: 0, h: 0 }));
}

/**
 * Les 10 lignes de la liste : une seule section, décalée de H à chaque ligne. Text1 =
 * « Artiste - Titre », Text2 vide ; textes blancs (la ligne de la chanson en cours n'a la
 * couleur Color que si elle n'est pas sélectionnée : ici elle l'est). L'éditeur garde le Y du
 * thème et les liens vers les textes sur chaque ligne (description de la 1re) ; seuls les
 * textes de la 1re ligne sont modifiables.
 * @param {ThemeContext} context
 * @returns {Primitive[]}
 */
function rowPrimitives(context) {
  const section = 'JukeboxSongDescription';
  if (context.resolver.sectionList(section).length === 0) return [];
  const button = readButton(context, section);
  const rows = Array.from({ length: LIST_ROWS }, (_, row) => {
    const [artist, title] = SAMPLE_SONGS[row];
    const texts = oneLine(button.texts).map((text, index) => ({
      ...text,
      text: index === 0 ? `${artist} - ${title}` : '',
      color: /** @type {[number, number, number]} */ ([1, 1, 1]),
      section: row === 0 ? text.section : null,
    }));
    return buttonPrimitives({ ...button, y: button.y + button.h * row, texts }, row === 0);
  });
  // Description de la 1re ligne (dessinée au Y du thème, avec ses textes) : l'éditeur garde la
  // dernière vue pour une section, elle doit donc être la même sur toutes les lignes.
  const first = rows[0].find((primitive) => primitive.kind === 'image' && primitive.editable);
  const editable = first?.kind === 'image' ? first.editable : undefined;
  return rows
    .flat()
    .map((primitive) =>
      primitive.kind === 'image' && primitive.editable && editable
        ? { ...primitive, editable }
        : primitive,
    );
}

/**
 * Barre d'avancement (SingDrawJukeboxTimeBar) : à la place de JukeboxTimeProgress, largeur ×
 * avancement, couleur de JukeboxSongMenuTimeProgress. Le rectangle JukeboxTimeProgress lui-même
 * n'est pas visible : seule sa zone est réglable (dessinée à sa place dans DrawPlaylist). La
 * barre vient après toute la liste (TScreenJukebox.Draw), donc par-dessus son fond.
 * @param {ThemeContext} context
 * @returns {Primitive[]}
 */
function progressBarPrimitives(context) {
  if (context.resolver.sectionList('JukeboxTimeProgress').length === 0) return [];
  const area = readStatic(context, 'JukeboxTimeProgress');
  const { color } = readStatic(context, 'JukeboxSongMenuTimeProgress');
  return [
    {
      kind: 'rect',
      x: area.x,
      y: area.y,
      w: area.w * SAMPLE_PROGRESS,
      h: area.h,
      color,
      alpha: 1,
    },
  ];
}

/**
 * Lecture du Jukebox, liste des chansons ouverte : fond, paroles, puis la liste (DrawPlaylist)
 * et la barre d'avancement ; la 1re ligne est sélectionnée (Interaction 0).
 * @param {ThemeContext} context
 * @returns {Primitive[]}
 */
export function buildJukeboxScene(context) {
  const statics = (/** @type {string} */ section) =>
    context.resolver.sectionList(section).length === 0
      ? []
      : staticPrimitives(readStatic(context, section));
  const text = (/** @type {string} */ section, /** @type {string} */ override = undefined) =>
    context.resolver.sectionList(section).length === 0
      ? []
      : textPrimitives(readText(context, section, override));
  // Fond : celui de la chanson ou sa vidéo, jamais le thème (pas de ThemeLoadBasic pour
  // Jukebox) ; l'aperçu n'a pas de chanson : écran noir.
  return [
    {
      kind: 'rect',
      x: 0,
      y: 0,
      w: SCREEN.w,
      h: SCREEN.h,
      color: [0, 0, 0],
      alpha: 1,
    },
    ...sampleLyricPrimitives(JUKEBOX_LYRIC_BARS.upper, JUKEBOX_LYRIC_BARS.lower),
    ...statics('JukeboxTimeBackground'),
    ...areaPrimitives(context, 'JukeboxTimeProgress', { texture: '', alpha: 0 }),
    ...statics('JukeboxSongListBackground'),
    ...areaPrimitives(context, 'JukeboxSongCover', {
      texture: 'SongCover',
      alpha: LIST_COVER_ALPHA,
    }),
    // Texte du temps : section commentée dans UThemes.pas, jamais dessiné.
    ...listButton(context, 'JukeboxSongListUp'),
    ...listButton(context, 'JukeboxSongListDown'),
    ...text('JukeboxListText'),
    ...text('JukeboxCountText', `1/${SAMPLE_SONG_COUNT}`),
    // Recherche : champ de saisie vide ; Tri : libellé du tri par artiste.
    ...listButton(context, 'JukeboxFind', ''),
    ...listButton(context, 'JukeboxSort', context.translate('OPTION_VALUE_ARTIST')),
    ...listButton(context, 'JukeboxRepeat'),
    ...listButton(context, 'JukeboxRandom'),
    ...listButton(context, 'JukeboxLyric'),
    ...listButton(context, 'JukeboxSongListClose'),
    ...listButton(context, 'JukeboxOptions'),
    ...listButton(context, 'JukeboxSongListFixPin'),
    ...listButton(context, 'JukeboxPlayPause'),
    ...rowPrimitives(context),
    ...progressBarPrimitives(context),
  ];
}
