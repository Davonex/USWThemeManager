// @ts-check
/**
 * Fenêtre « Images du thème », mode choix : vignettes des images du thème et de son BaseTheme ;
 * clic sur une image puis OK (ou double-clic) pour la choisir. Le rangement est dans
 * imagePickerModel.js ; l'affectation et l'import restent dans main.js (callbacks).
 * @module imagePicker
 */
import { t } from './i18n.js';
import { baseGroupOpen, fileName, pickerSections } from './imagePickerModel.js';

const { Modal } = /** @type {any} */ (window).bootstrap;

/**
 * Demande d'ouverture de la fenêtre pour un champ image.
 * @typedef {object} PickerRequest
 * @property {string} texture  Texture du skin concernée (affichée dans le titre).
 * @property {string | null} current  Fichier actuel (présélectionné).
 * @property {import('./api.js').BackgroundChoice[]} choices
 * @property {string} prefix  Préfixe des images de l'écran (« bg-load »), '' : pas de filtre.
 * @property {string} themeName  Thème affiché (titre de son groupe).
 * @property {boolean} canImport  Thème du dossier de travail.
 * @property {(file: string) => string} imageUrl  Adresse de la vignette.
 * @property {(file: string) => void} onChoose  Appelé avec le fichier choisi (s'il a changé).
 * @property {(() => void) | null} onImport  null : pas d'import depuis ce champ.
 */

/** @param {string} id */
const byId = (id) => /** @type {HTMLElement} */ (document.getElementById(id));

/** @returns {{ open: (request: PickerRequest) => void }} */
export function createImagePicker() {
  const dialog = byId('image-picker-dialog');
  const modal = Modal.getOrCreateInstance(dialog);
  const body = byId('image-picker-body');
  const texture = byId('image-picker-texture');
  const filter = byId('image-picker-filter');
  const screenRadio = /** @type {HTMLInputElement} */ (byId('image-picker-screen'));
  const allRadio = /** @type {HTMLInputElement} */ (byId('image-picker-all'));
  const search = /** @type {HTMLInputElement} */ (byId('image-picker-search'));
  const importButton = /** @type {HTMLButtonElement} */ (byId('image-picker-import'));
  const okButton = /** @type {HTMLButtonElement} */ (byId('image-picker-ok'));
  const selectedText = byId('image-picker-selected');

  /** @type {PickerRequest | null} */
  let request = null;
  /** @type {string | null} */
  let selected = null;
  /** Import demandé : ouvert une fois cette fenêtre fermée (deux fenêtres Bootstrap à la fois
   * se gênent). */
  /** @type {(() => void) | null} */
  let afterClose = null;
  /** Groupe du thème de base ouvert ou refermé à la main (null : pas touché), gardé d'un
   * rendu à l'autre pendant la recherche. */
  /** @type {boolean | null} */
  let baseToggled = null;
  /** Vignette → fichier : la sélection se fait par valeur, jamais par un sélecteur CSS. */
  /** @type {Map<HTMLButtonElement, string>} */
  const itemValues = new Map();

  /** Nom et dimensions de l'image sélectionnée, sous la grille. */
  function showSelected() {
    okButton.disabled = selected === null;
    if (selected === null) {
      selectedText.textContent = t('imagePicker.none');
      return;
    }
    const name = fileName(selected);
    const item = [...itemValues].find(([, value]) => value === selected)?.[0];
    const img = item?.querySelector('img');
    selectedText.textContent =
      img?.complete && img.naturalWidth > 0
        ? `${name} · ${img.naturalWidth} × ${img.naturalHeight}`
        : name;
  }

  /** @param {HTMLButtonElement | undefined} item */
  function select(item) {
    if (!item) return;
    selected = itemValues.get(item) ?? null;
    for (const button of itemValues.keys()) {
      button.setAttribute('aria-pressed', String(button === item));
    }
    showSelected();
  }

  /** OK : rend le fichier choisi (rien s'il n'a pas changé), puis ferme. */
  function choose() {
    const current = request;
    if (!current || selected === null) return;
    request = null;
    modal.hide();
    if (selected !== current.current) current.onChoose(selected);
  }

  /**
   * Une vignette.
   * @param {{ value: string, name: string }} item
   * @param {PickerRequest} current
   */
  function thumbnail(item, current) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'image-picker-item';
    button.title = item.value;
    button.setAttribute('aria-pressed', String(item.value === selected));
    const img = document.createElement('img');
    img.loading = 'lazy';
    img.alt = '';
    img.src = current.imageUrl(item.value);
    img.addEventListener('load', () => {
      if (itemValues.get(button) === selected) showSelected();
    });
    const name = document.createElement('span');
    name.textContent = item.name;
    button.append(img, name);
    itemValues.set(button, item.value);
    return button;
  }

  /** (Re)dessine les groupes selon le filtre et la recherche. */
  function render() {
    const current = request;
    if (!current) return;
    const { sections, screenMatches } = pickerSections({
      choices: current.choices,
      current: current.current,
      prefix: current.prefix,
      showAll: allRadio.checked,
      query: search.value,
      themeName: current.themeName,
    });
    filter.hidden = current.prefix === '' || screenMatches === 0;
    itemValues.clear();
    /** @type {HTMLElement[]} */
    const blocks = sections.map((section) => {
      const grid = document.createElement('div');
      grid.className = 'image-picker-grid';
      grid.append(...section.items.map((item) => thumbnail(item, current)));
      const title = t(`imagePicker.groups.${section.group}`, { name: section.folder });
      if (section.group === 'base') {
        // Thème de base replié, sauf image actuelle, recherche ou choix fait à la main.
        const details = document.createElement('details');
        details.className = 'image-picker-section';
        const open = baseGroupOpen({
          toggled: baseToggled,
          query: search.value,
          items: section.items,
          current: current.current,
        });
        details.open = open;
        details.addEventListener('toggle', () => {
          if (details.open !== open) baseToggled = details.open;
        });
        const summary = document.createElement('summary');
        summary.className = 'image-picker-heading';
        summary.textContent = `${title} — ${section.items.length}`;
        details.append(summary, grid);
        return details;
      }
      const block = document.createElement('section');
      block.className = 'image-picker-section';
      const heading = document.createElement('h3');
      heading.className = 'image-picker-heading';
      heading.textContent = title;
      block.append(heading, grid);
      return block;
    });
    if (blocks.length === 0) {
      const empty = document.createElement('p');
      empty.className = 'edit-hint';
      empty.textContent = t('imagePicker.empty');
      blocks.push(empty);
    }
    body.replaceChildren(...blocks);
    // Sélection masquée par le filtre ou la recherche : plus rien de sélectionné.
    if (selected !== null && ![...itemValues.values()].includes(selected)) selected = null;
    showSelected();
  }

  body.addEventListener('click', (event) => {
    const item = /** @type {HTMLElement} */ (event.target).closest('.image-picker-item');
    select(/** @type {HTMLButtonElement | null} */ (item) ?? undefined);
  });
  body.addEventListener('dblclick', (event) => {
    const item = /** @type {HTMLElement} */ (event.target).closest('.image-picker-item');
    if (!item) return;
    select(/** @type {HTMLButtonElement} */ (item));
    choose();
  });
  body.addEventListener('keydown', (event) => {
    const item = /** @type {HTMLElement} */ (event.target).closest('.image-picker-item');
    if (event.key !== 'Enter' || !item) return;
    event.preventDefault();
    select(/** @type {HTMLButtonElement} */ (item));
    choose();
  });
  search.addEventListener('input', render);
  screenRadio.addEventListener('change', render);
  allRadio.addEventListener('change', render);
  okButton.addEventListener('click', choose);
  importButton.addEventListener('click', () => {
    afterClose = request?.onImport ?? null;
    request = null;
    modal.hide();
  });
  dialog.addEventListener('shown.bs.modal', () => {
    const item = [...itemValues].find(([, value]) => value === selected)?.[0];
    if (item) {
      item.scrollIntoView({ block: 'center' });
      item.focus();
    } else {
      search.focus();
    }
  });
  dialog.addEventListener('hidden.bs.modal', () => {
    request = null;
    body.replaceChildren();
    itemValues.clear();
    const next = afterClose;
    afterClose = null;
    next?.();
  });

  return {
    open(next) {
      request = next;
      selected = next.current;
      texture.textContent = `(${next.texture})`;
      screenRadio.checked = true;
      search.value = '';
      baseToggled = null;
      importButton.hidden = next.onImport === null;
      importButton.disabled = !next.canImport;
      importButton.title = next.canImport ? '' : t('backgroundImport.readOnly');
      render();
      modal.show();
    },
  };
}
