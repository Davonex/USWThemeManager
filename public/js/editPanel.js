// @ts-check
/**
 * Panneau de l'éditeur (à droite de l'aperçu) : réglages de l'élément sélectionné, et
 * seulement de lui (« Écran » si rien n'est cliqué), en trois onglets comme draw.io : Style,
 * Texte, Organiser. Remplit aussi la colonne de gauche (couleurs et polices du thème).
 * Le panneau ne garde que la sélection et l'onglet : il affiche l'aperçu reçu du serveur
 * (qui contient déjà les modifications en attente) et signale chaque changement.
 * @module editPanel
 */
import {
  availableTabs,
  buttonTextEdits,
  chooseTab,
  groupSetting,
  groupVisibleX,
  hexToIniColor,
  keepRatio,
  kindOfSelection,
  PROPERTY_TABS,
  rgbToHex,
  SCREEN_SELECTION,
  showsButtonText,
  themeKey,
  visibilityKey,
} from './editState.js';
import { t } from './i18n.js';
import { initTabs } from './tabs.js';
import { splitLineBreaks } from './textLines.js';

/** Styles USDX (0 à 3) → clé de traduction (mêmes clés que la typographie). */
const STYLE_KEYS = Object.freeze(['regular', 'bold', 'outline', 'boldHighRes']);
const ALIGN_KEYS = Object.freeze(['left', 'center', 'right']);
const MIN_SIZE = 1;
const MAX_SIZE = 200;
const MIN_POSITION = -2000;
const MAX_POSITION = 2000;
const MAX_REFLECTION_SPACING = 2000;
const MIN_ALPHA = 0;
const MAX_ALPHA = 1;
/** Opacité : flottant 0 à 1, deux décimales au plus (même règle que `src/parsers/themeEdits.js`). */
/** Préfixe des boutons, images et listes dans la liste « Élément ». */
const PICK_LABELS = Object.freeze({
  button: 'edit.pickButton',
  static: 'edit.pickImage',
  selectSlide: 'edit.pickList',
  rating: 'edit.pickRating',
  avatar: 'edit.pickAvatar',
  volumeBar: 'edit.pickList',
  area: 'edit.pickArea',
});
const ALPHA_PATTERN = /^\d+(\.\d{1,2})?$/;

/** @typedef {import('./api.js').ScenePrimitive & { kind: 'text' }} TextPrimitive */
/** @typedef {import('./api.js').EditablePreview} EditablePreview */

/** Affichage de l'image d'un bouton : valeur de `Type` dans le thème → clé de traduction. */
const BUTTON_TYPES = Object.freeze([
  ['Transparent', 'transparent'],
  ['Colorized', 'colorized'],
  ['Plain', 'plain'],
]);

/**
 * @typedef {object} EditPanelElements
 * @property {HTMLElement} panel
 * @property {HTMLSelectElement} background  Image de fond de l'écran affiché.
 * @property {HTMLElement} backgroundTexture  Nom de la texture (« MainBG »).
 * @property {HTMLSelectElement} rating  Image de la note montrée (écran Score).
 * @property {HTMLElement} ratingTexture  Nom de la texture (« Rating_5 »).
 * @property {HTMLElement} ratingHint
 * @property {HTMLElement} screenBackgroundField  Fond de l'écran (masqué sur « Quitter » :
 *   c'est celui du menu principal, à changer dans son onglet).
 * @property {HTMLElement} songBackgroundHint  Lecture du Jukebox : le fond vient de la chanson.
 * @property {HTMLElement} dialogField  Fond de la fenêtre (écran « Quitter » seulement).
 * @property {HTMLSelectElement} dialog
 * @property {HTMLElement} dialogHint  Quelles autres fenêtres utilisent la même image.
 * @property {HTMLElement} dialogTexture
 * @property {HTMLElement} body  Contenu du panneau, masqué quand rien n'est sélectionné.
 * @property {HTMLSelectElement} element  Liste des éléments modifiables de l'écran.
 * @property {HTMLElement} tabList  Onglets Style / Texte / Organiser (`[data-prop-tab]`).
 * @property {HTMLElement[]} blocks  Blocs `[data-for]`, affichés selon le type d'élément.
 * @property {HTMLInputElement} size
 * @property {HTMLInputElement} x
 * @property {HTMLInputElement} y
 * @property {HTMLElement} positionHint  « Relatif au coin du bouton : … ».
 * @property {HTMLButtonElement} parentButton  Lien vers le bouton d'un texte de bouton.
 * @property {HTMLElement} fonts  Liste des polices du jeu (colonne de gauche).
 * @property {HTMLFormElement} fontApply  « Police de tout le thème » (colonne de gauche).
 * @property {HTMLSelectElement} fontApplyFont  Nouvelle police.
 * @property {HTMLSelectElement} fontApplyFrom  Tous les textes, ou ceux d'une police.
 * @property {HTMLSelectElement} color
 * @property {HTMLElement} colorSwatch
 * @property {HTMLSelectElement} align
 * @property {HTMLSelectElement} font
 * @property {HTMLSelectElement} style
 * @property {HTMLInputElement} buttonX
 * @property {HTMLInputElement} buttonY
 * @property {HTMLSelectElement} buttonImage
 * @property {HTMLSelectElement} buttonType
 * @property {HTMLSelectElement} buttonColor
 * @property {HTMLSelectElement} buttonDColor
 * @property {HTMLInputElement} slideSize  Liste de choix : taille des textes (TextSize).
 * @property {HTMLSelectElement} slideColor  Liste de choix : couleur du choix (STColor).
 * @property {HTMLInputElement} buttonW
 * @property {HTMLInputElement} buttonH
 * @property {HTMLInputElement} buttonSelectW
 * @property {HTMLInputElement} buttonSelectH
 * @property {HTMLInputElement} buttonShowText
 * @property {HTMLInputElement} buttonFade
 * @property {HTMLInputElement} buttonReflection
 * @property {HTMLInputElement} buttonReflectionSpacing
 * @property {HTMLInputElement} buttonDeselectReflectionSpacing  Bouton : écart non sélectionné.
 * @property {HTMLInputElement} buttonAlpha
 * @property {HTMLElement} buttonHint
 * @property {HTMLElement} buttonTextHint  « Texte d'origine inconnu ».
 * @property {HTMLElement} buttonTexts  Liens vers les textes du bouton.
 * @property {HTMLInputElement} keepRatio  « Conserver les proportions ».
 * @property {HTMLElement} groupBlock  Bloc « Groupe de boutons » (menu principal).
 * @property {HTMLElement} groupField  Choix du groupe d'un bouton.
 * @property {HTMLSelectElement} buttonGroup
 * @property {HTMLElement} visibleBlock  Bloc « Affichage » (masquer / afficher).
 * @property {HTMLInputElement} visible
 * @property {HTMLElement} visibleHint
 * @property {HTMLElement} colors  Conteneur des couleurs du thème.
 * @property {HTMLElement} noColors  Message « aucune couleur propre ».
 */

/**
 * @typedef {object} EditPanelCallbacks
 * @property {(section: string | null) => void} onSelect
 * @property {(section: string, key: string, value: string) => void} onTextChange
 * @property {(name: string, value: string) => void} onColorChange  value : « R G B ».
 * @property {(texture: string, file: string) => void} onBackgroundChange
 * @property {(section: string, kind: import('./editState.js').ImageKind, file: string) => void}
 *   onButtonImage  Nouvelle image d'un bouton, d'une image fixe ou d'une liste de choix.
 * @property {(section: string, key: string, value: string) => void} onButtonChange  Réglage
 *   d'un bouton (pour ce bouton seulement, pas ceux qui en héritent).
 * @property {(section: string, parent: number) => void} onGroupChange  Groupe d'un bouton du
 *   menu principal (`Parent`, 0 = aucun).
 * @property {(edits: { section: string, key: 'Text' | 'Enabled', value: string }[]) => void}
 *   onButtonTexts  Textes d'un bouton masqués ou réaffichés (buttonTextEdits).
 * @property {(font: number, from: number | null) => void} onFontApply  Changer la police de
 *   tous les textes du thème (from : seulement ceux de cette police, null : tous).
 * @property {(section: string, key: 'Visible' | 'Enabled', visible: boolean) => void}
 *   onVisibleChange  Masquer ou réafficher un élément (jamais supprimé).
 */

/**
 * @param {HTMLSelectElement} select
 * @param {{ value: string, label: string, disabled?: boolean }[]} options
 */
function setOptions(select, options) {
  select.replaceChildren(
    ...options.map(({ value, label, disabled = false }) => {
      const option = document.createElement('option');
      option.value = value;
      option.textContent = label;
      option.disabled = disabled;
      return option;
    }),
  );
}

/** Valeur de l'entrée « Autres couleurs… » (jamais écrite dans le thème). */
const MORE_COLORS = '\u2026more';

/**
 * Liste de couleurs : d'abord celles propres au thème (ex. NA_Principal), puis « Autres
 * couleurs… » qui déplie les autres (couleurs de Modern, du skin…). Sans couleur propre au
 * thème, tout est affiché.
 * @param {HTMLSelectElement} select
 * @param {string} current  Couleur actuelle (vide : couleur RVB directe, pas de nom).
 * @param {import('./api.js').ThemePreview} preview
 */
function fillColorSelect(select, current, preview) {
  const own = Object.keys(preview.themeColors).sort((a, b) => a.localeCompare(b));
  const others = Object.keys(preview.colors)
    .filter((name) => !own.includes(name))
    .sort((a, b) => a.localeCompare(b));
  const isExpanded =
    select.dataset.expanded === '1' ||
    own.length === 0 ||
    (!own.includes(current) && current !== '');
  /** @param {string} name */
  const option = (name) => {
    const element = document.createElement('option');
    element.value = name;
    element.textContent = name;
    return element;
  };
  /** @type {HTMLElement[]} */
  const children = [];
  if (!current) {
    const direct = option('');
    direct.textContent = t('edit.directColor');
    direct.disabled = true;
    children.push(direct);
  }
  if (own.length > 0) {
    const group = document.createElement('optgroup');
    group.label = t('edit.themeColors');
    group.append(...own.map(option));
    children.push(group);
  }
  if (own.length === 0) {
    children.push(...others.map(option));
  } else if (isExpanded) {
    const group = document.createElement('optgroup');
    group.label = t('edit.otherColorsGroup');
    group.append(...others.map(option));
    children.push(group);
  } else {
    const more = option(MORE_COLORS);
    more.textContent = t('edit.moreColors');
    children.push(more);
  }
  select.replaceChildren(...children);
  select.value = current;
}

/**
 * « Autres couleurs… » choisi : déplie la liste (avant les autres écouteurs, qui ne voient
 * pas ce choix) et la rouvre si le navigateur le permet.
 * @param {HTMLSelectElement} select
 * @param {() => import('./api.js').ThemePreview | null} getPreview
 */
function handleMoreColors(select, getPreview) {
  /** Valeur avant le choix de « Autres couleurs… » */
  let previous = '';
  select.addEventListener('focus', () => {
    previous = select.value;
  });
  select.addEventListener(
    'change',
    (event) => {
      if (select.value !== MORE_COLORS) {
        previous = select.value;
        return;
      }
      event.stopImmediatePropagation();
      const preview = getPreview();
      select.dataset.expanded = '1';
      if (preview) fillColorSelect(select, previous, preview);
      try {
        select.showPicker();
      } catch {
        // Ouverture automatique impossible : la liste dépliée s'affichera au prochain clic.
      }
    },
    { capture: true },
  );
}

/**
 * Change la valeur d'un champ, sauf s'il est en cours de saisie (le curseur ne saute pas).
 * @param {HTMLInputElement | HTMLSelectElement} control
 * @param {string} value
 */
function setValue(control, value) {
  if (document.activeElement !== control) control.value = value;
}

/**
 * @param {EditPanelElements} el
 * @param {EditPanelCallbacks} callbacks
 */
export function createEditPanel(el, callbacks) {
  /** Dernier aperçu reçu (listes de couleurs dépliées à la demande). */
  /** @type {import('./api.js').ThemePreview | null} */
  let lastPreview = null;
  for (const select of [el.color, el.buttonColor, el.buttonDColor]) {
    handleMoreColors(select, () => lastPreview);
  }
  /** @type {string | null} */
  let selected = null;
  /** Noms des couleurs affichées : la liste n'est reconstruite que s'ils changent. */
  let colorNames = '';

  /** Textures modifiées par chaque liste (« MainBG », « interface_dialog_background »). */
  const textureOf = new Map();
  /** Bouton ou image fixe sélectionné (null : la sélection est un texte ou l'écran). */
  /** @type {EditablePreview | null} */
  let shownButton = null;
  /** Textes modifiables de l'écran affiché. */
  /** @type {TextPrimitive[]} */
  let shownTexts = [];
  /** Boutons et images fixes de l'écran affiché, par section. */
  /** @type {Map<string, EditablePreview>} */
  const buttonMap = new Map();
  /** Sections des éléments masqués de l'écran affiché. */
  /** @type {Set<string>} */
  const hiddenSections = new Set();
  /** Groupes de boutons de l'écran affiché (menu principal ; vide ailleurs). */
  /** @type {import('./api.js').GroupPreview[]} */
  let shownGroups = [];
  /** Texte de bouton → section de son bouton (lien « Relatif au coin du bouton : … »). */
  /** @type {Map<string, string>} */
  const parentOf = new Map();

  /** Onglet affiché, conservé d'une sélection à l'autre quand il s'applique. */
  /** @type {import('./editState.js').PropertyTab} */
  let currentTab = 'style';
  const tabs = initTabs(el.tabList, {
    attribute: 'prop-tab',
    onSelect: (id) => {
      currentTab = /** @type {import('./editState.js').PropertyTab} */ (id);
    },
  });

  /**
   * Tailles de référence de « Conserver les proportions », prises quand la case est cochée
   * ou qu'un autre élément est sélectionné : les arrondis successifs ne déforment pas l'image.
   * @type {{ section: string, w: number, h: number, selectW: number, selectH: number } | null}
   */
  let ratioBase = null;
  /** @param {EditablePreview} button */
  const takeRatioBase = (button) => {
    ratioBase = {
      section: button.section,
      w: button.w,
      h: button.h,
      selectW: button.selectW,
      selectH: button.selectH,
    };
  };
  el.keepRatio.addEventListener('change', () => {
    if (el.keepRatio.checked && shownButton) takeRatioBase(shownButton);
  });

  /**
   * Réglage de l'élément affiché, sous la clé du thème qui lui correspond (liste de choix :
   * TypeSBG, SBGColor…).
   * @param {string} key  Clé d'un bouton.
   * @param {string} value
   */
  function changeButton(key, value) {
    if (shownButton) {
      callbacks.onButtonChange(shownButton.section, themeKey(shownButton.kind, key), value);
    }
  }

  el.buttonImage.addEventListener('change', () => {
    if (shownButton && el.buttonImage.value) {
      callbacks.onButtonImage(shownButton.section, shownButton.kind, el.buttonImage.value);
    }
  });
  for (const [control, key] of /** @type {const} */ ([
    [el.buttonType, 'Type'],
    [el.buttonColor, 'Color'],
    [el.buttonDColor, 'DColor'],
  ])) {
    control.addEventListener('change', () => {
      if (shownButton && control === el.buttonType) showButtonHint(shownButton, control.value);
      if (shownButton && control.value !== '') {
        changeButton(key, control.value);
      }
    });
  }
  for (const [control, key] of /** @type {const} */ ([
    [el.buttonX, 'X'],
    [el.buttonY, 'Y'],
  ])) {
    control.addEventListener('input', () => {
      const value = Number(control.value);
      const isValid =
        control.value !== '' && Number.isInteger(value) && Math.abs(value) <= MAX_POSITION;
      control.classList.toggle('is-invalid', !isValid);
      if (isValid && shownButton) changeButton(key, String(value));
    });
  }
  // Tailles : [champ, clé, champ associé, clé associée, clés de référence (ce côté, l'autre)].
  for (const [control, key, other, otherKey, base, otherBase] of /** @type {const} */ ([
    [el.buttonW, 'W', el.buttonH, 'H', 'w', 'h'],
    [el.buttonH, 'H', el.buttonW, 'W', 'h', 'w'],
    [el.buttonSelectW, 'SelectW', el.buttonSelectH, 'SelectH', 'selectW', 'selectH'],
    [el.buttonSelectH, 'SelectH', el.buttonSelectW, 'SelectW', 'selectH', 'selectW'],
  ])) {
    control.addEventListener('input', () => {
      const value = Number(control.value);
      const isValid =
        control.value !== '' && Number.isInteger(value) && value >= 0 && value <= MAX_POSITION;
      control.classList.toggle('is-invalid', !isValid);
      if (!isValid || !shownButton) return;
      changeButton(key, String(value));
      // Image de la note : toujours carrée dans le jeu (côté W) ; H = W garde l'image centrée
      // dans sa zone. Un seul champ (le champ H est masqué).
      if (shownButton.kind === 'rating') {
        if (key === 'W') changeButton('H', String(value));
        return;
      }
      if (!el.keepRatio.checked || ratioBase?.section !== shownButton.section) return;
      // Conserver les proportions : l'autre dimension suit (dans la limite des champs).
      const linked = Math.min(
        MAX_POSITION,
        keepRatio(ratioBase[base], ratioBase[otherBase], value),
      );
      other.value = String(linked);
      other.classList.remove('is-invalid');
      changeButton(otherKey, String(linked));
    });
  }
  el.buttonFade.addEventListener('change', () => {
    if (shownButton) {
      changeButton('Fade', el.buttonFade.checked ? '1' : '0');
    }
  });
  el.buttonGroup.addEventListener('change', () => {
    if (shownButton) callbacks.onGroupChange(shownButton.section, Number(el.buttonGroup.value));
  });
  el.buttonReflection.addEventListener('change', () => {
    if (shownButton) {
      callbacks.onButtonChange(
        shownButton.section,
        'Reflection',
        el.buttonReflection.checked ? '1' : '0',
      );
    }
  });
  // Écarts du reflet (entiers de 0 à 2000) : sélectionné, et bouton non sélectionné.
  for (const [input, key] of /** @type {const} */ ([
    [el.buttonReflectionSpacing, 'ReflectionSpacing'],
    [el.buttonDeselectReflectionSpacing, 'DeSelectReflectionSpacing'],
  ])) {
    input.addEventListener('input', () => {
      const value = Number(input.value);
      const isValid =
        input.value !== '' &&
        Number.isInteger(value) &&
        value >= 0 &&
        value <= MAX_REFLECTION_SPACING;
      input.classList.toggle('is-invalid', !isValid);
      if (isValid && shownButton) changeButton(key, String(value));
    });
  }
  el.buttonAlpha.addEventListener('input', () => {
    const value = Number(el.buttonAlpha.value);
    const isValid =
      ALPHA_PATTERN.test(el.buttonAlpha.value) && value >= MIN_ALPHA && value <= MAX_ALPHA;
    el.buttonAlpha.classList.toggle('is-invalid', !isValid);
    if (isValid && shownButton) changeButton('Alpha', String(value));
  });
  // Liste de choix : taille des textes et couleur du choix affiché.
  el.slideSize.addEventListener('input', () => {
    const value = Number(el.slideSize.value);
    const isValid =
      el.slideSize.value !== '' &&
      Number.isInteger(value) &&
      value >= MIN_SIZE &&
      value <= MAX_SIZE;
    el.slideSize.classList.toggle('is-invalid', !isValid);
    if (isValid) changeButton('TextSize', String(value));
  });
  el.slideColor.addEventListener('change', () => {
    if (el.slideColor.value !== '') changeButton('STColor', el.slideColor.value);
  });
  el.buttonShowText.addEventListener('change', () => {
    if (!shownButton) return;
    callbacks.onButtonTexts(buttonTextEdits(shownButton.texts, el.buttonShowText.checked));
  });

  el.fontApply.addEventListener('submit', (event) => {
    event.preventDefault();
    if (el.fontApplyFont.value === '') return;
    const from = el.fontApplyFrom.value;
    callbacks.onFontApply(Number(el.fontApplyFont.value), from === '' ? null : Number(from));
  });
  el.element.addEventListener('change', () => callbacks.onSelect(el.element.value || null));
  el.visible.addEventListener('change', () => {
    const group = selectedGroup();
    if (group) {
      changeButton('X', groupVisibleX(group, el.visible.checked));
      return;
    }
    const key = visibleKey();
    if (selected && key) callbacks.onVisibleChange(selected, key, el.visible.checked);
  });

  /** Clé qui masque l'élément sélectionné (null : il ne peut pas l'être). */
  function visibleKey() {
    if (!selected) return null;
    return visibilityKey(selected, kindOf(selected), parentOf.has(selected));
  }

  /**
   * Groupe de boutons sélectionné (menu principal), sinon null. Il se masque en sortant de
   * l'écran (X), pas par `Visible` que le jeu ignore pour un groupe.
   */
  function selectedGroup() {
    if (!selected) return null;
    const setting = groupSetting(shownGroups, selected, kindOf(selected), 0);
    return setting.kind === 'group' ? setting.group : null;
  }

  /**
   * Bloc « Affichage » de l'élément sélectionné. Un bouton d'un groupe ne se masque pas : le
   * jeu montre tous les boutons du groupe quand il est ouvert.
   */
  function fillVisible() {
    const group = selectedGroup();
    if (group) {
      el.visibleBlock.hidden = false;
      el.visible.checked = !group.hidden;
      el.visible.disabled = false;
      el.visibleHint.textContent = t('edit.visibleHintGroup');
      return;
    }
    const key = visibleKey();
    el.visibleBlock.hidden = key === null;
    if (!selected || key === null) return;
    const inGroup = key === 'Visible' && (buttonMap.get(selected)?.parent ?? 0) !== 0;
    el.visible.checked = !hiddenSections.has(selected);
    el.visible.disabled = inGroup;
    el.visibleHint.textContent = t(inGroup ? 'edit.visibleGroupHint' : `edit.visibleHint${key}`);
  }
  el.parentButton.addEventListener('click', () => {
    if (el.parentButton.value) callbacks.onSelect(el.parentButton.value);
  });
  el.buttonTexts.addEventListener('click', (event) => {
    const link = /** @type {HTMLElement} */ (event.target).closest('button[value]');
    if (link) callbacks.onSelect(/** @type {HTMLButtonElement} */ (link).value);
  });
  // Fond, fond des fenêtres, image d'une note : texture du skin, changée comme un fond.
  for (const select of [el.background, el.dialog, el.rating]) {
    select.addEventListener('change', () => {
      const texture = textureOf.get(select);
      if (texture && select.value) callbacks.onBackgroundChange(texture, select.value);
    });
  }
  el.size.addEventListener('input', () => {
    const size = Number(el.size.value);
    const isValid = Number.isInteger(size) && size >= MIN_SIZE && size <= MAX_SIZE;
    el.size.classList.toggle('is-invalid', !isValid);
    if (isValid && selected) callbacks.onTextChange(selected, 'Size', String(size));
  });
  for (const [control, key] of /** @type {const} */ ([
    [el.x, 'X'],
    [el.y, 'Y'],
  ])) {
    control.addEventListener('input', () => {
      const value = Number(control.value);
      const isValid =
        control.value !== '' &&
        Number.isInteger(value) &&
        value >= MIN_POSITION &&
        value <= MAX_POSITION;
      control.classList.toggle('is-invalid', !isValid);
      if (isValid && selected) callbacks.onTextChange(selected, key, String(value));
    });
  }
  for (const [control, key] of /** @type {const} */ ([
    [el.color, 'Color'],
    [el.align, 'Align'],
    [el.font, 'Font'],
    [el.style, 'Style'],
  ])) {
    control.addEventListener('change', () => {
      if (selected && control.value !== '') callbacks.onTextChange(selected, key, control.value);
    });
  }

  /**
   * Type de l'élément sélectionné : rien, l'écran, un bouton ou une image fixe, un texte.
   * @param {string | null} section
   * @returns {import('./editState.js').SelectionKind}
   */
  function kindOf(section) {
    return kindOfSelection(section, buttonMap.get(section ?? '')?.kind ?? null);
  }

  /**
   * Liste des textes et boutons modifiables de l'écran (une entrée par section).
   * @param {TextPrimitive[]} texts
   * @param {EditablePreview[]} buttons
   */
  function fillElementList(texts, buttons) {
    const sections = new Map();
    const hiddenSuffix = (/** @type {string} */ section) =>
      hiddenSections.has(section) ? ` ${t('edit.hiddenSuffix')}` : '';
    /** Boutons et images : type d'abord (« (bouton) OptionsButtonGame »), le nom reste lisible. */
    const kinds = new Map();
    for (const button of buttons) {
      if (!sections.has(button.section)) {
        sections.set(button.section, '');
        kinds.set(button.section, t(PICK_LABELS[button.kind]));
      }
    }
    for (const text of texts) {
      if (text.section && !sections.has(text.section)) {
        // Sauts de ligne du jeu (« \n ») montrés « / » dans la liste.
        sections.set(text.section, splitLineBreaks(text.text).join(' / '));
      }
    }
    setOptions(el.element, [
      { value: '', label: t('edit.noElement') },
      { value: SCREEN_SELECTION, label: t('edit.screenElement') },
      ...[...sections].map(([section, text]) => ({
        value: section,
        label:
          (kinds.has(section)
            ? `${kinds.get(section)} ${section}`
            : text
              ? `${section} — ${text}`
              : section) + hiddenSuffix(section),
      })),
    ]);
    el.element.value =
      selected === SCREEN_SELECTION || (selected && sections.has(selected)) ? selected : '';
  }

  /**
   * Champs du texte sélectionné.
   * @param {TextPrimitive | null} text
   * @param {import('./api.js').ThemePreview} preview
   */
  function fillFields(text, preview) {
    fillColorSelect(el.color, text?.colorName ?? '', preview);
    setOptions(
      el.align,
      ALIGN_KEYS.map((key, index) => ({ value: String(index), label: t(`edit.align.${key}`) })),
    );
    setOptions(
      el.font,
      (preview.fontNames.length ? preview.fontNames : ['0']).map((name, index) => ({
        value: String(index),
        label: name,
      })),
    );
    setOptions(
      el.style,
      STYLE_KEYS.map((key, index) => ({
        value: String(index),
        label: t(`typography.styles.${key}`),
      })),
    );
    if (!text) {
      el.size.value = '';
      el.x.value = '';
      el.y.value = '';
      el.positionHint.hidden = true;
      el.colorSwatch.style.backgroundColor = 'transparent';
      return;
    }
    setValue(el.size, String(text.size));
    // Valeurs écrites dans le thème : relatives au coin du bouton pour un texte de bouton.
    setValue(el.x, String(Math.round(text.themeX ?? text.x)));
    setValue(el.y, String(Math.round(text.themeY ?? text.y)));
    // Texte de bouton : X / Y relatifs au coin du bouton, avec un lien pour sélectionner ce bouton.
    const parent = parentOf.get(text.section) ?? '';
    el.positionHint.hidden = !text.relative;
    el.parentButton.value = parent;
    el.parentButton.textContent = parent;
    el.parentButton.hidden = !parent;
    el.align.value = String(text.align);
    el.font.value = String(text.font);
    el.style.value = String(text.style);
    const [r, g, b] = text.color.map((c) => Math.round(c * 255));
    el.colorSwatch.style.backgroundColor = `rgb(${r} ${g} ${b})`;
  }

  /**
   * Note sous le groupe Image : effet du mode d'affichage choisi (le jeu traite l'image
   * différemment selon le mode), rôle des deux couleurs pour un bouton, image du skin.
   * @param {{ kind: string, texture: string }} element
   * @param {string} type  Valeur de `Type` (Plain, Transparent, Colorized).
   */
  function showButtonHint(element, type) {
    const key = BUTTON_TYPES.find(([value]) => value === type)?.[1] ?? 'plain';
    el.buttonHint.textContent = [
      t(`edit.buttonTypeHints.${key}`),
      ...(element.kind === 'static' ? [] : [t('edit.buttonColorsHint')]),
      ...(element.kind === 'selectSlide' ? [t('edit.selectSlideHint')] : []),
      t('edit.buttonHint', { texture: element.texture }),
    ].join(' ');
  }

  /**
   * Réglages du bouton ou de l'image fixe sélectionné (Style : image, affichage, couleurs ;
   * Texte : textes du bouton ; Organiser : position, tailles).
   * @param {EditablePreview | null} button
   * @param {import('./api.js').ThemePreview} preview
   * @param {import('./api.js').BackgroundChoice[]} images
   */
  function fillButton(button, preview, images) {
    shownButton = button;
    if (!button) return;
    if (ratioBase?.section !== button.section) takeRatioBase(button);
    const isButton = button.kind === 'button';
    setValue(el.buttonX, String(button.x));
    setValue(el.buttonY, String(button.y));
    fillImageSelect(
      el.buttonImage,
      document.createElement('span'),
      { texture: button.texture, file: button.file },
      images,
    );
    setOptions(
      el.buttonType,
      BUTTON_TYPES.map(([value, key]) => ({ value, label: t(`edit.buttonTypes.${key}`) })),
    );
    el.buttonType.value = BUTTON_TYPES.find(([, key]) => key === button.type)?.[0] ?? 'Plain';
    fillColorSelect(el.buttonColor, button.colorName, preview);
    fillColorSelect(el.buttonDColor, button.dColorName, preview);
    setValue(el.buttonW, String(button.w));
    setValue(el.buttonH, String(button.h));
    setValue(el.buttonSelectW, String(button.selectW));
    setValue(el.buttonSelectH, String(button.selectH));
    el.buttonFade.checked = button.fade;
    el.buttonReflection.checked = button.reflection;
    setValue(el.buttonReflectionSpacing, String(button.reflectionSpacing));
    setValue(
      el.buttonDeselectReflectionSpacing,
      String(button.deselectReflectionSpacing ?? button.reflectionSpacing),
    );
    setValue(el.buttonAlpha, String(button.alpha));
    if (button.optionText) {
      setValue(el.slideSize, String(button.optionText.size));
      fillColorSelect(el.slideColor, button.optionText.colorName, preview);
    }
    const isShown = showsButtonText(button.texts);
    // Réaffichable : chaque texte retrouve une valeur (la sienne, ou en réactivant sa section).
    const canRestore =
      button.texts.length > 0 && button.texts.every((text) => text.restore || !text.enabled);
    el.buttonShowText.checked = isShown;
    el.buttonShowText.disabled = button.texts.length === 0 || (!isShown && !canRestore);
    showButtonHint(button, el.buttonType.value);
    el.buttonTextHint.hidden = !isButton || isShown || canRestore;
    el.buttonTextHint.textContent = t('edit.buttonNoRestore');
    fillGroup(button);
    // Liens vers les textes du bouton ; un texte masqué (non dessiné) ne peut pas être sélectionné.
    el.buttonTexts.replaceChildren(
      ...button.texts.map(({ section }) => {
        const item = document.createElement('li');
        const link = document.createElement('button');
        link.type = 'button';
        link.className = 'prop-link';
        link.value = section;
        const shown = shownTexts.find((text) => text.section === section);
        link.textContent = shown?.text ? `${section} — ${shown.text}` : section;
        link.disabled = !shown;
        item.append(link);
        return item;
      }),
    );
  }

  /**
   * Bloc « Groupe de boutons » (menu principal seulement) : groupe du bouton. Un groupe
   * sélectionné n'a pas ce bloc : il se masque par la case « Visible » (fillVisible).
   * @param {EditablePreview} button
   */
  function fillGroup(button) {
    const setting = groupSetting(shownGroups, button.section, button.kind, button.parent ?? 0);
    el.groupBlock.hidden = setting.kind !== 'member';
    if (setting.kind !== 'member') return;
    setOptions(el.buttonGroup, [
      { value: '0', label: t('edit.buttonGroupNone') },
      ...shownGroups.map((group) => ({
        value: String(group.index),
        label: `${group.label} (${group.index})`,
      })),
    ]);
    el.buttonGroup.value = String(setting.parent);
  }

  /**
   * Ligne « sélecteur de couleur + nom + valeur ».
   * @param {string} name
   */
  function colorRow(name) {
    const row = document.createElement('label');
    row.className = 'color-editor';
    const input = document.createElement('input');
    input.type = 'color';
    input.className = 'form-control form-control-color';
    input.dataset.color = name;
    const label = document.createElement('span');
    label.className = 'color-editor-label';
    const values = document.createElement('span');
    values.className = 'color-editor-values';
    label.append(name, values);
    row.append(input, label);
    input.addEventListener('input', () => {
      const value = hexToIniColor(input.value);
      if (!value) return;
      values.textContent = value;
      callbacks.onColorChange(name, value);
    });
    return row;
  }

  /**
   * Couleurs de la section [Colors] du thème : d'abord celles propres au thème (NA_…),
   * puis les autres (copiées du thème de base) dans un bloc repliable.
   * @param {Record<string, [number, number, number]>} colors
   * @param {string[]} ownNames  Couleurs propres au thème.
   */
  function fillColors(colors, ownNames) {
    const names = Object.keys(colors);
    const own = names.filter((name) => ownNames.includes(name));
    const others = names.filter((name) => !ownNames.includes(name));
    el.noColors.hidden = names.length > 0;
    const signature = `${own.join(',')}|${others.join(',')}`;
    // Pendant un réglage (sélecteur de couleur actif), les lignes ne bougent pas : une couleur
    // héritée qui change de valeur rejoint le haut de la liste au prochain aperçu.
    if (signature !== colorNames && !el.colors.contains(document.activeElement)) {
      colorNames = signature;
      const wasOpen = el.colors.querySelector('details')?.open ?? false;
      const children = own.map(colorRow);
      if (others.length > 0) {
        const more = document.createElement('details');
        more.className = 'edit-more-colors';
        // Pas de couleur propre : les autres sont les seules, on les montre ; sinon le bloc
        // reste comme l'utilisateur l'a laissé.
        more.open = own.length === 0 || wasOpen;
        const summary = document.createElement('summary');
        summary.textContent = t('edit.otherColors', { n: others.length });
        more.append(summary, ...others.map(colorRow));
        children.push(more);
      }
      el.colors.replaceChildren(...children);
    }
    for (const input of el.colors.querySelectorAll('input[type="color"]')) {
      const color = colors[/** @type {HTMLInputElement} */ (input).dataset.color ?? ''];
      if (!color || document.activeElement === input) continue;
      /** @type {HTMLInputElement} */ (input).value = rgbToHex(color);
      const values = input.parentElement?.querySelector('.color-editor-values');
      if (values) values.textContent = color.join(' ');
    }
  }

  /**
   * Liste d'images regroupées par dossier ; l'image actuelle est sélectionnée (ajoutée si elle
   * ne suit pas la convention de nommage).
   * @param {HTMLSelectElement} select
   * @param {HTMLElement} label  Reçoit le nom de la texture.
   * @param {{ texture: string, file: string | null } | null} target
   * @param {import('./api.js').BackgroundChoice[]} choices
   */
  function fillImageSelect(select, label, target, choices) {
    textureOf.set(select, target?.texture ?? null);
    select.disabled = !target;
    label.textContent = target ? `(${target.texture})` : '';
    if (document.activeElement === select) return;
    const current = target?.file ?? '';
    /** @type {Map<string, import('./api.js').BackgroundChoice[]>} */
    const groups = new Map();
    for (const choice of choices) {
      groups.set(choice.folder, [...(groups.get(choice.folder) ?? []), choice]);
    }
    /** @type {HTMLElement[]} */
    const children = [];
    if (current && !choices.some((choice) => choice.value === current)) {
      const option = document.createElement('option');
      option.value = current;
      option.textContent = current;
      children.push(option);
    }
    for (const [folder, entries] of groups) {
      const group = document.createElement('optgroup');
      group.label = folder || t('edit.themesFolder');
      for (const entry of entries) {
        const option = document.createElement('option');
        option.value = entry.value;
        // Nom du fichier seul : le dossier est le titre du groupe.
        option.textContent = entry.value.split('/').pop() ?? entry.value;
        group.append(option);
      }
      children.push(group);
    }
    select.replaceChildren(...children);
    select.value = current;
  }

  /**
   * Image de la note montrée (écran Score) : fichier de `Rating_<n>` dans le skin.
   * @param {import('./api.js').EditablePreview | null} rating  null : autre sélection.
   * @param {import('./api.js').ThemePreview} preview
   * @param {import('./api.js').BackgroundChoice[]} images  Images PNG du skin.
   */
  function fillRating(rating, preview, images) {
    fillImageSelect(
      el.rating,
      el.ratingTexture,
      rating ? { texture: rating.texture, file: rating.file } : null,
      images,
    );
    const index = Number(rating?.texture.replace('Rating_', ''));
    el.ratingHint.textContent = rating
      ? t('edit.ratingHint', { rating: preview.scoreRatings[index] ?? rating.texture })
      : '';
  }

  /**
   * Polices du jeu (fonts.ini), dans l'ordre : le numéro est la valeur de « Font = ».
   * @param {string[]} names
   */
  function fillFonts(names) {
    const signature = names.join('\n');
    if (el.fonts.dataset.signature === signature) return;
    el.fonts.dataset.signature = signature;
    // Listes de « Police de tout le thème » : la police choisie reste choisie ; par défaut la
    // dernière (souvent celle qu'on vient d'importer) et seulement les textes en police 0.
    const font = el.fontApplyFont.value;
    const from = el.fontApplyFrom.value;
    setOptions(
      el.fontApplyFont,
      names.map((name, index) => ({ value: String(index), label: `${index} — ${name}` })),
    );
    setOptions(el.fontApplyFrom, [
      { value: '', label: t('fontApply.all') },
      ...names.map((name, index) => ({
        value: String(index),
        label: t('fontApply.only', { n: index, name }),
      })),
    ]);
    el.fontApplyFont.value =
      font !== '' && Number(font) < names.length ? font : String(names.length - 1);
    el.fontApplyFrom.value = from === '' || Number(from) < names.length ? from : '';
    if (font === '' && names.length > 0) el.fontApplyFrom.value = '0';
    el.fontApply.hidden = names.length === 0;
    el.fonts.replaceChildren(
      ...names.map((name) => {
        const item = document.createElement('li');
        item.textContent = name;
        return item;
      }),
    );
  }

  /** Texte complet de chaque liste en info-bulle (liste trop étroite pour le nom entier). */
  function showFullTexts() {
    for (const select of el.panel.querySelectorAll('select')) {
      select.title = select.selectedOptions[0]?.textContent ?? '';
    }
  }
  el.panel.addEventListener('change', showFullTexts);

  return {
    /** Texte sélectionné (section du thème), ou null. */
    selected: () => selected,
    /**
     * Bouton ou image fixe de l'écran affiché (null : pas une image modifiable).
     * @param {string} section
     */
    editable: (section) => buttonMap.get(section) ?? null,
    /**
     * Position écrite dans le thème d'un élément déplaçable à la souris (bouton, image fixe ou
     * texte ; relative au coin du bouton pour un texte de bouton), ou null.
     * @param {string} section
     * `baseX` / `baseY` : écart entre la position à l'écran et la valeur écrite (position du
     * bouton pour un texte de bouton, sinon 0) ; sert au magnétisme de la grille.
     * @returns {{ kind: 'image' | 'text', x: number, y: number, baseX: number, baseY: number }
     *   | null}
     */
    /**
     * Type de l'image modifiable de cette section (bouton, image fixe, liste), null sinon.
     * @param {string} section
     * @returns {import('./editState.js').ImageKind | null}
     */
    imageKind(section) {
      return buttonMap.get(section)?.kind ?? null;
    },
    position(section) {
      const image = buttonMap.get(section);
      if (image) return { kind: 'image', x: image.x, y: image.y, baseX: 0, baseY: 0 };
      const text = shownTexts.find((element) => element.section === section);
      if (!text) return null;
      const x = Math.round(text.themeX ?? text.x);
      const y = Math.round(text.themeY ?? text.y);
      return {
        kind: 'text',
        x,
        y,
        baseX: Math.round(text.x) - x,
        baseY: Math.round(text.y) - y,
      };
    },
    /** @param {string | null} section */
    select(section) {
      selected = section;
    },
    /**
     * Élément masqué dans le jeu (dessiné seulement avec « Montrer les éléments masqués »).
     * @param {string} section
     */
    isHidden: (section) => hiddenSections.has(section),
    /**
     * Touche Suppr : masque l'élément sélectionné s'il peut l'être (comme décocher Visible).
     * @returns {boolean} true : masqué.
     */
    hideSelected() {
      const group = selectedGroup();
      if (group) {
        if (group.hidden) return false;
        el.visible.checked = false;
        changeButton('X', groupVisibleX(group, false));
        return true;
      }
      const key = visibleKey();
      if (!selected || !key || el.visible.disabled || hiddenSections.has(selected)) return false;
      el.visible.checked = false;
      callbacks.onVisibleChange(selected, key, false);
      return true;
    },
    /**
     * Met le panneau à jour avec l'aperçu courant.
     * @param {import('./api.js').ThemePreview} preview
     * @param {import('./api.js').ScenePrimitive[]} elements  Éléments de l'écran affiché.
     * @param {import('./api.js').ScreenPreview | null} screen
     * @param {{ screen: import('./api.js').BackgroundChoice[],
     *   popup: import('./api.js').BackgroundChoice[],
     *   button: import('./api.js').BackgroundChoice[] }} backgrounds
     */
    update(preview, elements, screen, backgrounds) {
      lastPreview = preview;
      shownGroups = screen?.groups ?? [];
      fillImageSelect(
        el.background,
        el.backgroundTexture,
        screen?.texture ? { texture: screen.texture, file: screen.file } : null,
        backgrounds.screen,
      );
      el.dialogField.hidden = !screen?.dialog;
      if (screen?.dialog) el.dialogHint.textContent = t(`edit.dialogHint.${screen.dialog.usedBy}`);
      el.screenBackgroundField.hidden = Boolean(screen?.dialog || screen?.songBackground);
      el.songBackgroundHint.hidden = !screen?.songBackground;
      fillImageSelect(el.dialog, el.dialogTexture, screen?.dialog ?? null, backgrounds.popup);
      const texts = /** @type {TextPrimitive[]} */ (
        elements.filter((element) => element.kind === 'text' && element.section)
      );
      shownTexts = texts;
      hiddenSections.clear();
      for (const element of elements) {
        const section =
          element.kind === 'image'
            ? element.editable?.section
            : element.kind === 'text'
              ? element.section
              : null;
        if (element.hidden && section) hiddenSections.add(section);
      }
      buttonMap.clear();
      for (const element of elements) {
        if (element.kind === 'image' && element.editable) {
          buttonMap.set(element.editable.section, element.editable);
        }
      }
      const buttons = [...buttonMap.values()];
      parentOf.clear();
      for (const button of buttons) {
        for (const text of button.texts) parentOf.set(text.section, button.section);
      }
      // Section absente de cet écran (changement d'écran) : plus rien de sélectionné.
      if (
        selected &&
        selected !== SCREEN_SELECTION &&
        !texts.some((text) => text.section === selected) &&
        !buttonMap.has(selected)
      ) {
        selected = null;
      }
      // Seul l'élément sélectionné est réglable : blocs de son type, onglets qui s'y appliquent.
      const kind = kindOf(selected);
      el.body.hidden = kind === 'none';
      for (const block of el.blocks) {
        block.hidden = !(block.dataset.for ?? '').split(' ').includes(kind);
      }
      const enabled = availableTabs(kind);
      for (const tab of PROPERTY_TABS) {
        tabs.setEnabled(tab, enabled.includes(tab));
      }
      currentTab = chooseTab(currentTab, kind);
      tabs.select(currentTab);
      fillElementList(texts, buttons);
      fillVisible();
      fillFields(texts.find((text) => text.section === selected) ?? null, preview);
      const shown = selected ? (buttonMap.get(selected) ?? null) : null;
      const rating = shown?.kind === 'rating' ? shown : null;
      // Image de la note : X, Y et taille passent par les champs du bloc « Taille / Position ».
      fillButton(shown, preview, backgrounds.button);
      fillRating(rating, preview, backgrounds.button);
      fillColors(preview.editableColors, Object.keys(preview.themeColors));
      fillFonts(preview.fontNames);
      showFullTexts();
    },
    /** Après un changement de langue : les listes seront retraduites au prochain `update`. */
    reset() {
      colorNames = '';
      for (const select of [el.color, el.buttonColor, el.buttonDColor, el.slideColor]) {
        delete select.dataset.expanded;
      }
      el.colors.replaceChildren();
      // Listes des polices retraduites (« Tous les textes ») au prochain `update`.
      delete el.fonts.dataset.signature;
    },
  };
}
