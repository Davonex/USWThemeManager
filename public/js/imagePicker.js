// @ts-check
/**
 * Fenêtre « Images du thème », en vignettes, à deux modes :
 * - choix (depuis un champ image) : clic sur une image puis OK (ou double-clic) pour la
 *   choisir ; les badges (écrans, inutilisée, doublon) arrivent après l'ouverture ;
 * - gestion (Thème → Images du thème…) : toutes les images avec leur usage, filtres
 *   Inutilisées / Doublons, images manquantes de chaque skin.
 * Le rangement est dans imagePickerModel.js ; l'affectation et l'import restent dans main.js
 * (callbacks), le rapport des images est demandé par `loadReport`.
 * @module imagePicker
 */
import { ApiError } from './api.js';
import { t } from './i18n.js';
import { describeUses } from './imageCheckText.js';
import {
  baseGroupOpen,
  deletableFiles,
  fileName,
  formatBytes,
  imageBadges,
  manageSections,
  pickerSections,
} from './imagePickerModel.js';

const { Modal } = /** @type {any} */ (window).bootstrap;

/**
 * Demande d'ouverture de la fenêtre pour un champ image.
 * @typedef {object} PickerRequest
 * @property {'choose'} [mode]
 * @property {string} texture  Texture du skin concernée (affichée dans le titre).
 * @property {string | null} current  Fichier actuel (présélectionné).
 * @property {import('./api.js').BackgroundChoice[]} choices
 * @property {string} prefix  Préfixe des images de l'écran (« bg-load »), '' : pas de filtre.
 * @property {string} themeName  Thème affiché (titre de son groupe).
 * @property {boolean} canImport  Thème du dossier de travail.
 * @property {(file: string) => string} imageUrl  Adresse de la vignette.
 * @property {(file: string) => void} onChoose  Appelé avec le fichier choisi (s'il a changé).
 * @property {(() => void) | null} onImport  null : pas d'import depuis ce champ.
 * @property {(() => Promise<import('./api.js').ImageReport>) | null} loadReport  Usages des
 *   images (badges) ; null : pas de badges.
 */

/**
 * Ouverture en mode gestion (menu Thème).
 * @typedef {object} ManageRequest
 * @property {'manage'} mode
 * @property {string} themeName
 * @property {(file: string) => string} imageUrl
 * @property {() => Promise<import('./api.js').ImageReport>} loadReport
 * @property {'ok' | 'readOnly' | 'unsaved'} deleteState  Suppression possible, ou pourquoi
 *   pas (thème du jeu, modifications en attente).
 * @property {(files: string[]) => Promise<void>} onDelete  Supprime ; rejette en cas de refus.
 */

/** @param {string} id */
const byId = (id) => /** @type {HTMLElement} */ (document.getElementById(id));

/**
 * Texte d'un badge sous une vignette.
 * @param {import('./imagePickerModel.js').ImageBadge} badge
 */
function badgeText(badge) {
  if (badge.kind === 'duplicate') {
    return t('imagePicker.badges.duplicate', { name: fileName(badge.of) });
  }
  if (badge.kind === 'unused') return t('imagePicker.badges.unused');
  return badge.screens.map((screen) => t(`gameScreens.${screen}`)).join(', ');
}

/**
 * Où l'image est utilisée, en détail (pied de la fenêtre).
 * @param {import('./api.js').ThemeImage} image
 * @param {boolean} isMultiSkin  Thème à plusieurs skins : skin nommé.
 */
function usageText(image, isMultiSkin) {
  if (image.uses.length === 0) {
    if (image.group === 'base') return '';
    if (image.unusedTextures.length === 0) return t('imagePicker.badges.unused');
    return t('imagePicker.declaredOnly', {
      textures: [...new Set(image.unusedTextures.map((item) => item.texture))].join(', '),
    });
  }
  const parts = image.uses.map(
    (use) => `${isMultiSkin ? `${use.skin} — ` : ''}${describeUses(use.uses, t)}`,
  );
  return t('imagePicker.usedBy', { where: [...new Set(parts)].join(' ; ') });
}

/**
 * @param {string} tag
 * @param {string} text
 * @param {string} [className]
 */
function element(tag, text, className = '') {
  const node = document.createElement(tag);
  node.textContent = text;
  if (className) node.className = className;
  return node;
}

/**
 * Bloc « Images manquantes » du mode gestion (ancien « Vérifier les images »).
 * @param {import('./api.js').ImageReport['missing']} missing
 * @returns {HTMLElement}
 */
function missingBlock(missing) {
  const block = document.createElement('section');
  block.className = 'image-picker-section image-picker-missing';
  block.append(element('h3', t('imagePicker.missing'), 'image-picker-heading'));
  const isMultiSkin = missing.length > 1;
  for (const report of missing) {
    if (isMultiSkin) block.append(element('h4', t('imageCheck.skin', { name: report.skin })));
    if (report.images.length === 0) {
      block.append(element('p', t('imageCheck.allFound'), 'edit-hint'));
      continue;
    }
    for (const [verdict, key, className] of [
      ['fix', 'imageCheck.fix', 'warning-text'],
      ['harmless', 'imageCheck.harmless', 'edit-hint'],
    ]) {
      const items = report.images.filter((item) => item.verdict === verdict);
      if (items.length === 0) continue;
      const list = document.createElement('ul');
      list.className = 'image-check-list';
      list.append(
        ...items.map((item) => {
          const where = describeUses(item.uses, t);
          const file = item.file ?? t('imageCheck.undeclared');
          return element('li', `${file} (${item.texture})${where ? ` — ${where}` : ''}`);
        }),
      );
      block.append(element('p', t(key, { n: items.length }), `mb-1 ${className}`), list);
    }
  }
  return block;
}

/** @returns {{ open: (request: PickerRequest | ManageRequest) => void }} */
export function createImagePicker() {
  const dialog = byId('image-picker-dialog');
  const modal = Modal.getOrCreateInstance(dialog);
  const body = byId('image-picker-body');
  const texture = byId('image-picker-texture');
  const filter = byId('image-picker-filter');
  const manageFilter = byId('image-picker-manage-filter');
  const screenRadio = /** @type {HTMLInputElement} */ (byId('image-picker-screen'));
  const allRadio = /** @type {HTMLInputElement} */ (byId('image-picker-all'));
  const manageAllRadio = /** @type {HTMLInputElement} */ (byId('image-picker-manage-all'));
  const search = /** @type {HTMLInputElement} */ (byId('image-picker-search'));
  const importButton = /** @type {HTMLButtonElement} */ (byId('image-picker-import'));
  const okButton = /** @type {HTMLButtonElement} */ (byId('image-picker-ok'));
  const cancelButton = byId('image-picker-cancel');
  const hint = byId('image-picker-hint');
  const selectedText = byId('image-picker-selected');
  const details = byId('image-picker-details');
  const deleteButton = /** @type {HTMLButtonElement} */ (byId('image-picker-delete'));
  const deleteAllButton = /** @type {HTMLButtonElement} */ (byId('image-picker-delete-all'));
  const confirmBox = byId('image-picker-confirm');
  const confirmText = byId('image-picker-confirm-text');
  const confirmOk = /** @type {HTMLButtonElement} */ (byId('image-picker-confirm-ok'));
  const confirmCancel = byId('image-picker-confirm-cancel');

  /** @type {PickerRequest | ManageRequest | null} */
  let request = null;
  /** @type {string | null} */
  let selected = null;
  /** Rapport des images (usages, doublons) ; null tant qu'il n'est pas arrivé. */
  /** @type {import('./api.js').ImageReport | null} */
  let report = null;
  /** @type {Map<string, import('./api.js').ThemeImage>} */
  let reportImages = new Map();
  /** Erreur de lecture du rapport (mode gestion). */
  /** @type {string | null} */
  let reportError = null;
  /** Numéro de l'ouverture : un rapport arrivé pour une ouverture précédente est ignoré. */
  let openCount = 0;
  /** Import demandé : ouvert une fois cette fenêtre fermée (deux fenêtres Bootstrap à la fois
   * se gênent). */
  /** @type {(() => void) | null} */
  let afterClose = null;
  /** Groupe du thème de base ouvert ou refermé à la main (null : pas touché), gardé d'un
   * rendu à l'autre pendant la recherche. */
  /** @type {boolean | null} */
  let baseToggled = null;
  /** Images en attente de confirmation de suppression ; null : pas de question posée. */
  /** @type {string[] | null} */
  let pendingDelete = null;
  /** Suppression en cours (boutons grisés). */
  let isDeleting = false;
  /** Refus de la dernière suppression, affiché sous la grille jusqu'au prochain clic. */
  let deleteError = '';
  /** Vignette → fichier : la sélection se fait par valeur, jamais par un sélecteur CSS. */
  /** @type {Map<HTMLButtonElement, string>} */
  const itemValues = new Map();

  const isManage = () => request?.mode === 'manage';

  /**
   * Images que prendrait chaque bouton de suppression (mode gestion, rapport arrivé).
   * @param {string | null} selection
   */
  function deletable(selection) {
    if (!isManage() || !report) return [];
    return deletableFiles({
      images: report.images,
      selected: selection,
      filter: manageFilterValue(),
      query: search.value,
    });
  }

  /** Boutons Supprimer / Supprimer les inutilisées : visibles, actifs, raison du gris. */
  function updateDeleteButtons() {
    const current = request;
    const isManageMode = current?.mode === 'manage';
    const state = current?.mode === 'manage' ? current.deleteState : 'ok';
    const reason =
      state === 'readOnly'
        ? t('imagePicker.deleteReadOnly')
        : state === 'unsaved'
          ? t('imagePicker.deleteUnsaved')
          : '';
    const all = deletable(null);
    // « Supprimer » : l'image sélectionnée seulement (sans sélection, rien).
    const one = selected === null ? [] : deletable(selected);
    deleteButton.hidden = !isManageMode;
    deleteButton.disabled = state !== 'ok' || isDeleting || one.length === 0;
    deleteButton.title = reason;
    deleteAllButton.hidden = !isManageMode || manageFilterValue() !== 'unused';
    deleteAllButton.textContent = t('imagePicker.deleteAll', { n: all.length });
    deleteAllButton.disabled = state !== 'ok' || isDeleting || all.length === 0;
    deleteAllButton.title = reason;
  }

  /** @param {string[] | null} files  null : la question disparaît. */
  function askDelete(files) {
    pendingDelete = files && files.length > 0 ? files : null;
    confirmBox.hidden = pendingDelete === null;
    if (!pendingDelete) return;
    confirmText.textContent =
      pendingDelete.length === 1
        ? t('imagePicker.deleteOne', { name: fileName(pendingDelete[0]) })
        : t('imagePicker.deleteMany', { n: pendingDelete.length });
    confirmOk.focus();
  }

  /** Confirmation : suppression demandée à main.js, puis rapport relu. */
  async function confirmDelete() {
    const current = request;
    const files = pendingDelete;
    if (current?.mode !== 'manage' || !files) return;
    askDelete(null);
    isDeleting = true;
    updateDeleteButtons();
    try {
      await current.onDelete(files);
    } catch (error) {
      deleteError =
        error instanceof ApiError
          ? t(`errors.${error.code}`, error.params)
          : t('errors.INTERNAL_ERROR');
    } finally {
      isDeleting = false;
    }
    if (request !== current) return;
    // Réussie ou non, le disque a pu changer : rapport relu.
    selected = null;
    report = null;
    reportImages = new Map();
    render();
    fetchReport(current.loadReport);
  }

  /** Nom, dimensions, poids et usage de l'image sélectionnée, sous la grille. */
  function showSelected() {
    updateDeleteButtons();
    okButton.disabled = selected === null;
    details.textContent = deleteError;
    if (selected === null) {
      selectedText.textContent = isManage() ? '' : t('imagePicker.none');
      return;
    }
    const image = reportImages.get(selected);
    const item = [...itemValues].find(([, value]) => value === selected)?.[0];
    const img = item?.querySelector('img');
    const width = image?.width || (img?.complete ? img.naturalWidth : 0);
    const height = image?.height || (img?.complete ? img.naturalHeight : 0);
    const parts = [fileName(selected)];
    if (width > 0) parts.push(`${width} × ${height}`);
    if (image) parts.push(formatBytes(image.size, document.documentElement.lang || 'en'));
    selectedText.textContent = parts.join(' · ');
    if (image) {
      const duplicate = image.duplicateOf
        ? [t('imagePicker.badges.duplicate', { name: image.duplicateOf })]
        : [];
      const usage = usageText(image, (report?.missing.length ?? 0) > 1);
      details.textContent = [...duplicate, ...(usage ? [usage] : [])].join(' — ');
    }
  }

  /** @param {HTMLButtonElement | undefined} item */
  function select(item) {
    if (!item) return;
    askDelete(null);
    deleteError = '';
    selected = itemValues.get(item) ?? null;
    for (const button of itemValues.keys()) {
      button.setAttribute('aria-pressed', String(button === item));
    }
    showSelected();
  }

  /** OK : rend le fichier choisi (rien s'il n'a pas changé), puis ferme. */
  function choose() {
    const current = request;
    if (!current || current.mode === 'manage' || selected === null) return;
    request = null;
    modal.hide();
    if (selected !== current.current) current.onChoose(selected);
  }

  /**
   * Badges d'une vignette (écrans, inutilisée, doublon), une fois le rapport arrivé.
   * @param {HTMLButtonElement} button
   * @param {string} value
   */
  function fillBadges(button, value) {
    button.querySelector('.image-picker-badges')?.remove();
    const image = reportImages.get(value);
    if (!image) return;
    const badges = imageBadges(image);
    if (badges.length === 0) return;
    const box = document.createElement('span');
    box.className = 'image-picker-badges';
    box.append(
      ...badges.map((badge) =>
        element('span', badgeText(badge), `image-picker-badge image-picker-badge-${badge.kind}`),
      ),
    );
    button.append(box);
  }

  /**
   * Une vignette.
   * @param {{ value: string, name: string }} item
   * @param {PickerRequest | ManageRequest} current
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
    button.append(img, element('span', item.name, 'image-picker-name'));
    itemValues.set(button, item.value);
    fillBadges(button, item.value);
    return button;
  }

  /**
   * Bloc d'un groupe : titre puis grille ; le thème de base est replié, sauf image actuelle,
   * recherche ou choix fait à la main.
   * @param {import('./imagePickerModel.js').PickerSection} section
   * @param {PickerRequest | ManageRequest} current
   * @returns {HTMLElement}
   */
  function sectionBlock(section, current) {
    const grid = document.createElement('div');
    grid.className = 'image-picker-grid';
    grid.append(...section.items.map((item) => thumbnail(item, current)));
    const title = t(`imagePicker.groups.${section.group}`, { name: section.folder });
    if (section.group === 'base') {
      const block = document.createElement('details');
      block.className = 'image-picker-section';
      const open = baseGroupOpen({
        toggled: baseToggled,
        query: search.value,
        items: section.items,
        current: current.mode === 'manage' ? null : current.current,
      });
      block.open = open;
      block.addEventListener('toggle', () => {
        if (block.open !== open) baseToggled = block.open;
      });
      block.append(
        element('summary', `${title} — ${section.items.length}`, 'image-picker-heading'),
        grid,
      );
      return block;
    }
    const block = document.createElement('section');
    block.className = 'image-picker-section';
    block.append(element('h3', title, 'image-picker-heading'), grid);
    return block;
  }

  /** Filtre choisi en mode gestion. */
  function manageFilterValue() {
    const checked = /** @type {HTMLInputElement | null} */ (
      manageFilter.querySelector('input:checked')
    );
    const value = checked?.value;
    return value === 'unused' || value === 'duplicates' ? value : 'all';
  }

  /** (Re)dessine les groupes selon le mode, le filtre et la recherche. */
  function render() {
    const current = request;
    if (!current) return;
    itemValues.clear();
    /** @type {HTMLElement[]} */
    const blocks = [];
    if (current.mode === 'manage') {
      filter.hidden = true;
      if (reportError) {
        blocks.push(element('p', reportError, 'edit-hint'));
      } else if (!report) {
        blocks.push(element('p', t('imagePicker.loading'), 'edit-hint'));
      } else {
        const filterValue = manageFilterValue();
        if (filterValue === 'all' && search.value.trim() === '') {
          blocks.push(missingBlock(report.missing));
        }
        const sections = manageSections({
          images: report.images,
          filter: filterValue,
          query: search.value,
          themeName: current.themeName,
        });
        blocks.push(...sections.map((section) => sectionBlock(section, current)));
        if (sections.length === 0) blocks.push(element('p', t('imagePicker.empty'), 'edit-hint'));
      }
    } else {
      const { sections, screenMatches } = pickerSections({
        choices: current.choices,
        current: current.current,
        prefix: current.prefix,
        showAll: allRadio.checked,
        query: search.value,
        themeName: current.themeName,
      });
      filter.hidden = current.prefix === '' || screenMatches === 0;
      blocks.push(...sections.map((section) => sectionBlock(section, current)));
      if (sections.length === 0) blocks.push(element('p', t('imagePicker.empty'), 'edit-hint'));
    }
    body.replaceChildren(...blocks);
    askDelete(null);
    // Sélection masquée par le filtre ou la recherche : plus rien de sélectionné.
    if (selected !== null && ![...itemValues.values()].includes(selected)) selected = null;
    showSelected();
  }

  /**
   * Demande le rapport des images ; à son arrivée (même ouverture), badges et détails.
   * @param {() => Promise<import('./api.js').ImageReport>} loadReport
   */
  function fetchReport(loadReport) {
    const id = openCount;
    loadReport().then(
      (data) => {
        if (id !== openCount || !request) return;
        report = data;
        reportImages = new Map(data.images.map((image) => [image.value, image]));
        if (isManage()) {
          render();
        } else {
          // Mode choix : la grille reste en place (défilement, sélection), badges ajoutés.
          for (const [button, value] of itemValues) fillBadges(button, value);
          showSelected();
        }
      },
      (error) => {
        if (id !== openCount || !isManage()) return;
        reportError = t(`errors.${error instanceof ApiError ? error.code : 'INTERNAL_ERROR'}`);
        render();
      },
    );
  }

  /**
   * Texte traduit selon le mode (data-i18n gardé à jour pour un changement de langue).
   * @param {HTMLElement} node
   * @param {string} key
   */
  function setText(node, key) {
    node.dataset.i18n = key;
    node.textContent = t(key);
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
  manageFilter.addEventListener('change', render);
  okButton.addEventListener('click', choose);
  deleteButton.addEventListener('click', () => {
    if (selected !== null) askDelete(deletable(selected));
  });
  deleteAllButton.addEventListener('click', () => askDelete(deletable(null)));
  confirmOk.addEventListener('click', () => void confirmDelete());
  confirmCancel.addEventListener('click', () => askDelete(null));
  importButton.addEventListener('click', () => {
    const current = request;
    afterClose = current && current.mode !== 'manage' ? current.onImport : null;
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
    report = null;
    reportImages = new Map();
    askDelete(null);
    deleteError = '';
    body.replaceChildren();
    itemValues.clear();
    const next = afterClose;
    afterClose = null;
    next?.();
  });

  return {
    open(next) {
      openCount += 1;
      request = next;
      report = null;
      reportImages = new Map();
      reportError = null;
      search.value = '';
      baseToggled = null;
      const isManageMode = next.mode === 'manage';
      manageFilter.hidden = !isManageMode;
      okButton.hidden = isManageMode;
      setText(cancelButton, isManageMode ? 'imagePicker.close' : 'imagePicker.cancel');
      setText(hint, isManageMode ? 'imagePicker.manageHint' : 'imagePicker.hint');
      if (next.mode === 'manage') {
        selected = null;
        texture.textContent = `— ${next.themeName}`;
        manageAllRadio.checked = true;
        importButton.hidden = true;
      } else {
        selected = next.current;
        texture.textContent = `(${next.texture})`;
        screenRadio.checked = true;
        importButton.hidden = next.onImport === null;
        importButton.disabled = !next.canImport;
        importButton.title = next.canImport ? '' : t('backgroundImport.readOnly');
      }
      render();
      modal.show();
      if (next.loadReport) fetchReport(next.loadReport);
    },
  };
}
