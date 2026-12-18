// @ts-check
/**
 * Sélecteurs Thème / Skin / Couleur / Langue du jeu. Le choix est mémorisé dans le navigateur.
 * Thème et skin sont dans la fenêtre « Ouvrir un thème » : rien n'est chargé avant
 * `applyThemeChoice` (bouton Ouvrir). Teinte et langue du jeu s'appliquent tout de suite.
 * @module themeSelectors
 */
import { getLanguage, t } from './i18n.js';

/** Teintes proposées par USDX (UIni.pas), dans l'ordre du jeu. */
export const SKIN_COLORS = Object.freeze([
  'Blue',
  'Green',
  'Pink',
  'Red',
  'Violet',
  'Orange',
  'Yellow',
  'Brown',
  'Black',
]);
const STORAGE_KEY = 'uswtm.selection';
/** Langue du jeu proposée par défaut selon la langue de l'interface. */
const GAME_LANGUAGE_BY_UI = Object.freeze({ en: 'English', fr: 'French' });
const DEFAULT_GAME_LANGUAGE = 'English';

/** @typedef {{ theme: string, skin: string, color: string, lang: string }} Selection */
/** @typedef {import('./api.js').ThemeSummary} ThemeSummary */

/** @returns {Partial<Selection>} */
function readStoredSelection() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}');
  } catch {
    return {};
  }
}

/** @param {Selection} selection */
function storeSelection(selection) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(selection));
  } catch {
    // sans conséquence : le choix par défaut sera repris la prochaine fois
  }
}

/**
 * Remplace les options d'un <select>.
 * @param {HTMLSelectElement} select
 * @param {{ value: string, label: string }[]} options
 * @param {string} value  Valeur à sélectionner si elle existe.
 */
function fillSelect(select, options, value) {
  select.replaceChildren(
    ...options.map((option) => {
      const element = document.createElement('option');
      element.value = option.value;
      element.textContent = option.label;
      return element;
    }),
  );
  if (options.some((option) => option.value === value)) select.value = value;
}

/**
 * Libellé d'un thème ignoré par USDX, avec la raison (le détail s'affiche dans les
 * avertissements quand on le sélectionne).
 * @param {import('./api.js').ThemeSummary} entry
 */
function ignoredLabel(entry) {
  const codes = new Set(entry.warnings.map((warning) => warning.code));
  const key = codes.has('THEME_VERSION_UNSUPPORTED')
    ? 'selectors.ignoredVersion'
    : codes.has('THEME_WITHOUT_SKIN')
      ? 'selectors.ignoredNoSkin'
      : 'selectors.ignoredTheme';
  return t(key, { name: entry.name });
}

/**
 * @param {object} elements
 * @param {HTMLSelectElement} elements.theme
 * @param {HTMLSelectElement} elements.skin
 * @param {HTMLSelectElement} elements.color
 * @param {HTMLSelectElement} elements.lang  Langue des textes du jeu dans l'aperçu.
 * @param {(selection: Selection) => void} onChange
 * @param {() => Promise<boolean>} [beforeThemeChange]  Demandé par `applyThemeChoice` avant de
 *   changer de thème ou de skin (les modifications en attente les concernent) : false = le
 *   choix précédent revient.
 */
export function createThemeSelectors({ theme, skin, color, lang }, onChange, beforeThemeChange) {
  /** @type {ThemeSummary[]} */
  let themes = [];
  /** Dernier choix transmis à `onChange` (rétabli si le changement est refusé). */
  let shown = { theme: '', skin: '' };

  const current = () => ({
    theme: theme.value,
    skin: skin.value,
    color: color.value,
    lang: lang.value,
  });
  const findTheme = () => themes.find((entry) => entry.name === theme.value);

  /** Liste des skins du thème choisi ; la teinte suit le skin si `useSkinColor`. */
  function refreshSkins(preferredSkin = '', useSkinColor = true) {
    const entry = findTheme();
    const skins = entry?.skins ?? [];
    fillSelect(
      skin,
      skins.map((s) => ({ value: s.name, label: s.name })),
      preferredSkin || entry?.defaultSkin || '',
    );
    const skinColor = skins.find((s) => s.name === skin.value)?.defaultColor;
    if (useSkinColor && skinColor) color.value = skinColor;
  }

  function fillColors() {
    const value = color.value;
    fillSelect(
      color,
      SKIN_COLORS.map((name) => ({ value: name, label: t(`colors.${name}`) })),
      value || 'Blue',
    );
  }

  function emit() {
    const selection = current();
    shown = { theme: selection.theme, skin: selection.skin };
    storeSelection(selection);
    onChange(selection);
  }

  /**
   * Pendant la question, les listes montrent le thème et le skin encore affichés (un
   * enregistrement ou un abandon relit l'aperçu de ceux-là) ; le nouveau choix n'est appliqué
   * qu'ensuite, par l'appelant.
   * @returns {Promise<boolean>} false : changement refusé.
   */
  async function confirmChange() {
    if (!beforeThemeChange) return true;
    theme.value = shown.theme;
    refreshSkins(shown.skin, false);
    return beforeThemeChange();
  }

  // Fenêtre « Ouvrir un thème » : changer de thème ne fait que proposer ses skins.
  theme.addEventListener('change', () => refreshSkins('', false));
  color.addEventListener('change', emit);
  lang.addEventListener('change', emit);

  return {
    /**
     * Charge la liste des thèmes et des langues du jeu, et restaure le dernier choix.
     * @param {ThemeSummary[]} list
     * @param {string[]} gameLanguages
     */
    setThemes(list, gameLanguages) {
      themes = list;
      const stored = readStoredSelection();
      const uiLanguage =
        GAME_LANGUAGE_BY_UI[/** @type {keyof typeof GAME_LANGUAGE_BY_UI} */ (getLanguage())];
      fillSelect(
        lang,
        gameLanguages.map((name) => ({ value: name, label: name })),
        stored.lang ?? uiLanguage ?? DEFAULT_GAME_LANGUAGE,
      );
      lang.disabled = gameLanguages.length === 0;
      fillColors();
      fillSelect(
        theme,
        themes.map((entry) => ({
          value: entry.name,
          label: entry.isUsable ? entry.name : ignoredLabel(entry),
        })),
        stored.theme ?? '',
      );
      refreshSkins(stored.skin ?? '', !stored.color);
      if (stored.color && SKIN_COLORS.includes(stored.color)) color.value = stored.color;
      for (const select of [theme, skin, color]) select.disabled = themes.length === 0;
      if (themes.length > 0) emit();
    },
    /**
     * Thème à choisir au prochain `setThemes` (après « Enregistrer sous » ou « Nouveau »).
     * @param {string} name
     * @param {string} [skinName]  Skin à ouvrir ('' : le skin par défaut du thème) ; par
     *   défaut celui affiché (Enregistrer sous copie les skins sous le même nom).
     */
    rememberTheme(name, skinName = skin.value) {
      storeSelection({ ...current(), theme: name, skin: skinName });
    },
    /** Retraduit les noms de teintes (changement de langue). */
    translate() {
      fillColors();
    },
    /**
     * Active ou désactive le sélecteur « Couleur » (sans effet sur certains thèmes).
     * @param {boolean} isUseful
     */
    setColorUseful(isUseful) {
      color.disabled = !isUseful || themes.length === 0;
      // Sans effet : presque invisible, mais garde sa place (la barre ne bouge pas).
      color.closest('.toolbar-field')?.classList.toggle('is-unused', !isUseful);
    },
    current,
    /**
     * Nombre de skins d'un thème (ils partagent le dossier du thème).
     * @param {string} name
     * @returns {number}
     */
    skinCount(name) {
      return themes.find((entry) => entry.name === name)?.skins.length ?? 0;
    },
    /**
     * Bouton « Ouvrir » : applique le thème et le skin choisis dans les listes, après la
     * question sur les modifications en attente.
     * @returns {Promise<boolean>} false : changement refusé, les listes reviennent au choix
     *   affiché.
     */
    async applyThemeChoice() {
      const wanted = { theme: theme.value, skin: skin.value };
      if (wanted.theme === shown.theme && wanted.skin === shown.skin) return true;
      if (!(await confirmChange())) return false;
      theme.value = wanted.theme;
      refreshSkins(wanted.skin);
      emit();
      return true;
    },
    /** « Annuler » : remet dans les listes le thème et le skin affichés. */
    revertThemeChoice() {
      theme.value = shown.theme;
      refreshSkins(shown.skin, false);
    },
    /** @returns {ThemeSummary[]} Thèmes utilisables par USDX, dans l'ordre de la liste. */
    usableThemes() {
      return themes.filter((entry) => entry.isUsable);
    },
  };
}
