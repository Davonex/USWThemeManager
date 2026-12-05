// @ts-check
/**
 * Panneau de l'éditeur (à droite de l'aperçu) : propriétés du texte sélectionné et couleurs
 * propres au thème. Le panneau ne garde aucun état : il affiche l'aperçu reçu du serveur
 * (qui contient déjà les modifications en attente) et signale chaque changement.
 * @module editPanel
 */
import { hexToIniColor, rgbToHex } from './editState.js';
import { t } from './i18n.js';

/** Styles USDX (0 à 3) → clé de traduction (mêmes clés que la typographie). */
const STYLE_KEYS = Object.freeze(['regular', 'bold', 'outline', 'boldHighRes']);
const ALIGN_KEYS = Object.freeze(['left', 'center', 'right']);
const MIN_SIZE = 1;
const MAX_SIZE = 200;
const MIN_POSITION = -2000;
const MAX_POSITION = 2000;

/** @typedef {import('./api.js').ScenePrimitive & { kind: 'text' }} TextPrimitive */

/**
 * @typedef {object} EditPanelElements
 * @property {HTMLElement} panel
 * @property {HTMLSelectElement} background  Image de fond de l'écran affiché.
 * @property {HTMLElement} backgroundTexture  Nom de la texture (« MainBG »).
 * @property {HTMLElement} screenBackgroundField  Fond de l'écran (masqué sur « Quitter » :
 *   c'est celui du menu principal, à changer dans son onglet).
 * @property {HTMLElement} dialogField  Fond de la fenêtre (écran « Quitter » seulement).
 * @property {HTMLSelectElement} dialog
 * @property {HTMLElement} dialogHint  Quelles autres fenêtres utilisent la même image.
 * @property {HTMLElement} dialogTexture
 * @property {HTMLSelectElement} element  Liste des textes modifiables de l'écran.
 * @property {HTMLFieldSetElement} fields
 * @property {HTMLInputElement} size
 * @property {HTMLInputElement} x
 * @property {HTMLInputElement} y
 * @property {HTMLElement} positionHint  « Relatif au coin du bouton ».
 * @property {HTMLElement} fonts  Liste des polices du jeu (colonne de gauche).
 * @property {HTMLSelectElement} color
 * @property {HTMLElement} colorSwatch
 * @property {HTMLSelectElement} align
 * @property {HTMLSelectElement} font
 * @property {HTMLSelectElement} style
 * @property {HTMLElement} colors  Conteneur des couleurs du thème.
 * @property {HTMLElement} noColors  Message « aucune couleur propre ».
 */

/**
 * @typedef {object} EditPanelCallbacks
 * @property {(section: string | null) => void} onSelect
 * @property {(section: string, key: string, value: string) => void} onTextChange
 * @property {(name: string, value: string) => void} onColorChange  value : « R G B ».
 * @property {(texture: string, file: string) => void} onBackgroundChange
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
  /** @type {string | null} */
  let selected = null;
  /** Noms des couleurs affichées : la liste n'est reconstruite que s'ils changent. */
  let colorNames = '';

  /** Textures modifiées par chaque liste (« MainBG », « interface_dialog_background »). */
  const textureOf = new Map();

  el.element.addEventListener('change', () => callbacks.onSelect(el.element.value || null));
  for (const select of [el.background, el.dialog]) {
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
   * Liste des textes modifiables de l'écran (une entrée par section).
   * @param {TextPrimitive[]} texts
   */
  function fillElementList(texts) {
    const sections = new Map();
    for (const text of texts) {
      if (text.section && !sections.has(text.section)) sections.set(text.section, text.text);
    }
    setOptions(el.element, [
      { value: '', label: t('edit.pickText') },
      ...[...sections].map(([section, text]) => ({
        value: section,
        label: text ? `${section} — ${text}` : section,
      })),
    ]);
    el.element.value = selected && sections.has(selected) ? selected : '';
  }

  /**
   * Champs du texte sélectionné.
   * @param {TextPrimitive | null} text
   * @param {import('./api.js').ThemePreview} preview
   */
  function fillFields(text, preview) {
    el.fields.disabled = !text;
    const usable = Object.keys(preview.colors).sort((a, b) => a.localeCompare(b));
    setOptions(el.color, [
      ...(text && !text.colorName
        ? [{ value: '', label: t('edit.directColor'), disabled: true }]
        : []),
      ...usable.map((name) => ({ value: name, label: name })),
    ]);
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
    el.positionHint.hidden = !text.relative;
    el.color.value = text.colorName;
    el.align.value = String(text.align);
    el.font.value = String(text.font);
    el.style.value = String(text.style);
    const [r, g, b] = text.color.map((c) => Math.round(c * 255));
    el.colorSwatch.style.backgroundColor = `rgb(${r} ${g} ${b})`;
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
    if (signature !== colorNames) {
      colorNames = signature;
      const children = own.map(colorRow);
      if (others.length > 0) {
        const more = document.createElement('details');
        more.className = 'edit-more-colors';
        // Pas de couleur propre : les autres sont les seules, on les montre.
        more.open = own.length === 0;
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
   * Polices du jeu (fonts.ini), dans l'ordre : le numéro est la valeur de « Font = ».
   * @param {string[]} names
   */
  function fillFonts(names) {
    const signature = names.join('\n');
    if (el.fonts.dataset.signature === signature) return;
    el.fonts.dataset.signature = signature;
    el.fonts.replaceChildren(
      ...names.map((name) => {
        const item = document.createElement('li');
        item.textContent = name;
        return item;
      }),
    );
  }

  return {
    /** @param {boolean} visible */
    show(visible) {
      el.panel.hidden = !visible;
    },
    /** Texte sélectionné (section du thème), ou null. */
    selected: () => selected,
    /** @param {string | null} section */
    select(section) {
      selected = section;
    },
    /**
     * Met le panneau à jour avec l'aperçu courant.
     * @param {import('./api.js').ThemePreview} preview
     * @param {import('./api.js').ScenePrimitive[]} elements  Éléments de l'écran affiché.
     * @param {import('./api.js').ScreenPreview | null} screen
     * @param {{ screen: import('./api.js').BackgroundChoice[],
     *   popup: import('./api.js').BackgroundChoice[] }} backgrounds
     */
    update(preview, elements, screen, backgrounds) {
      fillImageSelect(
        el.background,
        el.backgroundTexture,
        screen?.texture ? { texture: screen.texture, file: screen.file } : null,
        backgrounds.screen,
      );
      el.dialogField.hidden = !screen?.dialog;
      if (screen?.dialog) el.dialogHint.textContent = t(`edit.dialogHint.${screen.dialog.usedBy}`);
      el.screenBackgroundField.hidden = Boolean(screen?.dialog);
      fillImageSelect(el.dialog, el.dialogTexture, screen?.dialog ?? null, backgrounds.popup);
      const texts = /** @type {TextPrimitive[]} */ (
        elements.filter((element) => element.kind === 'text' && element.section)
      );
      if (selected && !texts.some((text) => text.section === selected)) selected = null;
      fillElementList(texts);
      fillFields(texts.find((text) => text.section === selected) ?? null, preview);
      fillColors(preview.editableColors, Object.keys(preview.themeColors));
      fillFonts(preview.fontNames);
    },
    /** Après un changement de langue : les listes seront retraduites au prochain `update`. */
    reset() {
      colorNames = '';
      el.colors.replaceChildren();
    },
  };
}
