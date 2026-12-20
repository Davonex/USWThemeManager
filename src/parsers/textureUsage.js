// @ts-check
/**
 * Qui utilise quelle texture d'un skin, et sur quel écran : sert à dire si une image
 * manquante est grave (« À corriger ») ou non (« Sans effet »).
 * - Le thème demande une texture par son nom, dans les clés Tex, TexSBG, FadeTex, DTex…
 *   (TMenu.AddStatic / AddButton / AddSelectSlide, UMenu.pas), en suivant « Inherits ».
 * - Quelques textures sont chargées directement par le code du jeu (UGraphic.pas et
 *   quelques écrans) : elles sont listées ici.
 * - Le jeu compare les noms en respectant la casse (TSkin.GetTextureFileName, USkins.pas).
 * @module parsers/textureUsage
 */
import { sectionEntries } from './iniFile.js';
import { createSectionResolver, readInherited } from './sectionResolver.js';
import { textureFile } from './skinFile.js';

/**
 * Écran d'USDX (« all » : tous les écrans ; « other » : section au préfixe inconnu).
 * @typedef {'all' | 'loading' | 'main' | 'name' | 'songSelection' | 'sing' | 'score' |
 *   'highScores' | 'options' | 'optionsSub' | 'stats' | 'about' | 'jukebox' |
 *   'jukeboxPlaylist' | 'editor' | 'party' | 'partyTournament' | 'popupCheck' | 'popupError' |
 *   'popupSearch' | 'popupSongMenu' | 'popupPause' | 'popupHelp' | 'popupInsertUser' |
 *   'popupSendScore' | 'popupScoreDownload' | 'other'} ScreenKey
 */

/**
 * @typedef {object} TextureUse
 * @property {ScreenKey} screen
 * @property {string | null} section  Section du thème ; null : chargée par le code du jeu.
 */

/** @typedef {'fix' | 'harmless'} ImageVerdict */

/**
 * @typedef {object} ImageCheckItem
 * @property {string} texture  Nom de la texture.
 * @property {string | null} file  Fichier du skin ; null : demandée mais absente du skin.
 * @property {ImageVerdict} verdict
 * @property {TextureUse[]} uses
 */

/** @type {readonly ScreenKey[]} */
export const SCREEN_KEYS = Object.freeze([
  'all',
  'loading',
  'main',
  'name',
  'songSelection',
  'sing',
  'score',
  'highScores',
  'options',
  'optionsSub',
  'stats',
  'about',
  'jukebox',
  'jukeboxPlaylist',
  'editor',
  'party',
  'partyTournament',
  'popupCheck',
  'popupError',
  'popupSearch',
  'popupSongMenu',
  'popupPause',
  'popupHelp',
  'popupInsertUser',
  'popupSendScore',
  'popupScoreDownload',
  'other',
]);

/**
 * Début des noms de sections → écran (PLAN.md § 8 septies, UThemes.pas). Le préfixe le plus
 * long l'emporte (« SongJumpto » avant « Song »). « Default… » : sections communes, lues
 * seulement à travers « Inherits » (null).
 * @type {ReadonlyArray<[string, ScreenKey | null]>}
 */
const SECTION_PREFIXES = [
  ['Loading', 'loading'],
  ['Main', 'main'],
  ['Name', 'name'],
  ['SongJumpto', 'popupSearch'],
  ['SongMenu', 'popupSongMenu'],
  ['Song', 'songSelection'],
  ['Sing', 'sing'],
  ['ScoreDownloadPopup', 'popupScoreDownload'],
  ['Score', 'score'],
  ['HighScores', 'highScores'],
  ['OptionsSub', 'optionsSub'],
  ['OptionsNetworkLegend', 'optionsSub'],
  ['Options', 'options'],
  ['StatMain', 'stats'],
  ['StatDetail', 'stats'],
  ['AboutMain', 'about'],
  ['JukeboxPlaylist', 'jukeboxPlaylist'],
  ['Jukebox', 'jukebox'],
  ['Edit', 'editor'],
  ['PartyTournament', 'partyTournament'],
  ['Party', 'party'],
  ['CheckPopup', 'popupCheck'],
  ['ErrorPopup', 'popupError'],
  ['PausePopUp', 'popupPause'],
  ['HelpPopup', 'popupHelp'],
  ['InsertUserPopup', 'popupInsertUser'],
  ['SendScorePopup', 'popupSendScore'],
  ['Default', null],
];

/**
 * Sections dont le jeu remplace l'image du thème par son code : leur « Tex » n'est qu'une
 * valeur de remplissage, jamais cherchée dans le skin. UScreenEditSub.OnShow : le fond de
 * l'éditeur devient l'image de fond de la chanson (Tex_PrevBackground).
 */
const CODE_REPLACED_SECTIONS = new Set(['editsubbackgroundimage']);

/** Clés qui désignent une texture : Tex, TexSBG, FadeTex, DTex, FirstTexture… (pas Text). */
const TEXTURE_KEY = /(?:tex|texsbg|texture)$/i;

/** Les 9 morceaux de note du chant (UGraphic.LoadSingScreenTextures). */
const NOTE_PIECES = ['Gray', 'NotePlain', 'NoteBG'].flatMap((kind) =>
  ['Left', 'Mid', 'Right'].map((side) => `${kind}${side}`),
);
const range = (/** @type {number} */ from, /** @type {number} */ to) =>
  Array.from({ length: to - from + 1 }, (_, index) => from + index);

/**
 * Textures chargées par le code d'USDX (relevé du 2026-12-12 : UGraphic.pas, ULyrics.pas,
 * UScreenScore.pas, UScreenSong.pas, UScreenJukebox.pas, UScreenName.pas, UScreenPopup.pas,
 * UScreenOptionsJukebox.pas ; vérifié le 2026-12-20 : ce sont exactement les 44 noms
 * littéraux de `GetTextureFileName` du dépôt USDX), avec les écrans qui les affichent.
 * Une image nommée seulement par une autre texture du skin (ex. `LyricIcon_P1` de Deluxe)
 * n'est donc jamais chargée.
 * @type {ReadonlyArray<[string[], ScreenKey[]]>}
 */
const CODE_TEXTURES = [
  [['Cursor', 'Cursor_Pressed', 'Select_ArrowLeft', 'Select_ArrowRight'], ['all']],
  [
    [
      'NotePerfectStar',
      'NoteStar',
      'Ball',
      'LyricHelpBar',
      'TimeBar',
      'SingBarBack',
      'SingBarBar',
      'SingBarFront',
      'LineBonusBack',
      ...NOTE_PIECES,
      ...NOTE_PIECES.map((piece) => `${piece}Rap`),
      'ScoreBG',
    ],
    ['sing'],
  ],
  [
    [
      ...range(0, 7).map((rating) => `Rating_${rating}`),
      ...['Dark', 'Light', 'Lightest'].flatMap((level) => [
        `ScoreLevel_${level}`,
        `ScoreLevel_${level}_Round`,
      ]),
    ],
    ['score'],
  ],
  [['SongCover'], ['songSelection', 'jukebox']],
  [['JukeboxTimeBar'], ['jukebox']],
  [range(1, 6).map((player) => `NoAvatar_P${player}`), ['name', 'score']],
  [['ProgressBar'], ['popupScoreDownload']],
  [['Picker'], ['optionsSub']],
];

/**
 * Écran d'une section d'après le début de son nom (casse ignorée).
 * @param {string} section
 * @returns {ScreenKey | null}  null : section commune « Default… » ; « other » : inconnue.
 */
export function screenOfSection(section) {
  const name = section.toLowerCase();
  let best = /** @type {[string, ScreenKey | null] | null} */ (null);
  for (const entry of SECTION_PREFIXES) {
    if (name.startsWith(entry[0].toLowerCase()) && entry[0].length > (best?.[0].length ?? 0)) {
      best = entry;
    }
  }
  return best ? best[1] : 'other';
}

/**
 * Ajoute un usage sous un nom de texture, sans doublon.
 * @param {Map<string, TextureUse[]>} uses
 * @param {string} texture
 * @param {TextureUse} use
 */
function addUse(uses, texture, use) {
  const list = uses.get(texture) ?? [];
  if (!list.some((other) => other.screen === use.screen && other.section === use.section)) {
    list.push(use);
  }
  uses.set(texture, list);
}

/**
 * Usages de chaque texture : sections du thème (puis de son BaseTheme) qui la demandent,
 * avec l'héritage, puis textures chargées par le code du jeu.
 * @param {import('./iniFile.js').IniFile} themeIni
 * @param {import('./iniFile.js').IniFile | null} baseIni
 * @returns {Map<string, TextureUse[]>}  Nom de texture (casse respectée) → usages.
 */
export function textureUses(themeIni, baseIni) {
  const resolver = createSectionResolver(themeIni, baseIni);
  /** @type {Map<string, TextureUse[]>} */
  const uses = new Map();
  // Sections du thème dans l'ordre du fichier, puis celles de la base qu'il ne redéfinit pas.
  const names = [...themeIni.sections.values()].map((section) => section.name);
  for (const section of baseIni?.sections.values() ?? []) {
    if (!themeIni.sections.has(section.name.toLowerCase())) names.push(section.name);
  }

  for (const name of names) {
    const screen = screenOfSection(name);
    if (screen === null || CODE_REPLACED_SECTIONS.has(name.toLowerCase())) continue;
    const chain = resolver.sectionList(name);
    const keys = new Set(
      chain.flatMap((ref) =>
        sectionEntries(ref.ini, ref.name)
          .filter(({ key }) => TEXTURE_KEY.test(key))
          .map(({ key }) => key.toLowerCase()),
      ),
    );
    for (const key of keys) {
      const texture = readInherited(chain, key);
      if (texture !== '') addUse(uses, texture, { screen, section: name });
    }
  }

  for (const [textures, screens] of CODE_TEXTURES) {
    for (const texture of textures) {
      for (const screen of screens) addUse(uses, texture, { screen, section: null });
    }
  }
  return uses;
}

/**
 * Verdict d'une image désignée par un ou plusieurs noms de texture : « À corriger » dès
 * qu'un de ces noms est utilisé.
 * @param {string[]} textures
 * @param {Map<string, TextureUse[]>} uses
 * @returns {{ verdict: ImageVerdict, uses: TextureUse[] }}
 */
export function verdictFor(textures, uses) {
  /** @type {Map<string, TextureUse[]>} */
  const merged = new Map();
  for (const texture of textures) {
    for (const use of uses.get(texture) ?? []) addUse(merged, '', use);
  }
  const all = merged.get('') ?? [];
  return { verdict: all.length > 0 ? 'fix' : 'harmless', uses: all };
}

/**
 * Images à signaler pour un skin : fichiers manquants, et textures demandées mais absentes
 * du skin. Triées : « À corriger » d'abord, puis par nom.
 * @param {import('./skinFile.js').SkinFile} skin
 * @param {Map<string, TextureUse[]>} uses
 * @param {ReadonlySet<string>} missingFiles  Fichiers du skin introuvables.
 * @returns {ImageCheckItem[]}
 */
export function checkSkinImages(skin, uses, missingFiles) {
  /** @type {ImageCheckItem[]} */
  const items = [];
  const seen = new Set();
  for (const { name } of skin.textures) {
    if (seen.has(name)) continue;
    seen.add(name);
    // Première valeur d'une clé répétée, comme le jeu (textureFile).
    const file = textureFile(skin, name);
    if (file !== null && missingFiles.has(file)) {
      items.push({ texture: name, file, ...verdictFor([name], uses) });
    }
  }
  for (const [texture, list] of uses) {
    if (textureFile(skin, texture) === null) {
      items.push({ texture, file: null, verdict: 'fix', uses: list });
    }
  }
  return items.sort(
    (a, b) =>
      Number(a.verdict === 'harmless') - Number(b.verdict === 'harmless') ||
      a.texture.localeCompare(b.texture, 'en'),
  );
}
