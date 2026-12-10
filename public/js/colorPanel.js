// @ts-check
/**
 * Panneau Thème → Couleurs : partir d'un jeu de couleurs (bibliothèque ou autre thème),
 * brouillon Appliquer / Annuler.
 *
 * Les couleurs passent toujours par la session d'édition (`{ Colors: { Nom: "R V B" } }`) :
 * l'aperçu suit donc le brouillon en direct. Le brouillon = différence entre la section
 * Colors actuelle de la session et l'instantané pris à l'ouverture (ou au dernier
 * « Appliquer ») ; « Annuler » remet l'instantané, sans toucher aux autres modifications.
 * @module colorPanel
 */
import { deleteColorSet, getColorSets, getThemeColors, saveColorSet } from './api.js';
import { colorChanges, toColorEdits } from './colorSets.js';
import { t } from './i18n.js';
import { renderWarnings } from './previewInfo.js';

/** Préfixes des valeurs de la liste « Partir de… ». */
const SET_PREFIX = 'set:';
const THEME_PREFIX = 'theme:';

/**
 * @param {Record<string, string> | null} a
 * @param {Record<string, string> | null} b
 */
function sameSection(a, b) {
  const left = Object.entries(a ?? {});
  const right = b ?? {};
  return left.length === Object.keys(right).length && left.every(([k, v]) => right[k] === v);
}

/** @param {[number, number, number]} rgb */
function swatch([r, g, b]) {
  const note = document.createElement('span');
  note.className = 'palette-note';
  note.style.backgroundColor = `rgb(${r} ${g} ${b})`;
  return note;
}

/**
 * @param {object} options
 * @param {import('./editState.js').EditSession} options.session
 * @param {() => import('./api.js').ThemePreview | null} options.preview  Aperçu affiché.
 * @param {() => string[]} options.themes  Thèmes utilisables (sources possibles).
 * @param {() => void} options.onColorsChange  Couleurs changées : aperçu à redemander.
 * @param {(error: unknown) => void} options.onError
 * @param {(input: HTMLInputElement, errorBox: HTMLElement, error: unknown) => void} options.onNameError
 *   Nom refusé par le serveur : message sous le champ.
 * @param {(text: string) => void} options.onMessage  Message bref dans la barre des menus.
 */
export function createColorPanel({
  session,
  preview,
  themes,
  onColorsChange,
  onError,
  onNameError,
  onMessage,
}) {
  const { Modal } = /** @type {any} */ (window).bootstrap;
  const byId = (/** @type {string} */ id) =>
    /** @type {HTMLElement} */ (document.getElementById(id));
  const el = {
    source: /** @type {HTMLSelectElement} */ (byId('color-source')),
    changes: byId('color-changes'),
    warnings: byId('color-warnings'),
    noChange: byId('color-no-change'),
    take: /** @type {HTMLButtonElement} */ (byId('color-take')),
    apply: /** @type {HTMLButtonElement} */ (byId('color-apply')),
    cancel: /** @type {HTMLButtonElement} */ (byId('color-cancel')),
    draftDialog: byId('color-draft-dialog'),
    saveSet: /** @type {HTMLButtonElement} */ (byId('color-set-save')),
    deleteSet: /** @type {HTMLButtonElement} */ (byId('color-set-delete')),
    empty: byId('color-set-empty'),
    setName: /** @type {HTMLInputElement} */ (byId('color-set-name')),
    setError: byId('color-set-error'),
    setExists: byId('color-set-exists'),
    setSubmit: /** @type {HTMLButtonElement} */ (byId('color-set-submit')),
    deleteMessage: byId('color-delete-message'),
    deleteConfirm: /** @type {HTMLButtonElement} */ (byId('color-delete-confirm')),
  };
  const draftDialog = Modal.getOrCreateInstance(el.draftDialog);
  const setDialog = Modal.getOrCreateInstance(byId('color-set-dialog'));
  const deleteDialog = Modal.getOrCreateInstance(byId('color-delete-dialog'));

  /** Section Colors de la session à l'ouverture du panneau (ou au dernier « Appliquer »). */
  let snapshot = session.section('Colors');
  /** @type {{ name: string, colors: import('./api.js').ColorSet }[]} */
  let library = [];
  /** Avertissements de la bibliothèque (fichiers illisibles, lignes ignorées). */
  /** @type {import('./api.js').ThemeWarning[]} */
  let libraryWarnings = [];
  /** Différences du jeu choisi, prêtes à être reprises. */
  /** @type {import('./colorSets.js').ColorChange[]} */
  let pending = [];
  /** Numéro de la dernière demande de source (une réponse plus ancienne est ignorée). */
  let sourceRequest = 0;

  const hasDraft = () => !sameSection(session.section('Colors'), snapshot);

  /** Jeu de la bibliothèque choisi dans « Partir de… », ou null. */
  const chosenSet = () =>
    el.source.value.startsWith(SET_PREFIX) ? el.source.value.slice(SET_PREFIX.length) : null;

  function refresh() {
    const draft = hasDraft();
    el.apply.disabled = !draft;
    el.cancel.disabled = !draft;
    // Jeu enregistrable : la signature de couleurs du thème (brouillon compris) n'est pas vide.
    const shown = preview();
    const isEmpty = !shown || Object.keys(shown.themeColors).length === 0;
    el.saveSet.disabled = isEmpty;
    el.empty.hidden = !shown || !isEmpty;
    el.deleteSet.disabled = chosenSet() === null;
  }

  /**
   * Relit la bibliothèque ; `wanted` est choisi dans « Partir de… » s'il existe encore.
   * @param {string} wanted  Valeur de la liste (ex. « set:Or et nuit »), '' : aucune.
   */
  async function loadLibrary(wanted) {
    try {
      ({ sets: library, warnings: libraryWarnings } = (await getColorSets()).data);
    } catch (error) {
      library = [];
      libraryWarnings = [];
      onError(error);
    }
    fillSources();
    if ([...el.source.options].some((option) => option.value === wanted)) {
      el.source.value = wanted;
    }
    refresh();
    await onSourceChange();
  }

  /** Nom saisi déjà pris (casse ignorée, comme les noms de fichiers Windows) ? */
  function updateExists() {
    const name = el.setName.value.trim().toLowerCase();
    const exists = library.some((set) => set.name.toLowerCase() === name);
    el.setExists.hidden = !exists;
    el.setSubmit.textContent = t(exists ? 'colorSets.replace' : 'colorSets.save');
  }

  /** @param {import('./colorSets.js').ColorChange[] | null} changes  null : aucune source. */
  function showChanges(changes) {
    pending = changes ?? [];
    el.changes.hidden = pending.length === 0;
    el.noChange.hidden = changes === null || pending.length > 0;
    el.take.hidden = pending.length === 0;
    el.changes.replaceChildren(
      ...pending.map(({ name, from, to }) => {
        const item = document.createElement('li');
        item.className = 'color-change';
        const label = document.createElement('span');
        label.className = 'palette-label';
        label.textContent = name;
        if (from) {
          const arrow = document.createElement('span');
          arrow.className = 'color-change-arrow';
          arrow.textContent = '→';
          arrow.setAttribute('aria-hidden', 'true');
          item.append(swatch(from), arrow, swatch(to), label);
        } else {
          const added = document.createElement('span');
          added.className = 'palette-values';
          added.textContent = t('colorSets.newColor');
          label.append(' ', added);
          item.append(swatch(to), label);
        }
        return item;
      }),
    );
  }

  /** Liste « Partir de… » : bibliothèque puis autres thèmes. */
  function fillSources() {
    const current = preview()?.theme;
    const choose = new Option(t('colorSets.choose'), '');
    /**
     * @param {string} label
     * @param {string[]} names
     * @param {string} prefix
     */
    const group = (label, names, prefix) => {
      const element = document.createElement('optgroup');
      element.label = label;
      element.append(...names.map((name) => new Option(name, `${prefix}${name}`)));
      return element;
    };
    const groups = [];
    if (library.length > 0) {
      groups.push(
        group(
          t('colorSets.library'),
          library.map((set) => set.name),
          SET_PREFIX,
        ),
      );
    }
    const others = themes().filter((name) => name !== current);
    if (others.length > 0) groups.push(group(t('colorSets.themes'), others, THEME_PREFIX));
    el.source.replaceChildren(choose, ...groups);
    showChanges(null);
  }

  /**
   * Avertissements de la source choisie (lignes ignorées d'un jeu, couleurs invalides d'un
   * thème), sous la liste « Partir de… ».
   * @param {import('./api.js').ThemeWarning[]} warnings
   */
  function showSourceWarnings(warnings) {
    el.warnings.hidden = warnings.length === 0;
    renderWarnings(el.warnings, warnings);
  }

  async function onSourceChange() {
    const value = el.source.value;
    const id = ++sourceRequest;
    const shown = preview();
    if (!value || !shown) {
      showChanges(null);
      showSourceWarnings([]);
      return;
    }
    try {
      /** @type {{ colors: import('./api.js').ColorSet, warnings: import('./api.js').ThemeWarning[] }} */
      let source;
      if (value.startsWith(SET_PREFIX)) {
        const name = value.slice(SET_PREFIX.length);
        source = {
          colors: library.find((set) => set.name === name)?.colors ?? {},
          warnings: libraryWarnings.filter((warning) => warning.params.colorSet === name),
        };
      } else {
        source = (await getThemeColors(value.slice(THEME_PREFIX.length))).data;
      }
      if (id !== sourceRequest) return;
      showChanges(colorChanges(shown.editableColors, source.colors));
      showSourceWarnings(source.warnings);
    } catch (error) {
      if (id === sourceRequest) {
        showChanges(null);
        showSourceWarnings([]);
      }
      onError(error);
    }
  }

  /** Remet les couleurs de l'instantané (Annuler). */
  function revert() {
    session.replaceSection('Colors', snapshot);
    refresh();
    onColorsChange();
  }

  /** Le brouillon devient la référence (Appliquer). */
  function commit() {
    snapshot = session.section('Colors');
    refresh();
  }

  /** @returns {Promise<'apply' | 'cancel'>} */
  function askDraft() {
    return new Promise((resolve) => {
      /** @param {'apply' | 'cancel'} choice */
      const choose = (choice) => () => {
        el.draftDialog.addEventListener('hidden.bs.modal', () => resolve(choice), {
          once: true,
        });
        draftDialog.hide();
      };
      const onApply = choose('apply');
      const onCancel = choose('cancel');
      byId('color-draft-apply').addEventListener('click', onApply, { once: true });
      byId('color-draft-cancel').addEventListener('click', onCancel, { once: true });
      el.draftDialog.addEventListener(
        'hidden.bs.modal',
        () => {
          byId('color-draft-apply').removeEventListener('click', onApply);
          byId('color-draft-cancel').removeEventListener('click', onCancel);
        },
        { once: true },
      );
      draftDialog.show();
    });
  }

  el.source.addEventListener('change', () => {
    refresh();
    onSourceChange();
  });
  el.take.addEventListener('click', () => {
    for (const [name, value] of Object.entries(toColorEdits(pending))) {
      session.set('Colors', name, value);
    }
    el.source.value = '';
    showChanges(null);
    refresh();
    onColorsChange();
  });
  el.apply.addEventListener('click', commit);
  el.cancel.addEventListener('click', revert);

  // Enregistrer comme jeu : la signature de couleurs du thème, brouillon compris.
  el.saveSet.addEventListener('click', () => {
    const shown = preview();
    if (!shown) return;
    el.setName.value = chosenSet() ?? shown.theme;
    el.setName.classList.remove('is-invalid');
    updateExists();
    setDialog.show();
  });
  byId('color-set-dialog').addEventListener('shown.bs.modal', () => el.setName.select());
  el.setName.addEventListener('input', () => {
    el.setName.classList.remove('is-invalid');
    updateExists();
  });
  byId('color-set-form').addEventListener('submit', async (event) => {
    event.preventDefault();
    const shown = preview();
    if (!shown || el.setSubmit.disabled) return;
    const name = el.setName.value.trim();
    el.setSubmit.disabled = true;
    try {
      await saveColorSet(name, shown.themeColors);
      setDialog.hide();
      onMessage(t('colorSets.saved', { name }));
      await loadLibrary(`${SET_PREFIX}${name}`);
    } catch (error) {
      onNameError(el.setName, el.setError, error);
    } finally {
      el.setSubmit.disabled = false;
    }
  });

  // Supprimer le jeu choisi dans « Partir de… » (copie gardée dans BACKUP_DIR).
  el.deleteSet.addEventListener('click', () => {
    const name = chosenSet();
    if (!name) return;
    el.deleteMessage.textContent = t('colorSets.deleteMessage', { name });
    deleteDialog.show();
  });
  el.deleteConfirm.addEventListener('click', async () => {
    const name = chosenSet();
    deleteDialog.hide();
    if (!name) return;
    try {
      await deleteColorSet(name);
      onMessage(t('colorSets.deleted', { name }));
    } catch (error) {
      onError(error);
    }
    await loadLibrary('');
  });

  return {
    /** Ouverture du bloc Couleurs : instantané des couleurs, sources relues. */
    async begin() {
      snapshot = session.section('Colors');
      fillSources();
      refresh();
      await loadLibrary('');
    },
    /** Modifications oubliées (enregistrées ou abandonnées) : plus de brouillon. */
    forget() {
      snapshot = session.section('Colors');
      refresh();
    },
    hasDraft,
    /** Après chaque aperçu ou modification de couleur : boutons et différences à jour. */
    refresh() {
      refresh();
      if (el.source.value) onSourceChange();
    },
    /**
     * Brouillon non appliqué : la question « Appliquer / Annuler » est posée, puis le choix
     * est fait. Sans brouillon : rien.
     */
    async settle() {
      if (!hasDraft()) return;
      if ((await askDraft()) === 'apply') commit();
      else revert();
    },
    /** Liste « Partir de… » retraduite (changement de langue). */
    translate() {
      const value = el.source.value;
      fillSources();
      el.source.value = value;
      onSourceChange();
    },
  };
}
