// @ts-check
/**
 * État de l'éditeur (sans DOM, testé sous Node) : modifications en attente, sélection,
 * conversions de couleurs et recherche du texte cliqué.
 * @module editState
 */

/** @typedef {import('./api.js').ThemeEdits} ThemeEdits */
/** @typedef {import('./sceneRenderer.js').HitBox} HitBox */

/** Propriétés d'un texte modifiables dans le panneau (clés du fichier de thème). */
export const TEXT_PROPERTIES = Object.freeze(['Size', 'Color', 'Align', 'Font', 'Style']);

/**
 * @typedef {object} EditSession
 * @property {() => ThemeEdits} edits  Copie des modifications en attente.
 * @property {(section: string, key: string, value: string) => void} set
 * @property {(section: string) => Record<string, string> | null} section  Copie des
 *   modifications d'une section (casse ignorée), null si elle n'en a pas.
 * @property {(section: string, keys: Record<string, string> | null) => void} replaceSection
 *   Remplace toutes les modifications d'une section (null ou {} : la section n'en a plus).
 * @property {() => ThemeEdits} skinEdits  Copie des fonds changés ({ Textures: { MainBG: … } }).
 * @property {(texture: string, file: string) => void} setBackground
 * @property {() => boolean} isDirty  Au moins une modification depuis l'ouverture / le dernier
 *   enregistrement.
 * @property {() => boolean} hasThemeEdits  Au moins une modification du fichier du thème (pas
 *   seulement des choix du skin : fonds, icônes, images de note).
 * @property {() => void} reset  Oublie les modifications (enregistrées ou abandonnées).
 * @property {(creations: Record<string, ThemeEdits>) => void} setCreations  Sections pas
 *   encore dans le thème (texte ajouté par le jeu à un bouton) : modifications qui les
 *   écrivent, ajoutées avant la première modification de la section (clé : nom de section).
 */

/** @returns {EditSession} */
export function createEditSession() {
  /** @type {ThemeEdits} */
  let pending = {};
  /** @type {Record<string, string>} */
  let backgrounds = {};
  /** @type {Map<string, ThemeEdits>} */
  let creations = new Map();
  /**
   * Nom de la section tel qu'il est déjà dans les modifications : même section écrite avec
   * une autre casse (« MainText1 » / « maintext1 ») = une seule entrée.
   * @param {string} section
   */
  const knownName = (section) =>
    Object.keys(pending).find((known) => known.toLowerCase() === section.toLowerCase());
  return {
    edits: () => structuredClone(pending),
    set(section, key, value) {
      const creation = knownName(section) ? null : creations.get(section.toLowerCase());
      // Première modification d'un texte ajouté par le jeu : il est d'abord écrit avec ses
      // valeurs actuelles (sans écraser une modification déjà en attente).
      for (const [target, keys] of Object.entries(creation ?? {})) {
        const known = knownName(target) ?? target;
        pending[known] = { ...keys, ...pending[known] };
      }
      const name = knownName(section) ?? section;
      pending[name] = { ...pending[name], [key]: value };
    },
    section(section) {
      const name = knownName(section);
      return name ? { ...pending[name] } : null;
    },
    replaceSection(section, keys) {
      const name = knownName(section);
      if (name) delete pending[name];
      if (keys && Object.keys(keys).length > 0) pending[name ?? section] = { ...keys };
    },
    skinEdits: () => (Object.keys(backgrounds).length ? { Textures: { ...backgrounds } } : {}),
    setBackground(texture, file) {
      backgrounds[texture] = file;
    },
    isDirty: () => Object.keys(pending).length > 0 || Object.keys(backgrounds).length > 0,
    hasThemeEdits: () => Object.keys(pending).length > 0,
    reset() {
      pending = {};
      backgrounds = {};
    },
    setCreations(next) {
      creations = new Map(
        Object.entries(next).map(([section, edits]) => [section.toLowerCase(), edits]),
      );
    },
  };
}

// ---------- Onglets du panneau de droite (Style / Texte / Organiser, comme draw.io) ----------

/** @typedef {'style' | 'text' | 'arrange'} PropertyTab */
/**
 * @typedef {'none' | 'screen' | 'text' | 'button' | 'static' | 'selectSlide' | 'rating' | 'avatar' | 'volumeBar' | 'area'} SelectionKind
 *   « none » : rien de sélectionné (panneau vide) ; « screen » : le fond de l'écran (clic dans
 *   le vide de l'aperçu) ; « selectSlide » : une liste de choix (sa zone des choix).
 */

/**
 * @typedef {'button' | 'static' | 'selectSlide' | 'rating' | 'avatar' | 'volumeBar' | 'area'} ImageKind  « rating » :
 *   image de la note (écran Score) ; « avatar » : avatar du joueur (écran Score), image fournie
 *   par le jeu, seules sa position, sa taille et son opacité se règlent.
 */

/** Sélection « Écran » (fond de l'écran). Aucune section USDX ne commence par « @ ». */
export const SCREEN_SELECTION = '@screen';

/**
 * Type de la sélection.
 * @param {string | null} section  null : rien ; SCREEN_SELECTION : l'écran ; sinon une section.
 * @param {ImageKind | null} imageKind  Type de la section si c'est une image modifiable
 *   (bouton, image fixe ou liste de choix), sinon null.
 * @returns {SelectionKind}
 */
export function kindOfSelection(section, imageKind) {
  if (!section) return 'none';
  if (section === SCREEN_SELECTION) return 'screen';
  return imageKind ?? 'text';
}

/** Onglets dans l'ordre d'affichage. */
export const PROPERTY_TABS = /** @type {readonly PropertyTab[]} */ (
  Object.freeze(['style', 'text', 'arrange'])
);

/**
 * Onglets qui ont des réglages pour ce type d'élément :
 * - écran : fond (Style), polices de l'écran (Texte), rien à organiser ;
 * - texte : la couleur de la police est dans Texte, comme dans draw.io : rien dans Style ;
 * - image fixe : pas de texte ;
 * - image de la note : son image (Style), sa position et sa taille (Organiser) ;
 * - avatar : son opacité (Style), sa position et sa taille (Organiser).
 */
const TABS_BY_KIND = Object.freeze({
  none: [],
  screen: ['style', 'text'],
  text: ['text', 'arrange'],
  button: ['style', 'text', 'arrange'],
  static: ['style', 'arrange'],
  selectSlide: ['style', 'text', 'arrange'],
  rating: ['style', 'arrange'],
  avatar: ['style', 'arrange'],
  // Barre de volume du popup Aide : le jeu n'en garde que la position et la taille.
  volumeBar: ['arrange'],
  // Zone dont le jeu ne lit que la position et la taille (pochette, barre de temps du Jukebox).
  area: ['arrange'],
});

/**
 * Clés d'une liste de choix (TSelectSlide) : les réglages du panneau « Bouton » portent sur le
 * fond de la zone des choix, qui a ses propres clés dans le thème.
 */
const SELECT_SLIDE_KEYS = Object.freeze({
  Tex: 'TexSBG',
  Type: 'TypeSBG',
  Color: 'SBGColor',
  DColor: 'SBGDColor',
  W: 'SBGW',
});

/**
 * Clé du thème à écrire pour un réglage du panneau « Bouton ».
 * @param {ImageKind} kind
 * @param {string} key  Clé d'un bouton (Tex, Type, Color, DColor, X, Y, W, H…).
 * @returns {string}
 */
export function themeKey(kind, key) {
  if (kind !== 'selectSlide') return key;
  return SELECT_SLIDE_KEYS[/** @type {keyof typeof SELECT_SLIDE_KEYS} */ (key)] ?? key;
}

/**
 * Texture propre à l'élément, créée quand on lui choisit une image (« OptionsButtonGameImg »,
 * « SongMenuSelectSlide3SBGImg ») : les éléments qui héritaient de son image gardent la leur.
 * @param {ImageKind} kind
 * @param {string} section
 * @returns {string}
 */
export function ownTexture(kind, section) {
  return `${section}${kind === 'selectSlide' ? 'SBGImg' : 'Img'}`;
}

/**
 * @param {SelectionKind} kind
 * @returns {readonly PropertyTab[]}
 */
export function availableTabs(kind) {
  return /** @type {readonly PropertyTab[]} */ (TABS_BY_KIND[kind]);
}

/**
 * Onglet à afficher après un changement de sélection : celui en cours s'il s'applique au nouvel
 * élément, sinon le premier qui s'applique.
 * @param {PropertyTab} current
 * @param {SelectionKind} kind
 * @returns {PropertyTab}
 */
export function chooseTab(current, kind) {
  const tabs = availableTabs(kind);
  // Rien de sélectionné : pas d'onglet, on garde celui en cours pour la prochaine sélection.
  if (tabs.length === 0) return current;
  return tabs.includes(current) ? current : tabs[0];
}

/**
 * « Conserver les proportions » : nouvelle hauteur quand la largeur passe de `w` à `newW`
 * (s'utilise aussi dans l'autre sens : keepRatio(h, w, newH) donne la largeur).
 * @param {number} w  Largeur actuelle.
 * @param {number} h  Hauteur actuelle.
 * @param {number} newW
 * @returns {number} Hauteur arrondie ; inchangée si la largeur actuelle est nulle.
 */
export function keepRatio(w, h, newW) {
  return w > 0 ? Math.round((h * newW) / w) : h;
}

/**
 * Couleur RVB (0–255) → valeur d'un <input type="color"> (« #rrggbb »).
 * @param {[number, number, number]} rgb
 */
export function rgbToHex(rgb) {
  return `#${rgb.map((c) => Math.round(c).toString(16).padStart(2, '0')).join('')}`;
}

/**
 * « #rrggbb » → valeur USDX « R G B ».
 * @param {string} hex
 * @returns {string | null} null si la valeur n'est pas une couleur « #rrggbb ».
 */
export function hexToIniColor(hex) {
  const match = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex);
  if (!match) return null;
  return match
    .slice(1)
    .map((part) => Number.parseInt(part, 16))
    .join(' ');
}

/**
 * Texte modifiable sous le point (coordonnées USDX), le plus haut dessiné d'abord.
 * Une petite marge facilite le clic sur les textes fins.
 * @param {HitBox[]} hits
 * @param {number} x
 * @param {number} y
 * @param {number} [margin]
 * @returns {HitBox | null}
 */
export function hitAt(hits, x, y, margin = 3) {
  for (let index = hits.length - 1; index >= 0; index--) {
    const box = hits[index];
    if (
      x >= box.x - margin &&
      x <= box.x + box.w + margin &&
      y >= box.y - margin &&
      y <= box.y + box.h + margin
    ) {
      return box;
    }
  }
  return null;
}

/**
 * Zones de ces sections remises au-dessus des autres pour le clic, sans changer le dessin :
 * l'image de la note de l'écran Score est souvent recouverte par un cadre (image fixe dessinée
 * après elle, comme dans le jeu) et doit rester cliquable.
 * @param {HitBox[]} hits  Dans l'ordre de dessin.
 * @param {ReadonlySet<string>} sections
 * @returns {HitBox[]} `hits` lui-même s'il n'y a rien à remonter.
 */
export function raiseHits(hits, sections) {
  if (sections.size === 0) return hits;
  return [
    ...hits.filter((box) => !sections.has(box.section)),
    ...hits.filter((box) => sections.has(box.section)),
  ];
}

/**
 * Zone englobant toutes les apparitions d'une section (un texte peut être dessiné deux fois).
 * @param {HitBox[]} hits
 * @param {string} section
 * @returns {{ x: number, y: number, w: number, h: number } | null}
 */
export function sectionBox(hits, section) {
  const boxes = hits.filter((box) => box.section === section);
  if (boxes.length === 0) return null;
  const left = Math.min(...boxes.map((box) => box.x));
  const top = Math.min(...boxes.map((box) => box.y));
  const right = Math.max(...boxes.map((box) => box.x + box.w));
  const bottom = Math.max(...boxes.map((box) => box.y + box.h));
  return { x: left, y: top, w: right - left, h: bottom - top };
}

/** Flèches du clavier → sens du déplacement. */
const ARROW_DIRECTIONS = Object.freeze({
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
});

/**
 * Déplacement de l'élément sélectionné pour une touche : 1 unité du thème par flèche, un pas
 * de la grille avec Maj (comme draw.io) ; null pour une autre touche.
 * @param {string} key        `KeyboardEvent.key`
 * @param {boolean} shiftKey
 * @param {number} gridStep   Pas de la grille (coordonnées du thème).
 * @returns {{ dx: number, dy: number } | null}
 */
export function arrowStep(key, shiftKey, gridStep) {
  const direction = ARROW_DIRECTIONS[/** @type {keyof typeof ARROW_DIRECTIONS} */ (key)];
  if (!direction) return null;
  const distance = shiftKey ? gridStep : 1;
  return { dx: direction[0] * distance, dy: direction[1] * distance };
}

/**
 * X d'un groupe de boutons masqué : le jeu ignore `Visible` pour un groupe, on le sort de
 * l'écran. Même valeur que HIDDEN_GROUP_X de src/parsers/screens/mainScreen.js.
 */
export const HIDDEN_GROUP_X = -1000;

/**
 * Réglage « groupe » de l'élément sélectionné, sur un écran qui a des groupes de boutons
 * (menu principal) : masquer le groupe sélectionné, ou choisir le groupe d'un bouton.
 * @param {import('./api.js').GroupPreview[]} groups  Groupes de l'écran (vide : aucun).
 * @param {string} section  Section sélectionnée.
 * @param {string} kind  Type de l'élément (« button », « static »…).
 * @param {number} parent  Groupe actuel du bouton (`Parent`, 0 = aucun).
 * @returns {{ kind: 'none' } | { kind: 'group', group: import('./api.js').GroupPreview } |
 *   { kind: 'member', parent: number }}
 */
export function groupSetting(groups, section, kind, parent) {
  if (groups.length === 0 || kind !== 'button') return { kind: 'none' };
  const group = groups.find((entry) => entry.section.toLowerCase() === section.toLowerCase());
  return group ? { kind: 'group', group } : { kind: 'member', parent };
}

/**
 * Valeur de X qui masque ou réaffiche un groupe de boutons (case « Visible », touche Suppr).
 * Le jeu ignore `Visible` pour un groupe (UMenu.AddButtonCollection ne le recopie pas) : on
 * le sort de l'écran, et on le remet au X du thème enregistré (ou de son BaseTheme).
 * @param {import('./api.js').GroupPreview} group
 * @param {boolean} show
 */
export const groupVisibleX = (group, show) => String(show ? group.restoreX : HIDDEN_GROUP_X);

/**
 * Le bouton montre-t-il un texte du thème ?
 * @param {import('./api.js').ButtonTextPreview[]} texts
 */
export const showsButtonText = (texts) => texts.some((text) => text.enabled && text.textId !== '');

/**
 * Modifications qui masquent ou réaffichent les textes d'un bouton (« Afficher le texte »).
 * Masquer : `Text =` vide. Si la chaîne `Inherits` donnait alors un autre texte (le jeu prend
 * la première valeur non vide), elle est coupée aussi (`Inherits =` vide). Jamais
 * `Enabled = 0` : un bouton sans aucun texte reçoit celui du jeu dans les écrans Options
 * (AddButtonChecked), Statistiques (AddButtonText)… alors qu'un texte vide n'affiche rien.
 * Réafficher : `Enabled = 1` (section désactivée avant cette règle), la valeur de `Text` et
 * le `Inherits` d'origine.
 * @param {import('./api.js').ButtonTextPreview[]} texts
 * @param {boolean} show
 * @returns {ButtonTextEdit[]}
 */
export function buttonTextEdits(texts, show) {
  return texts.flatMap((text) => {
    /** @type {ButtonTextEdit[]} */
    const edits = [];
    const { section } = text;
    if (show) {
      if (!text.enabled) edits.push({ section, key: 'Enabled', value: '1' });
      if ((!text.enabled || text.textId === '') && text.restore) {
        edits.push({ section, key: 'Text', value: text.restore });
      }
      if (text.restoreInherits && text.inherits !== text.restoreInherits) {
        edits.push({ section, key: 'Inherits', value: text.restoreInherits });
      }
    } else if (text.enabled && text.textId !== '') {
      edits.push({ section, key: 'Text', value: '' });
      if (text.inherited) edits.push({ section, key: 'Inherits', value: '' });
    }
    return edits;
  });
}

/** @typedef {{ section: string, key: 'Text' | 'Enabled' | 'Inherits', value: string }} ButtonTextEdit */

/** Sections que le jeu lit par numéro et peut désactiver (`Enabled = 0`). */
const NUMBERED_SECTION = /(?:Static|Text)\d+$/i;

/**
 * Clé qui masque un élément dans le jeu, ou null s'il ne peut pas l'être :
 * - bouton : `Visible = 0` (hérité par `Inherits`) ;
 * - image fixe ou texte numéroté (`MainStatic3`, `MainText1`) : `Enabled = 0` (non hérité ;
 *   la numérotation continue après une section désactivée) ;
 * - texte d'un bouton : non (il a son propre réglage « Afficher le texte ») ; autres textes
 *   et images (lus un par un par le code de l'écran) : non, le jeu ignore `Enabled`.
 * @param {string} section
 * @param {SelectionKind} kind
 * @param {boolean} isButtonText
 * @returns {'Visible' | 'Enabled' | null}
 */
export function visibilityKey(section, kind, isButtonText) {
  if (kind === 'button') return 'Visible';
  if ((kind === 'static' || kind === 'text') && !isButtonText && NUMBERED_SECTION.test(section)) {
    return 'Enabled';
  }
  return null;
}

/**
 * Liste « Bouton sélectionné » du menu principal : les boutons dans l'ordre de l'écran ; ceux
 * d'un groupe sont réunis sous le nom du groupe, à la place de son premier bouton.
 * @param {import('./api.js').MainButtonChoice[]} buttons
 * @param {import('./api.js').GroupPreview[]} groups
 * @returns {({ kind: 'button', button: import('./api.js').MainButtonChoice } |
 *   { kind: 'group', group: import('./api.js').GroupPreview,
 *     buttons: import('./api.js').MainButtonChoice[] })[]}
 */
export function mainButtonEntries(buttons, groups) {
  /** @type {ReturnType<typeof mainButtonEntries>} */
  const entries = [];
  for (const button of buttons) {
    const group = groups.find((entry) => entry.index === button.parent);
    if (!group) {
      entries.push({ kind: 'button', button });
      continue;
    }
    const known = entries.find((entry) => entry.kind === 'group' && entry.group === group);
    if (known?.kind === 'group') known.buttons.push(button);
    else entries.push({ kind: 'group', group, buttons: [button] });
  }
  return entries;
}
