// @ts-check
/**
 * Données d'aperçu d'un thème : palette de couleurs et fond de chaque écran, pour un
 * thème, un skin et une teinte donnés.
 * @module services/previewService
 */
import { stat } from 'node:fs/promises';
import path from 'node:path';
import { colorSignature } from '../parsers/colorSet.js';
import { buildColorTable, toBytes } from '../parsers/colorTable.js';
import { strayFadeWarnings } from '../parsers/drawList.js';
import { hiddenPrimitives, revealingResolver } from '../parsers/hiddenElements.js';
import { parseIni, sectionEntries } from '../parsers/iniFile.js';
import {
  hasThemeBackground,
  readScreenBackground,
  SCREEN_SECTIONS,
} from '../parsers/screenBackground.js';
import { buildAboutScene } from '../parsers/screens/aboutScreen.js';
import { buildErrorPopupScene, ERROR_DIALOG_SECTION } from '../parsers/screens/errorPopup.js';
import { buildHelpPopupScene } from '../parsers/screens/helpPopup.js';
import { buildJukeboxPlaylistScene, buildJukeboxScene } from '../parsers/screens/jukeboxScreens.js';
import { buildLoadingScene } from '../parsers/screens/loadingScreen.js';
import {
  buildMainScene,
  buttonGroupWarnings,
  HIDDEN_GROUP_X,
  mainButtons,
  mainGroups,
} from '../parsers/screens/mainScreen.js';
import { buildNameScene } from '../parsers/screens/nameScreen.js';
import { buildOptionsScene } from '../parsers/screens/optionsScreen.js';
import {
  buildPartyOptionsScene,
  buildPartyPlayerScene,
  buildPartyRoundsScene,
} from '../parsers/screens/partyScreens.js';
import { buildPausePopupScene } from '../parsers/screens/pausePopup.js';
import { buildQuitPopupScene, dialogTexture } from '../parsers/screens/quitPopup.js';
import { buildScoreScene, RATING_LEVELS } from '../parsers/screens/scoreScreen.js';
import { buildSearchPopupScene, SEARCH_DIALOG_SECTION } from '../parsers/screens/searchPopup.js';
import { buildSingScene } from '../parsers/screens/singScreen.js';
import {
  buildSongMenuModeScene,
  SONG_MENU_DIALOG_SECTION,
  SONG_MENU_MODES,
} from '../parsers/screens/songMenuPopup.js';
import { buildSongScene } from '../parsers/screens/songScreen.js';
import {
  buildStatDetailScene,
  buildStatMainScene,
  statDetailWarnings,
} from '../parsers/screens/statScreens.js';
import {
  buildTournamentOptionsScene,
  buildTournamentPlayerScene,
  buildTournamentRoundsScene,
  buildTournamentWinScene,
} from '../parsers/screens/tournamentScreens.js';
import {
  createSectionResolver,
  readInherited,
  readInheritedInteger,
} from '../parsers/sectionResolver.js';
import { parseSkin, SKIN_COLOR_NAMES, textureFile } from '../parsers/skinFile.js';
import { applyEdits } from '../parsers/themeEdits.js';
import { themeWarning } from '../parsers/themeWarning.js';

/** Fonds vidéo : non dessinables dans un aperçu fixe. */
const VIDEO_EXTENSIONS = new Set(['.mov', '.mp4', '.avi', '.mkv', '.webm', '.mpg', '.mpeg']);
/** Couleurs calculées à partir de la teinte choisie (sélecteur « Couleur »). */
const PALETTE_NAMES = Object.freeze(['ColorDark', 'ColorLight', 'ColorLightest']);

/** Écrans dessinés élément par élément. */
const SCENE_BUILDERS = Object.freeze({
  loading: buildLoadingScene,
  // Groupe de boutons montré ouvert : seulement sur cet écran (pas sous « Quitter »).
  main: (/** @type {import('../parsers/menuElements.js').ThemeContext} */ context) =>
    buildMainScene(context, /** @type {number} */ (context.group ?? 0), context.button),
  name: buildNameScene,
  partyOptions: buildPartyOptionsScene,
  partyPlayer: buildPartyPlayerScene,
  partyRounds: buildPartyRoundsScene,
  tournamentPlayer: buildTournamentPlayerScene,
  tournamentOptions: buildTournamentOptionsScene,
  tournamentRounds: buildTournamentRoundsScene,
  tournamentWin: buildTournamentWinScene,
  options: buildOptionsScene,
  about: buildAboutScene,
  statMain: buildStatMainScene,
  statDetail: buildStatDetailScene,
  jukeboxPlaylist: buildJukeboxPlaylistScene,
  jukebox: buildJukeboxScene,
  quit: buildQuitPopupScene,
  help: buildHelpPopupScene,
  song: buildSongScene,
  sing: buildSingScene,
  score: buildScoreScene,
  search: buildSearchPopupScene,
  error: buildErrorPopupScene,
  pause: buildPausePopupScene,
  // Menu de la chanson : un écran par mode (songMenu, playlist, songMenuMain…).
  ...Object.fromEntries(
    Object.keys(SONG_MENU_MODES).map((screen) => [
      screen,
      (/** @type {import('../parsers/menuElements.js').ThemeContext} */ context) =>
        buildSongMenuModeScene(
          context,
          /** @type {import('../parsers/screens/songMenuPopup.js').SongMenuScreen} */ (screen),
        ),
    ]),
  ),
});

/**
 * Bouton ou image fixe pour l'éditeur : fichier de son image dans le skin, et pour chaque
 * texte (boutons) la valeur de `Text` à remettre si on le réaffiche (celle du thème enregistré
 * ou de son BaseTheme), et `inherited` : le texte que donnerait un `Text =` vide (le jeu prend
 * la première valeur non vide de la chaîne `Inherits`) ; non vide, masquer ce texte coupe
 * aussi l'héritage. `inherits` : section parente actuelle ; `restoreInherits` : celle à
 * remettre en le réaffichant.
 * @typedef {Omit<import('../parsers/drawList.js').EditableImage, 'texts'> & {
 *   file: string | null, texts: { section: string, textId: string, enabled: boolean,
 *     restore: string, inherited: string, inherits: string, restoreInherits: string }[] }
 * } EditablePreview
 */

/**
 * Primitive prête à dessiner ; les images portent l'URL de leur texture (null : image
 * introuvable, seulement pour un bouton, qui reste sélectionnable dans l'éditeur).
 * @typedef {import('../parsers/drawList.js').TextPrimitive
 *   | import('../parsers/drawList.js').RectPrimitive
 *   | (Omit<import('../parsers/drawList.js').ImagePrimitive, 'editable'> & {
 *     url: string | null, editable?: EditablePreview })} ScenePrimitive
 */

/**
 * @typedef {object} ScreenPreview
 * @property {string | null} texture  Nom de texture du fond.
 * @property {string | null} file     Fichier du fond tel qu'écrit dans le skin.
 * @property {{ texture: string, file: string | null,
 *   usedBy: 'question' | 'search' | 'songMenu' } | null} [dialog]
 *   Fenêtre (« Quitter », « Recherche », « Erreur », menu de la chanson) : fond de la fenêtre
 *   (texture du skin, fichier).
 * @property {string | null} url      URL de l'image, null si elle n'est pas dessinable.
 * @property {[number, number, number]} tint
 * @property {number} alpha
 * @property {boolean} [songBackground]  Fond pris dans la chanson (lecture du Jukebox), jamais
 *   dans le thème : rien à choisir.
 * @property {ScenePrimitive[] | null} elements  null : écran pas encore dessiné en détail.
 * @property {GroupPreview[]} [groups]  Menu principal : groupes de boutons (« Outils »).
 * @property {import('../parsers/screens/mainScreen.js').MainButtonChoice[]} [buttons]  Menu
 *   principal : ses boutons, pour la liste « Bouton sélectionné ».
 */

/**
 * Groupe de boutons, avec la position X à remettre quand on ne le masque plus : celle du
 * thème enregistré, sinon celle de son BaseTheme, si elle est dans l'écran ; sinon 0.
 * @typedef {import('../parsers/screens/mainScreen.js').ButtonGroup & { restoreX: number }} GroupPreview
 */

/**
 * @typedef {object} ThemePreview
 * @property {string} theme
 * @property {string} skin
 * @property {string} color  Nom de la teinte (SKIN_COLOR_NAMES).
 * @property {Record<string, [number, number, number]>} palette  Couleurs de la teinte, RVB 0-255.
 * @property {Record<string, [number, number, number]>} themeColors  Couleurs ajoutées par le thème
 *   à celles de son BaseTheme (ex. NA_Principal), RVB 0-255.
 * @property {boolean} usesSkinColor  false : aucun élément dessiné n'utilise la teinte, le
 *   sélecteur « Couleur » est sans effet sur ce thème.
 * @property {Record<string, [number, number, number]>} colors  Toutes les couleurs nommées
 *   utilisables dans un `Color =` (RVB 0-255).
 * @property {Record<string, [number, number, number]>} editableColors  Couleurs de la section
 *   [Colors] du thème (ou de son BaseTheme), modifiables dans l'éditeur.
 * @property {boolean} isWritable  Thème et skin dans le dossier de travail : « Enregistrer » possible.
 * @property {number} version  Date du fichier lu ; renvoyée à l'enregistrement (conflit).
 * @property {number} skinVersion  Idem pour le fichier de skin.
 * @property {Record<import('../parsers/screenBackground.js').ScreenId, ScreenPreview>} screens
 * @property {string[]} scoreRatings  Les 8 notes de l'écran Score, dans la langue du jeu.
 * @property {import('../parsers/themeWarning.js').ThemeWarning[]} warnings
 */

/**
 * @param {string} theme
 * @param {string} skin
 * @param {string} texture
 */
export const textureUrl = (theme, skin, texture) =>
  `/api/themes/${encodeURIComponent(theme)}/skins/${encodeURIComponent(skin)}/textures/${encodeURIComponent(texture)}`;

/**
 * @param {import('./themeLibrary.js').ThemeLibrary} library
 * @param {import('./themeLibrary.js').ThemeEntry} theme
 * @param {import('./themeLibrary.js').SkinEntry} savedSkin  Skin tel qu'enregistré.
 * @param {number} colorIndex  Index dans SKIN_COLOR_NAMES.
 * @param {(id: string) => string} translate  Textes du jeu (fichier de langue).
 * @param {import('../parsers/themeEdits.js').ThemeEdits} [edits]  Modifications non
 *   enregistrées, appliquées au texte du fichier comme le ferait l'enregistrement.
 * @param {import('../parsers/themeEdits.js').ThemeEdits} [skinEdits]  Idem pour le skin
 *   (fonds dans [Textures]).
 * @param {{ rating?: unknown, players?: unknown, group?: unknown, button?: unknown, stat?: unknown, help?: import('../parsers/helpFile.js').HelpEntry | null }} [options]
 *   Écran Score : `rating` = note montrée (0 à 7, sinon la note par défaut), `players` =
 *   nombre de joueurs (1, 2, 3, 4 ou 6, sinon 1). Menu principal : `group` = groupe de
 *   boutons montré ouvert (sinon aucun), `button` = bouton montré sélectionné (prioritaire).
 *   Statistiques : Détail : `stat` = type de liste (0 à 3, sinon 0). Popup Aide : `help` = texte
 *   d'aide.
 * @returns {Promise<ThemePreview>}
 */
export async function buildPreview(
  library,
  theme,
  savedSkin,
  colorIndex,
  translate,
  edits = {},
  skinEdits = {},
  options = {},
) {
  const skin =
    Object.keys(skinEdits).length === 0
      ? savedSkin
      : {
          ...savedSkin,
          skin: parseSkin(parseIni(applyEdits(savedSkin.text, skinEdits, null))),
        };
  const base = theme.header.baseTheme ? library.findTheme(theme.header.baseTheme) : null;
  const themeIni =
    Object.keys(edits).length === 0
      ? theme.ini
      : parseIni(applyEdits(theme.text, edits, base?.ini ?? null));
  const resolver = createSectionResolver(themeIni, base?.ini ?? null);
  const colorTable = buildColorTable(resolver.fileFor('Colors'), colorIndex);
  const warnings = [...theme.warnings, ...colorTable.warnings];
  const textures = createTextureResolver(library, theme, skin, warnings);
  /** @type {Set<string>} */
  const usedColors = new Set();
  const context = {
    resolver,
    colors: colorTable.colors,
    translate,
    usedColors,
    rating: options.rating,
    players: options.players,
    group: options.group,
    button: options.button,
    stat: options.stat,
    help: options.help ?? null,
  };
  // Seconde construction sans rien masquer (Enabled = 0, Visible = 0) : trouve les éléments
  // masqués. Ses propres couleurs, résolveur et avertissements : rien ne change pour l'aperçu.
  const revealContext = {
    ...context,
    resolver: revealingResolver(createSectionResolver(themeIni, base?.ini ?? null)),
    revealHidden: true,
    usedColors: new Set(),
  };
  const hiddenTextures = createTextureResolver(library, theme, skin, []);
  // Textes de bouton masqués (Text vide) : valeur à remettre, lue dans les fichiers enregistrés.
  const savedResolver = createSectionResolver(theme.ini, base?.ini ?? null);
  const baseResolver = base ? createSectionResolver(base.ini, null) : null;
  /** @param {string} section */
  const restoreText = (section) =>
    readInherited(savedResolver.sectionList(section), 'Text') ||
    (baseResolver ? readInherited(baseResolver.sectionList(section), 'Text') : '');
  /**
   * X d'un groupe de boutons à remettre quand on ne le masque plus.
   * @param {string} section
   */
  const restoreGroupX = (section) => {
    const visibleX = [savedResolver, baseResolver].flatMap((source) => {
      const value = source ? readInheritedInteger(source.sectionList(section), 'X', 0) : null;
      return value !== null && value > HIDDEN_GROUP_X ? [value] : [];
    });
    return visibleX[0] ?? 0;
  };
  /**
   * Section parente (`Inherits`) d'un texte de bouton dans les fichiers enregistrés : masquer
   * le texte peut couper l'héritage, réafficher le remet.
   * @param {string} section
   */
  const restoreInherits = (section) =>
    savedResolver.sectionList(section)[1]?.name ??
    baseResolver?.sectionList(section)[1]?.name ??
    '';
  /** @param {import('../parsers/drawList.js').EditableImage} info @returns {EditablePreview} */
  const describeEditable = (info) => ({
    ...info,
    file: textureFile(skin.skin, info.texture),
    texts: info.texts.map((text) => ({
      ...text,
      restore: text.textId || restoreText(text.section),
      inherited: readInherited(resolver.sectionList(text.section).slice(1), 'Text'),
      inherits: resolver.sectionList(text.section)[1]?.name ?? '',
      restoreInherits: restoreInherits(text.section),
    })),
  });

  /** @type {Record<string, [number, number, number]>} */
  const palette = {};
  for (const name of PALETTE_NAMES) {
    const color = colorTable.colors.get(name);
    if (color) palette[name] = toBytes(color);
  }

  const screens = /** @type {ThemePreview['screens']} */ ({});
  for (const screen of /** @type {(keyof typeof SCREEN_SECTIONS)[]} */ (
    Object.keys(SCREEN_SECTIONS)
  )) {
    const background = readScreenBackground(resolver, screen);
    const url = background.texture ? await textures(background.texture) : null;
    const builder = SCENE_BUILDERS[/** @type {keyof typeof SCENE_BUILDERS} */ (screen)];
    // Éléments masqués, ajoutés à la fin (l'éditeur ne les dessine que sur demande).
    const scene = builder ? builder(context) : null;
    const hidden = scene && builder ? hiddenPrimitives(scene, builder(revealContext)) : [];
    if (scene) warnings.push(...strayFadeWarnings(scene));
    const elements = scene
      ? [
          ...(await withUrls(scene, textures, describeEditable)),
          ...(await withUrls(hidden, hiddenTextures, describeEditable)),
        ]
      : null;
    // Nom du fichier tel qu'écrit dans le skin (ex. « [bg-main]2026.jpg », « ../Modern/x.jpg »).
    const file = background.texture ? textureFile(skin.skin, background.texture) : null;
    screens[screen] = {
      ...background,
      file,
      url,
      elements,
      ...(hasThemeBackground(screen) ? {} : { songBackground: true }),
    };
  }
  screens.main.groups = mainGroups(context).map((group) => ({
    ...group,
    restoreX: restoreGroupX(group.section),
  }));
  screens.main.buttons = mainButtons(context);
  // Fond des fenêtres : texture du skin, modifiable comme un fond. Celle de « Erreur » vient
  // de [CheckPopupStatic1] dans Modern : même image que la fenêtre de question.
  /** @type {[keyof typeof SCREEN_SECTIONS, string, 'question' | 'search' | 'songMenu'][]} */
  const dialogs = [
    ['quit', 'CheckPopupStatic1', 'question'],
    ['search', SEARCH_DIALOG_SECTION, 'search'],
    ['error', ERROR_DIALOG_SECTION, 'question'],
    // Tous les modes du menu de la chanson : la même fenêtre.
    ...Object.keys(SONG_MENU_MODES).map(
      (screen) =>
        /** @type {[keyof typeof SCREEN_SECTIONS, string, 'songMenu']} */ ([
          screen,
          SONG_MENU_DIALOG_SECTION,
          'songMenu',
        ]),
    ),
  ];
  for (const [screen, section, usedBy] of dialogs) {
    const texture = dialogTexture(resolver, section);
    screens[screen].dialog = texture
      ? { texture, file: textureFile(skin.skin, texture), usedBy }
      : null;
  }

  return {
    theme: theme.header.name,
    skin: skin.name,
    color: SKIN_COLOR_NAMES[colorIndex],
    palette,
    themeColors: colorSignature(themeIni, base?.ini ?? null).colors,
    usesSkinColor: PALETTE_NAMES.some((name) => usedColors.has(name)),
    colors: Object.fromEntries([...colorTable.colors].map(([name, c]) => [name, toBytes(c)])),
    editableColors: Object.fromEntries(
      sectionEntries(resolver.fileFor('Colors'), 'Colors').flatMap(({ key }) => {
        const color = colorTable.colors.get(key);
        return color && !PALETTE_NAMES.includes(key) ? [[key, toBytes(color)]] : [];
      }),
    ),
    isWritable: theme.isWritable && skin.isWritable,
    version: theme.mtimeMs,
    skinVersion: skin.mtimeMs,
    screens,
    scoreRatings: RATING_LEVELS.map(([, textId]) => translate(textId)),
    warnings: uniqueWarnings([
      ...warnings,
      ...resolver.warnings,
      ...buttonGroupWarnings(context),
      ...statDetailWarnings(context),
    ]),
  };
}

/**
 * Ajoute l'URL de chaque image ; une image introuvable n'est pas dessinée (comme dans le jeu).
 * @param {import('../parsers/drawList.js').Primitive[]} primitives
 * @param {(texture: string) => Promise<string | null>} textures
 * @param {(info: import('../parsers/drawList.js').EditableImage) => EditablePreview} describe
 * @returns {Promise<ScenePrimitive[]>}
 */
async function withUrls(primitives, textures, describe) {
  /** @type {ScenePrimitive[]} */
  const result = [];
  for (const primitive of primitives) {
    if (primitive.kind !== 'image') {
      result.push(primitive);
      continue;
    }
    // Texture vide : zone cliquable d'un élément sans image (rien à chercher dans le skin).
    const url = primitive.texture === '' ? null : await textures(primitive.texture);
    const { editable, ...image } = primitive;
    // Élément modifiable sans image dessinable : gardé (non dessiné) pour rester sélectionnable.
    if (url || editable) {
      result.push({ ...image, url, ...(editable ? { editable: describe(editable) } : {}) });
    }
  }
  return result;
}

/**
 * Supprime les avertissements identiques (une texture manquante utilisée plusieurs fois).
 * @param {import('../parsers/themeWarning.js').ThemeWarning[]} warnings
 */
function uniqueWarnings(warnings) {
  const seen = new Set();
  return warnings.filter((warning) => {
    const key = JSON.stringify([warning.code, warning.params]);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/**
 * Résolution des textures du skin en URL, mémorisée pour l'aperçu en cours.
 * @param {import('./themeLibrary.js').ThemeLibrary} library
 * @param {import('./themeLibrary.js').ThemeEntry} theme
 * @param {import('./themeLibrary.js').SkinEntry} skin
 * @param {import('../parsers/themeWarning.js').ThemeWarning[]} warnings
 * @returns {(texture: string) => Promise<string | null>}
 */
function createTextureResolver(library, theme, skin, warnings) {
  /** @type {Map<string, Promise<string | null>>} */
  const cache = new Map();
  return (texture) => {
    const cached = cache.get(texture);
    if (cached) return cached;
    const url = resolveTextureUrl(library, theme, skin, texture, warnings);
    cache.set(texture, url);
    return url;
  };
}

/**
 * URL d'une texture, ou null (avec un avertissement) si elle n'est pas dessinable.
 * @param {import('./themeLibrary.js').ThemeLibrary} library
 * @param {import('./themeLibrary.js').ThemeEntry} theme
 * @param {import('./themeLibrary.js').SkinEntry} skin
 * @param {string} texture
 * @param {import('../parsers/themeWarning.js').ThemeWarning[]} warnings
 * @returns {Promise<string | null>}
 */
async function resolveTextureUrl(library, theme, skin, texture, warnings) {
  const file = textureFile(skin.skin, texture);
  if (file === null) {
    warnings.push(themeWarning('TEXTURE_NOT_DEFINED', 'Texture not defined in skin', { texture }));
    return null;
  }
  if (VIDEO_EXTENSIONS.has(path.extname(file).toLowerCase())) {
    warnings.push(themeWarning('VIDEO_TEXTURE', 'Video texture not previewed', { texture, file }));
    return null;
  }
  const located = await library.locateTexture(skin, file);
  if (!located) {
    warnings.push(
      themeWarning('TEXTURE_FILE_NOT_FOUND', 'Texture file not found', { texture, file }),
    );
    return null;
  }
  const url = textureUrl(theme.header.name, skin.name, texture);
  // &t= : date du fichier image. Une image remplacée sous le même nom (import d'une image
  // d'élément) change d'adresse, sinon le navigateur garderait l'ancienne en mémoire.
  const imageDate = `t=${Math.round((await stat(located)).mtimeMs)}`;
  // Fond changé dans l'éditeur, pas encore enregistré : l'image est désignée par son fichier.
  const savedSkin = library.findSkin(theme, skin.name) ?? skin;
  if (textureFile(savedSkin.skin, texture) !== file) {
    return `${url}?file=${encodeURIComponent(file)}&${imageDate}`;
  }
  // ?v= : date du skin. Après un enregistrement l'adresse change, sinon le navigateur
  // garderait l'ancienne image en mémoire.
  return `${url}?v=${Math.round(savedSkin.mtimeMs)}&${imageDate}`;
}
