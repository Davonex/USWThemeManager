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
import { getColorSets, getThemeColors } from './api.js';
import { colorChanges, toColorEdits } from './colorSets.js';
import { t } from './i18n.js';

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
 */
export function createColorPanel({ session, preview, themes, onColorsChange, onError }) {
  const { Modal } = /** @type {any} */ (window).bootstrap;
  const byId = (/** @type {string} */ id) =>
    /** @type {HTMLElement} */ (document.getElementById(id));
  const el = {
    source: /** @type {HTMLSelectElement} */ (byId('color-source')),
    changes: byId('color-changes'),
    noChange: byId('color-no-change'),
    take: /** @type {HTMLButtonElement} */ (byId('color-take')),
    apply: /** @type {HTMLButtonElement} */ (byId('color-apply')),
    cancel: /** @type {HTMLButtonElement} */ (byId('color-cancel')),
    draftDialog: byId('color-draft-dialog'),
  };
  const draftDialog = Modal.getOrCreateInstance(el.draftDialog);

  /** Section Colors de la session à l'ouverture du panneau (ou au dernier « Appliquer »). */
  let snapshot = session.section('Colors');
  /** @type {{ name: string, colors: import('./api.js').ColorSet }[]} */
  let library = [];
  /** Différences du jeu choisi, prêtes à être reprises. */
  /** @type {import('./colorSets.js').ColorChange[]} */
  let pending = [];
  /** Numéro de la dernière demande de source (une réponse plus ancienne est ignorée). */
  let sourceRequest = 0;

  const hasDraft = () => !sameSection(session.section('Colors'), snapshot);

  function refresh() {
    const draft = hasDraft();
    el.apply.disabled = !draft;
    el.cancel.disabled = !draft;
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

  async function onSourceChange() {
    const value = el.source.value;
    const id = ++sourceRequest;
    const shown = preview();
    if (!value || !shown) {
      showChanges(null);
      return;
    }
    try {
      const colors = value.startsWith(SET_PREFIX)
        ? (library.find((set) => `${SET_PREFIX}${set.name}` === value)?.colors ?? {})
        : (await getThemeColors(value.slice(THEME_PREFIX.length))).data.colors;
      if (id !== sourceRequest) return;
      showChanges(colorChanges(shown.editableColors, colors));
    } catch (error) {
      if (id === sourceRequest) showChanges(null);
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

  return {
    /** Ouverture du bloc Couleurs : instantané des couleurs, sources relues. */
    async begin() {
      snapshot = session.section('Colors');
      refresh();
      fillSources();
      try {
        library = (await getColorSets()).data.sets;
      } catch (error) {
        library = [];
        onError(error);
      }
      fillSources();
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
