// @ts-check
/**
 * Accès à l'API du serveur. Tous les appels fetch passent par ici.
 * Le serveur renvoie des codes d'erreur stables (ex. « ROUTE_NOT_FOUND ») que
 * l'interface traduit via la clé `errors.<CODE>`.
 * @module api
 */

/** Erreur d'API portant un code traduisible. */
export class ApiError extends Error {
  /**
   * @param {string} code
   * @param {string} message
   * @param {number} status
   * @param {Record<string, string | number>} [params]  Valeurs du message (traduction).
   */
  constructor(code, message, status, params = {}) {
    super(message);
    this.name = 'ApiError';
    this.code = code;
    this.status = status;
    this.params = params;
  }
}

/**
 * En-tête attendu par le serveur sur les écritures (voir requestGuard.js) :
 * un autre site ne peut pas l'ajouter à ses requêtes.
 */
const CLIENT_HEADERS = Object.freeze({ 'X-USWTM-Request': '1' });

/**
 * @param {string} path
 * @param {RequestInit} [init]
 * @returns {Promise<any>}
 */
async function requestJson(path, init = {}) {
  let res;
  try {
    res = await fetch(`/api${path}`, {
      ...init,
      credentials: 'same-origin',
      headers: { ...CLIENT_HEADERS, ...init.headers },
    });
  } catch {
    throw new ApiError('NETWORK_ERROR', 'Network error', 0);
  }
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    const { code = 'INTERNAL_ERROR', message = res.statusText, params } = body.error ?? {};
    throw new ApiError(code, message, res.status, params);
  }
  return body;
}

/** @param {string} path */
const getJson = (path) => requestJson(path);

/**
 * @param {string} method
 * @param {string} path
 * @param {unknown} body
 */
const sendJson = (method, path, body) =>
  requestJson(path, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });

/** @returns {Promise<{ status: string, version: string | null }>} */
export const getHealth = () => getJson('/health');

/**
 * @typedef {object} ThemeWarning
 * @property {string} code
 * @property {string} message  Texte anglais (repli si la traduction manque).
 * @property {Record<string, string | number>} params
 */

/**
 * @typedef {object} ThemeSummary
 * @property {string} name
 * @property {string | null} baseTheme
 * @property {string} creator
 * @property {string} defaultSkin
 * @property {boolean} isUsable  false : thème ignoré par USDX (version, aucun skin).
 * @property {{ name: string, defaultColor: string }[]} skins
 * @property {ThemeWarning[]} warnings
 */

/**
 * Élément à dessiner, en coordonnées USDX 800×600 (voir src/parsers/drawList.js).
 * @typedef {({ kind: 'image', url: string | null, texture: string,
 *     type: 'plain' | 'transparent' | 'colorized', x: number, y: number, w: number, h: number,
 *     color: [number, number, number], alpha: number, crop: [number, number, number, number],
 *     reflection: { spacing: number } | null, editable?: EditablePreview, nativeSize?: boolean,
 *     strayFadeOf?: string }
 *   | { kind: 'text', text: string, x: number, y: number, size: number, font: number,
 *     style: number, align: number, color: [number, number, number], alpha: number,
 *     reflection: { spacing: number } | null, section: string | null, colorName: string,
 *     w?: number, h?: number, themeX?: number, themeY?: number, relative?: boolean,
 *     create?: ThemeEdits }
 *   | { kind: 'rect', x: number, y: number, w: number, h: number,
 *     color: [number, number, number], alpha: number }
 *   | { kind: 'lyric', x: number, y: number, w: number, h: number, size: number, font: number,
 *     style: number, parts: { text: string, color: [number, number, number] }[] }
 *   | { kind: 'help', title: string, entry: HelpEntry }
 * ) & { under?: boolean, hidden?: boolean }} ScenePrimitive  `under` : élément sous une
 *   fenêtre (masquable) ; `hidden` : élément masqué dans le jeu (Enabled = 0, Visible = 0),
 *   dessiné estompé seulement si « Montrer les éléments masqués » est coché.
 */

/**
 * Touches d'une ligne d'aide (entre crochets) et leur description.
 * @typedef {{ keys: string[], description: string }} HelpRow
 */

/**
 * Aide F1 d'un écran (fichier de langue du jeu, voir parsers/helpFile.js).
 * @typedef {object} HelpEntry
 * @property {string} title
 * @property {string} description
 * @property {{ title: string, lines: string[] }[]} subs
 * @property {{ name: string, rows: HelpRow[] }[]} sections
 */

/**
 * Bouton (image principale) ou image fixe modifiable dans l'éditeur. Pour une image fixe, les
 * réglages propres aux boutons valent 0 / vide.
 * @typedef {object} EditablePreview
 * @property {import('./editState.js').ImageKind} kind  « selectSlide » : liste de choix, les
 *   réglages portent sur le fond de sa zone des choix (TexSBG, SBGColor…).
 * @property {string} section
 * @property {number} x
 * @property {number} y
 * @property {string} texture  Valeur de `Tex` (nom de texture du skin).
 * @property {string | null} file  Fichier de l'image dans le skin.
 * @property {'plain' | 'transparent' | 'colorized'} type
 * @property {string} colorName
 * @property {string} dColorName
 * @property {number} w
 * @property {number} h
 * @property {number} selectW
 * @property {number} selectH
 * @property {boolean} fade
 * @property {boolean} reflection
 * @property {number} reflectionSpacing  Bouton : écart quand il est sélectionné.
 * @property {number} [deselectReflectionSpacing]  Bouton : écart quand il ne l'est pas.
 * @property {number} alpha  Image fixe : opacité.
 * @property {ButtonTextPreview[]} texts  Textes du bouton.
 * @property {{ size: number, colorName: string } | null} optionText  Liste de choix : taille
 *   des textes (`TextSize`) et couleur du choix affiché (`STColor`) ; null ailleurs.
 * @property {number} [parent]  Bouton : groupe de boutons (`Parent`, 0 = aucun).
 */

/**
 * @typedef {object} ScreenPreview
 * @property {string | null} texture  Nom de la texture de fond (ex. « MainBG »).
 * @property {string | null} file  Fichier de fond tel qu'écrit dans le skin.
 * @property {{ texture: string, file: string | null,
 *   usedBy: 'question' | 'search' | 'songMenu' } | null} [dialog]
 *   Fenêtre (« Quitter », « Recherche ») : fond de la fenêtre.
 * @property {string | null} url
 * @property {[number, number, number]} tint  RVB de 0 à 1.
 * @property {number} alpha
 * @property {boolean} [songBackground]  Fond de la chanson (lecture du Jukebox) : pas de choix.
 * @property {ScenePrimitive[] | null} elements  null : seul le fond est dessiné.
 * @property {GroupPreview[]} [groups]  Menu principal : groupes de boutons (« Outils »).
 * @property {MainButtonChoice[]} [buttons]  Menu principal : ses boutons (« Bouton
 *   sélectionné »).
 */

/**
 * Bouton du menu principal, dans l'ordre de l'écran.
 * @typedef {object} MainButtonChoice
 * @property {number} index  Rang du bouton (0 : Chanter).
 * @property {string} section
 * @property {string} label  Sa description dans la langue du jeu.
 * @property {number} parent  Son groupe (`Parent`, 0 : aucun).
 * @property {boolean} selectable  Le jeu peut le sélectionner (caché : non).

/**
 * Texte d'un bouton dans l'éditeur.
 * @typedef {object} ButtonTextPreview
 * @property {string} section
 * @property {string} textId  Vide : texte masqué (`Text =` vide).
 * @property {boolean} enabled  false : section désactivée (`Enabled = 0`), texte masqué.
 * @property {string} restore  Valeur de `Text` à remettre pour le réafficher.
 * @property {string} inherited  Texte que donnerait un `Text =` vide (chaîne `Inherits`).
 * @property {string} inherits  Section parente actuelle (`Inherits`, vide : aucune).
 * @property {string} restoreInherits  Section parente du thème enregistré, ou de son BaseTheme,
 *   à remettre pour le réafficher.
 */

/**
 * Groupe de boutons du menu principal ([MainButtonCollection<n>]).
 * @typedef {object} GroupPreview
 * @property {number} index  Numéro du groupe (`Parent` de ses boutons).
 * @property {string} section
 * @property {string} label  Texte du groupe dans la langue du jeu.
 * @property {boolean} hasButtons  Au moins un bouton y est rattaché.
 * @property {boolean} hidden  Sorti de l'écran (X ≤ -1000).
 * @property {number} restoreX  X à remettre quand on ne le masque plus.
 */

/**
 * @typedef {object} ThemePreview
 * @property {string} theme
 * @property {string} skin
 * @property {string} color
 * @property {Record<string, [number, number, number]>} palette  RVB de 0 à 255.
 * @property {Record<string, [number, number, number]>} themeColors  Couleurs propres au thème.
 * @property {boolean} usesSkinColor  false : le sélecteur « Couleur » est sans effet.
 * @property {string[]} fontNames  Polices du jeu (fonts.ini) ; index = valeur de `Font`.
 * @property {Record<string, [number, number, number]>} colors  Toutes les couleurs nommées
 *   utilisables dans `Color =` (standards et propres au thème).
 * @property {Record<string, [number, number, number]>} editableColors  Couleurs de la section
 *   [Colors] modifiables dans l'éditeur.
 * @property {boolean} isWritable  Thème du dossier de travail : « Enregistrer » possible.
 * @property {number} version  Date du fichier lu (refus si modifié ailleurs entre-temps).
 * @property {number} skinVersion  Idem pour le fichier de skin (fonds).
 * @property {Record<import('./screenTabs.js').ScreenId, ScreenPreview>} screens
 * @property {string[]} scoreRatings  Les 8 notes de l'écran Score, dans la langue du jeu.
 * @property {ThemeWarning[]} warnings
 */

/** @typedef {Record<string, Record<string, string>>} ThemeEdits  { section: { clé: valeur } } */

/**
 * Image de fond proposée dans l'éditeur.
 * @typedef {object} BackgroundChoice
 * @property {string} value  Chemin à écrire dans le skin (« [bg-main]2026.jpg », « ../Modern/… »).
 * @property {string} folder  Dossier de thème qui le contient.
 * @property {'theme' | 'base'} group  Dossier du thème lui-même, ou de son BaseTheme (les
 *   autres thèmes ne sont pas proposés).
 */

/** @returns {Promise<{ data: ThemeSummary[] }>} */
export const getThemes = () => getJson('/themes');

/** @returns {Promise<{ data: string[] }>} Langues du jeu (fichiers languages/*.ini). */
export const getGameLanguages = () => getJson('/languages');

/**
 * @param {string} theme
 * @param {string} skin
 * @param {string} color
 * @param {string} lang  Langue du jeu ; vide = langue par défaut du serveur.
 * @param {number} [rating]  Note montrée par l'écran Score (0 à 7).
 * @param {number} [players]  Nombre de joueurs de l'écran Score (1, 2, 3, 4 ou 6).
 * @param {number} [button]  Menu principal : bouton montré sélectionné (rang, 0 : Chanter).
 * @param {number} [stat]  Statistiques : Détail : type de liste (0 à 3).
 * @returns {Promise<{ data: ThemePreview }>}
 */
export const getPreview = (theme, skin, color, lang, rating, players, button, stat) => {
  const query = new URLSearchParams({
    skin,
    color,
    ...(lang ? { lang } : {}),
    ...(rating === undefined ? {} : { rating: String(rating) }),
    ...(players === undefined ? {} : { players: String(players) }),
    ...(button ? { button: String(button) } : {}),
    ...(stat ? { stat: String(stat) } : {}),
  });
  return getJson(`/themes/${encodeURIComponent(theme)}/preview?${query}`);
};

/**
 * Aperçu avec des modifications non enregistrées.
 * @param {string} theme
 * @param {string} skin
 * @param {string} color
 * @param {string} lang
 * @param {ThemeEdits} edits
 * @param {ThemeEdits} skinEdits  Fonds changés (section Textures du skin).
 * @param {number} [rating]  Note montrée par l'écran Score (0 à 7).
 * @param {number} [players]  Nombre de joueurs de l'écran Score (1, 2, 3, 4 ou 6).
 * @param {number} [button]  Menu principal : bouton montré sélectionné (rang, 0 : Chanter).
 * @param {number} [stat]  Statistiques : Détail : type de liste (0 à 3).
 * @returns {Promise<{ data: ThemePreview }>}
 */
export const getEditedPreview = (
  theme,
  skin,
  color,
  lang,
  edits,
  skinEdits,
  rating,
  players,
  button,
  stat,
) =>
  sendJson('POST', `/themes/${encodeURIComponent(theme)}/preview`, {
    skin,
    color,
    ...(lang ? { lang } : {}),
    edits,
    skinEdits,
    ...(rating === undefined ? {} : { rating }),
    ...(players === undefined ? {} : { players }),
    ...(button ? { button } : {}),
    ...(stat ? { stat } : {}),
  });

/**
 * Images de fond utilisables par un skin.
 * @param {string} theme
 * @param {string} skin
 * @param {'screen' | 'popup' | 'button' | 'icon'} [kind]  Fonds d'écran, de fenêtre, images de
 *   bouton (PNG) ou icônes (PNG ou JPEG).
 * @returns {Promise<{ data: BackgroundChoice[] }>}
 */
export const getBackgrounds = (theme, skin, kind = 'screen') =>
  getJson(
    `/themes/${encodeURIComponent(theme)}/skins/${encodeURIComponent(skin)}/backgrounds?kind=${kind}`,
  );

/**
 * Enregistre les modifications dans le fichier du thème (dossier de travail uniquement).
 * @param {string} theme
 * @param {ThemeEdits} edits
 * @param {number} version  `version` de l'aperçu : refus (409) si le fichier a changé.
 * @param {{ skin: string, edits: ThemeEdits, version: number }} skinChange  Fonds du skin.
 * @returns {Promise<{ data: { version: number, skinVersion: number | null } }>}
 */
export const saveTheme = (theme, edits, version, skinChange) =>
  sendJson('PUT', `/themes/${encodeURIComponent(theme)}`, {
    edits,
    version,
    skin: skinChange.skin,
    skinEdits: skinChange.edits,
    skinVersion: skinChange.version,
  });

/**
 * Crée un nouveau thème complet (thème + skins) avec les modifications.
 * @param {string} theme  Thème d'origine.
 * @param {string} name  Nom du nouveau thème.
 * @param {ThemeEdits} edits
 * @param {{ skin: string, edits: ThemeEdits }} skinChange  Fonds du skin affiché.
 * @returns {Promise<{ data: { name: string } }>}
 */
export const saveThemeAs = (theme, name, edits, skinChange) =>
  sendJson('POST', `/themes/${encodeURIComponent(theme)}/copies`, {
    name,
    edits,
    skin: skinChange.skin,
    skinEdits: skinChange.edits,
  });

/**
 * Endroit où une texture est utilisée (section null : chargée par le code du jeu).
 * @typedef {{ screen: string, section: string | null }} TextureUse
 */

/**
 * Image manquante (Images du thème ; file null : demandée mais absente du skin).
 * @typedef {object} ImageCheckItem
 * @property {string} texture
 * @property {string | null} file
 * @property {'fix' | 'harmless'} verdict
 * @property {TextureUse[]} uses
 */

/**
 * Image introuvable du compte rendu de « Tester dans le jeu », avec sa gravité.
 * @typedef {{ file: string, verdict: 'fix' | 'harmless', uses: TextureUse[] }} MissingImage
 */

/**
 * Image du dossier du thème ou de son BaseTheme, et son usage (parsers/imageUsage.js).
 * @typedef {object} ThemeImage
 * @property {string} value  Chemin comme dans un skin : « x.png » ou « ../Modern/x.png ».
 * @property {'theme' | 'base'} group
 * @property {string} folder
 * @property {number} size  Octets.
 * @property {number} width  0 si l'image est illisible.
 * @property {number} height
 * @property {{ skin: string, texture: string, uses: TextureUse[] }[]} uses  Textures demandées
 *   qui nomment cette image.
 * @property {{ skin: string, texture: string }[]} unusedTextures  Textures qui la nomment sans
 *   que rien ne les demande.
 * @property {string | null} duplicateOf  Image de référence au même contenu.
 */

/**
 * @typedef {object} ImageReport
 * @property {ThemeImage[]} images  Celles du thème, puis celles du BaseTheme.
 * @property {{ skin: string, images: ImageCheckItem[] }[]} missing  Images manquantes, par skin.
 * @property {BorrowedImage[]} borrowed  Images prises dans un autre thème que Modern.
 */

/**
 * @typedef {object} BorrowedImage
 * @property {string} skin
 * @property {string} texture
 * @property {string} value  Chemin tel qu'écrit dans le skin (« ../Deluxe/x.png »).
 * @property {string} folder  Thème d'origine.
 * @property {string} file  Nom du fichier.
 * @property {{ screen: string, section: string | null }[]} uses
 * @property {boolean} found  Fichier trouvé sur le disque.
 */

/**
 * « Images du thème » : images, usages, doublons et manquantes, modifications en attente
 * comprises.
 * @param {string} theme
 * @param {string} skin
 * @param {ThemeEdits} edits
 * @param {ThemeEdits} skinEdits
 * @returns {Promise<{ data: ImageReport }>}
 */
export const getThemeImages = (theme, skin, edits, skinEdits) =>
  sendJson(
    'POST',
    `/themes/${encodeURIComponent(theme)}/skins/${encodeURIComponent(skin)}/images`,
    {
      edits,
      skinEdits,
    },
  );

/**
 * Supprime des images inutilisées du dossier du thème (version enregistrée) : copie dans le
 * dossier de sauvegarde, lignes [Textures] qui les nommaient retirées des skins.
 * @param {string} theme
 * @param {string[]} files
 * @returns {Promise<{ data: { deleted: string[],
 *   removedTextures: { skin: string, texture: string }[] } }>}
 */
export const deleteThemeImages = (theme, files) =>
  sendJson('POST', `/themes/${encodeURIComponent(theme)}/images/delete`, { files });

/**
 * Renomme une image du dossier du thème (version enregistrée) : copie dans le dossier de
 * sauvegarde, lignes [Textures] des skins qui la nommaient réécrites.
 * @param {string} theme
 * @param {string} file  Nom actuel.
 * @param {string} name  Nouveau nom, extension comprise (inchangée).
 * @returns {Promise<{ data: { file: string, renamed: string,
 *   updatedTextures: { skin: string, texture: string }[] } }>}
 */
export const renameThemeImage = (theme, file, name) =>
  sendJson('POST', `/themes/${encodeURIComponent(theme)}/images/rename`, { file, name });

/**
 * Doublons : les skins nomment cette image à la place de ses copies (même contenu) ; copies
 * supprimées si demandé, sauf celles qu'un autre thème nomme (`spared`).
 * @param {string} theme
 * @param {string} file  Image gardée.
 * @param {boolean} deleteCopies
 * @returns {Promise<{ data: { kept: string, copies: string[], deleted: string[],
 *   spared: { file: string, themes: string }[],
 *   updatedTextures: { skin: string, texture: string }[] } }>}
 */
export const keepThemeImage = (theme, file, deleteCopies) =>
  sendJson('POST', `/themes/${encodeURIComponent(theme)}/images/keep`, { file, deleteCopies });

/**
 * Images prises dans un autre thème que Modern : copiées dans ce thème (même nom, sinon
 * suffixé du thème d'origine), lignes des skins réécrites vers la copie.
 * @param {string} theme
 * @param {string[]} values  Chemins tels qu'écrits dans les skins (« ../Deluxe/x.png »).
 * @returns {Promise<{ data: { copied: { value: string, file: string }[],
 *   reused: { value: string, file: string }[],
 *   updatedTextures: { skin: string, texture: string }[] } }>}
 */
export const copyImagesIntoTheme = (theme, values) =>
  sendJson('POST', `/themes/${encodeURIComponent(theme)}/images/copy-in`, { values });

/**
 * « Tester dans le jeu » : copie le thème enregistré dans le dossier des thèmes du jeu.
 * @param {string} theme
 * @param {boolean} replace  Remplacer le thème du même nom déjà présent (refus 409 sinon).
 * @returns {Promise<{ data: { theme: string, replaced: boolean, addedImages: string[],
 *   missingImages: MissingImage[] } }>}
 */
export const copyThemeToGame = (theme, replace) =>
  sendJson('POST', `/themes/${encodeURIComponent(theme)}/game-copy`, { replace });

/**
 * Modifications qui passent les textes de tout le thème à la police `font` (rien n'est écrit).
 * @param {string} theme
 * @param {ThemeEdits} edits  Modifications en attente (déjà prises en compte).
 * @param {number} font
 * @param {number | null} from  Seulement les textes en police `from` (null : tous).
 * @returns {Promise<{ data: { edits: ThemeEdits, texts: number, copied: number } }>}
 */
export const getFontChange = (theme, edits, font, from) =>
  sendJson('POST', `/themes/${encodeURIComponent(theme)}/font-change`, { edits, font, from });

/**
 * Modifications qui changent une clé d'un bouton (image, couleurs, tailles…) ou le texte d'un
 * bouton pour cette section seulement, sans toucher à celles qui en héritent (rien n'est écrit).
 * @param {string} theme
 * @param {ThemeEdits} edits  Modifications en attente (déjà prises en compte).
 * @param {string} section
 * @param {string} key
 * @param {string} value
 * @returns {Promise<{ data: ThemeEdits }>}
 */
export const getPinnedEdit = (theme, edits, section, key, value) =>
  sendJson('POST', `/themes/${encodeURIComponent(theme)}/pinned-edit`, {
    edits,
    section,
    key,
    value,
  });

/**
 * Polices du jeu (fonts.ini), dans l'ordre, avec les métriques de chaque style (0 à 3).
 * @returns {Promise<{ data: { fonts: { name: string,
 *   styles: (import('./fontRegistry.js').FontStyleInfo | null)[] }[], canImport: boolean } }>}
 */
export const getFonts = () => getJson('/fonts');

/**
 * Importe une police : fichiers .ttf / .otf en base64, ajoutée à la fin de fonts.ini.
 * @param {string} name
 * @param {string} regular  Fichier normal, en base64.
 * @param {string | null} bold  Fichier gras (facultatif), en base64.
 * @returns {Promise<{ data: { index: number } }>}
 */
export const importFont = (name, regular, bold) =>
  sendJson('POST', '/fonts', { name, regular, ...(bold ? { bold } : {}) });

/**
 * Importe une image (PNG ou JPEG, en base64) comme fond d'un écran : copiée dans le dossier
 * du skin. `value` est le nom du fichier créé.
 * @param {string} theme
 * @param {string} skin
 * @param {string} screen
 * @param {string} name  Nom choisi, sans préfixe ni extension.
 * @param {string} data  Fichier image en base64.
 * @returns {Promise<{ data: { value: string, width: number, height: number, reused: boolean,
 *   duplicateOf: string | null, warnings: ('NOT_4_3' | 'TOO_SMALL')[] } }>}
 */
export const importBackground = (theme, skin, screen, name, data) =>
  sendJson(
    'POST',
    `/themes/${encodeURIComponent(theme)}/skins/${encodeURIComponent(skin)}/backgrounds`,
    { screen, name, data },
  );

/**
 * Importe une image PNG (en base64) pour un bouton ou une image fixe : copiée dans le dossier
 * du skin sous `[<écran ou popup>]<nom>.png`. `value` est le nom du fichier ; `reused` : un
 * fichier identique existait déjà, il est réutilisé ; `replaced` : un fichier de même nom au
 * contenu différent a été remplacé (l'ancien est dans les sauvegardes).
 * @param {string} theme
 * @param {string} skin
 * @param {string} screen
 * @param {string} name  Nom choisi, sans préfixe ni extension.
 * @param {string} data  Fichier PNG en base64.
 * @returns {Promise<{ data: { value: string, width: number, height: number,
 *   reused: boolean, replaced: boolean, duplicateOf: string | null } }>}
 */
export const importButtonImage = (theme, skin, screen, name, data) =>
  sendJson(
    'POST',
    `/themes/${encodeURIComponent(theme)}/skins/${encodeURIComponent(skin)}/button-images`,
    { screen, name, data },
  );

/** @typedef {Record<string, [number, number, number]>} ColorSet  Nom de couleur → R V B. */
/**
 * @typedef {object} ColorSetList
 * @property {{ name: string, colors: ColorSet }[]} sets
 * @property {ThemeWarning[]} warnings  Fichiers de jeu illisibles ou lignes ignorées.
 */

/**
 * Jeu de couleurs d'un thème : ce qu'il change par rapport à son thème de base.
 * @param {string} theme
 * @returns {Promise<{ data: { colors: ColorSet, warnings: ThemeWarning[] } }>}
 */
export const getThemeColors = (theme) => getJson(`/themes/${encodeURIComponent(theme)}/colors`);

/** @returns {Promise<{ data: ColorSetList }>} */
export const getColorSets = () => getJson('/color-sets');

/**
 * Crée ou remplace un jeu de la bibliothèque.
 * @param {string} name
 * @param {ColorSet} colors
 * @returns {Promise<{ data: { name: string } }>}
 */
export const saveColorSet = (name, colors) =>
  sendJson('PUT', `/color-sets/${encodeURIComponent(name)}`, { colors });

/**
 * Supprime un jeu de la bibliothèque (corps JSON vide : exigé par la garde des requêtes).
 * @param {string} name
 * @returns {Promise<{ data: { name: string } }>}
 */
export const deleteColorSet = (name) =>
  sendJson('DELETE', `/color-sets/${encodeURIComponent(name)}`, {});

/**
 * Icône du skin (Thème → Icônes) : texture partagée par plusieurs écrans.
 * @typedef {object} IconTexture
 * @property {string} texture  Nom de la texture (ex. « PartyIcon »).
 * @property {string | null} file  Fichier du skin ; null : absente du skin.
 * @property {TextureUse[]} uses  Sections qui l'affichent.
 * @property {{ section: string, screen: string, texture: string }[]} overrides  Sections qui
 *   ont leur propre image à la place de l'icône commune.
 */

/**
 * Icônes d'un skin, avec les modifications en attente.
 * @param {string} theme
 * @param {string} skin
 * @param {ThemeEdits} edits
 * @param {ThemeEdits} skinEdits
 * @returns {Promise<{ data: IconTexture[] }>}
 */
export const getIcons = (theme, skin, edits, skinEdits) =>
  sendJson('POST', `/themes/${encodeURIComponent(theme)}/skins/${encodeURIComponent(skin)}/icons`, {
    edits,
    skinEdits,
  });

/**
 * Importe une icône PNG (en base64), copiée dans le dossier du skin sous `[icon]<nom>.png`.
 * Mêmes réponses que `importButtonImage`.
 * @param {string} theme
 * @param {string} skin
 * @param {string} name  Nom choisi, sans préfixe ni extension.
 * @param {string} data  Fichier PNG en base64.
 * @returns {Promise<{ data: { value: string, width: number, height: number,
 *   reused: boolean, replaced: boolean, duplicateOf: string | null } }>}
 */
export const importIcon = (theme, skin, name, data) =>
  sendJson(
    'POST',
    `/themes/${encodeURIComponent(theme)}/skins/${encodeURIComponent(skin)}/icon-images`,
    { name, data },
  );

/**
 * Adresse de l'image d'une texture du skin, désignée par son fichier (pas forcément
 * enregistré), pour une balise <img>.
 * @param {string} theme
 * @param {string} skin
 * @param {string} texture
 * @param {string} file
 * @param {number} stamp  Change après un remplacement d'image (sinon gardée en mémoire).
 */
export const textureImageUrl = (theme, skin, texture, file, stamp) =>
  `/api/themes/${encodeURIComponent(theme)}/skins/${encodeURIComponent(skin)}/textures/${encodeURIComponent(texture)}?file=${encodeURIComponent(file)}&t=${stamp}`;
