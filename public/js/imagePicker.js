// @ts-check
/**
 * Fenêtre « Images du thème », en vignettes, à deux modes :
 * - choix (depuis un champ image) : clic sur une image puis OK (ou double-clic) pour la
 *   choisir ; les badges (écrans, inutilisée, doublon) arrivent après l'ouverture ;
 * - gestion (Thème → Images du thème…) : toutes les images avec leur usage, filtres
 *   Inutilisées / Doublons, images manquantes de chaque skin ; Supprimer, Renommer, Garder
 *   celle-ci (doublons), confirmés dans le pied de la fenêtre.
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
  duplicateCopies,
  fileName,
  formatBytes,
  imageBadges,
  manageSections,
  pickerSections,
  renameParts,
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
 * @property {'ok' | 'readOnly' | 'unsaved'} writeState  Actions sur le disque (Supprimer,
 *   Renommer, Garder celle-ci) possibles, ou pourquoi pas (thème du jeu, modifications en
 *   attente).
 * Chaque action rend le message à afficher, ou rejette en cas de refus :
 * @property {(files: string[]) => Promise<string>} onDelete
 * @property {(file: string, name: string) => Promise<string>} onRename  name : nouveau nom,
 *   extension comprise.
 * @property {(values: string[]) => Promise<string>} onCopyIn  Images prises dans un autre
 *   thème (chemins tels qu'écrits dans les skins) copiées dans ce thème.
 * @property {(file: string, deleteCopies: boolean) => Promise<string>} onKeep  Garder cette
 *   image à la place de ses copies.
 */

/**
 * Action qui attend une confirmation dans le pied de la fenêtre.
 * @typedef {{ kind: 'delete', files: string[] } |
 *   { kind: 'keep', file: string, copies: string[] }} PendingAction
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
  const confirmAlt = /** @type {HTMLButtonElement} */ (byId('image-picker-confirm-alt'));
  const confirmCancel = byId('image-picker-confirm-cancel');
  const renameButton = /** @type {HTMLButtonElement} */ (byId('image-picker-rename'));
  const keepButton = /** @type {HTMLButtonElement} */ (byId('image-picker-keep'));
  const renameForm = /** @type {HTMLFormElement} */ (byId('image-picker-rename-form'));
  const renameInput = /** @type {HTMLInputElement} */ (byId('image-picker-rename-input'));
  const renameExtension = byId('image-picker-rename-extension');
  const renameCancel = byId('image-picker-rename-cancel');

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
  /** Action en attente de confirmation ; null : pas de question posée. */
  /** @type {PendingAction | null} */
  let pending = null;
  /** Action sur le disque en cours (boutons grisés). */
  let isWriting = false;
  /** Résultat ou refus de la dernière action, affiché sous la grille jusqu'au prochain clic. */
  let notice = { text: '', isError: false };
  /** Image à resélectionner quand le rapport relu arrive (image renommée ou gardée). */
  /** @type {string | null} */
  let wantedSelection = null;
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

  /** Image du thème sélectionnée (rapport arrivé), ou null : Renommer et Garder celle-ci. */
  /** Image sélectionnée en mode gestion, du thème ou du BaseTheme. */
  function selectedReportImage() {
    const image = selected === null ? undefined : reportImages.get(selected);
    return isManage() && image ? image : null;
  }

  function selectedThemeImage() {
    const image = selected === null ? undefined : reportImages.get(selected);
    return isManage() && image?.group === 'theme' ? image : null;
  }

  /**
   * Bloc « Images d'autres thèmes » : chacune avec « Copier dans ce thème », et « Tout
   * copier » ; introuvables : signalées, sans bouton.
   * @param {import('./api.js').BorrowedImage[]} borrowed
   * @returns {HTMLElement}
   */
  function borrowedBlock(borrowed) {
    const current = request;
    const state = current?.mode === 'manage' ? current.writeState : 'ok';
    const reason =
      state === 'readOnly'
        ? t('imagePicker.actionReadOnly')
        : state === 'unsaved'
          ? t('imagePicker.actionUnsaved')
          : '';
    const isBlocked = state !== 'ok' || isWriting;
    /** @param {string} key @param {string[]} values */
    const copyButton = (key, values) => {
      const button = element('button', t(key, { n: values.length }), 'btn btn-sm btn-secondary');
      button.type = 'button';
      button.disabled = isBlocked;
      button.title = reason;
      button.addEventListener('click', () => {
        void runAction((active) => active.onCopyIn(values), null);
      });
      return button;
    };
    const block = document.createElement('section');
    block.className = 'image-picker-section image-picker-borrowed';
    block.append(
      element('h3', t('imagePicker.borrowed'), 'image-picker-heading'),
      element('p', t('imagePicker.borrowedHint'), 'edit-hint'),
    );
    const list = document.createElement('ul');
    list.className = 'image-check-list';
    const isMultiSkin = new Set(borrowed.map(({ skin }) => skin)).size > 1;
    /** Chemins à copier, une fois chacun (casse et barres ignorées). */
    const toCopy = new Map();
    for (const image of borrowed) {
      const where = describeUses(image.uses, t) || t('imagePicker.borrowedUnused');
      const skin = isMultiSkin ? `${image.skin} — ` : '';
      const item = element('li', `${skin}${image.value} (${image.texture}) — ${where} `);
      if (image.found) {
        const key = image.value.replaceAll('\\', '/').toLowerCase();
        if (!toCopy.has(key)) toCopy.set(key, image.value);
        item.append(copyButton('imagePicker.copyIn', [image.value]));
      } else {
        item.append(element('span', t('imagePicker.borrowedMissing'), 'warning-text'));
      }
      list.append(item);
    }
    block.append(list);
    if (toCopy.size > 1) block.append(copyButton('imagePicker.copyInAll', [...toCopy.values()]));
    return block;
  }

  /** Boutons des actions sur le disque : visibles, actifs, raison du gris. */
  function updateActionButtons() {
    const current = request;
    const isManageMode = current?.mode === 'manage';
    const state = current?.mode === 'manage' ? current.writeState : 'ok';
    const reason =
      state === 'readOnly'
        ? t('imagePicker.actionReadOnly')
        : state === 'unsaved'
          ? t('imagePicker.actionUnsaved')
          : '';
    const isBlocked = state !== 'ok' || isWriting;
    const all = deletable(null);
    // « Supprimer » : l'image sélectionnée seulement (sans sélection, rien).
    const one = selected === null ? [] : deletable(selected);
    const ownImage = selectedThemeImage();
    const keepable = selectedReportImage();
    const copies = keepable && report ? duplicateCopies(report.images, keepable.value) : [];
    deleteButton.hidden = !isManageMode;
    deleteButton.disabled = isBlocked || one.length === 0;
    deleteButton.title = reason;
    deleteAllButton.hidden = !isManageMode || manageFilterValue() !== 'unused';
    deleteAllButton.textContent = t('imagePicker.deleteAll', { n: all.length });
    deleteAllButton.disabled = isBlocked || all.length === 0;
    deleteAllButton.title = reason;
    renameButton.hidden = !isManageMode;
    renameButton.disabled = isBlocked || !ownImage;
    renameButton.title = reason;
    // « Garder celle-ci » : seulement pour une image qui a des copies dans ce thème.
    keepButton.hidden = copies.length === 0;
    keepButton.disabled = isBlocked;
    keepButton.title = reason || t('imagePicker.keepHint', { n: copies.length });
  }

  /**
   * Pose la question d'une action (ou la retire), à la place du champ de renommage.
   * @param {PendingAction | null} action
   */
  function ask(action) {
    pending = action && (action.kind === 'keep' || action.files.length > 0) ? action : null;
    confirmBox.hidden = pending === null;
    if (!pending) return;
    showRename(false);
    if (pending.kind === 'delete') {
      confirmText.textContent =
        pending.files.length === 1
          ? t('imagePicker.deleteOne', { name: fileName(pending.files[0]) })
          : t('imagePicker.deleteMany', { n: pending.files.length });
      setText(confirmOk, 'imagePicker.delete');
      confirmAlt.hidden = true;
    } else {
      confirmText.textContent = t('imagePicker.keepAsk', {
        name: fileName(pending.file),
        n: pending.copies.length,
        copies: pending.copies.map(fileName).join(', '),
      });
      setText(confirmOk, 'imagePicker.keepAndDelete');
      confirmAlt.hidden = false;
    }
    confirmOk.focus();
  }

  /**
   * Montre (ou cache) le champ du nouveau nom de l'image sélectionnée, le nom sans le préfixe
   * de l'écran sélectionné : le préfixe est gardé si on tape directement.
   * @param {boolean} isShown
   */
  function showRename(isShown) {
    const image = isShown ? selectedThemeImage() : null;
    renameForm.hidden = image === null;
    if (!image) return;
    ask(null);
    const { stem, extension, prefixEnd } = renameParts(image.value);
    renameInput.value = stem;
    renameExtension.textContent = extension;
    renameInput.focus();
    renameInput.setSelectionRange(prefixEnd, stem.length);
  }

  /**
   * Exécute une action sur le disque demandée à main.js, puis relit le rapport (réussie ou
   * non, le disque a pu changer).
   * @param {(current: ManageRequest) => Promise<string>} perform  Rend le message affiché.
   * @param {string | null} selectAfter  Image sélectionnée une fois le rapport relu.
   */
  async function runAction(perform, selectAfter) {
    const current = request;
    if (current?.mode !== 'manage') return;
    ask(null);
    showRename(false);
    isWriting = true;
    updateActionButtons();
    let result = notice;
    let selection = selectAfter;
    try {
      result = { text: await perform(current), isError: false };
    } catch (error) {
      result = {
        text:
          error instanceof ApiError
            ? t(`errors.${error.code}`, error.params)
            : t('errors.INTERNAL_ERROR'),
        isError: true,
      };
      selection = selected;
    } finally {
      isWriting = false;
    }
    if (request !== current) return;
    notice = result;
    selected = null;
    wantedSelection = selection;
    report = null;
    reportImages = new Map();
    render();
    fetchReport(current.loadReport);
  }

  /** Confirmation de la question posée ; `deleteCopies` : bouton principal de Garder. */
  function confirmPending(deleteCopies = true) {
    const action = pending;
    if (!action) return;
    if (action.kind === 'delete') {
      void runAction((current) => current.onDelete(action.files), null);
    } else {
      void runAction((current) => current.onKeep(action.file, deleteCopies), action.file);
    }
  }

  /** Renommer : nouveau nom tapé + extension d'origine (rien si le nom n'a pas changé). */
  function submitRename() {
    const image = selectedThemeImage();
    if (!image) return;
    const { stem, extension } = renameParts(image.value);
    const typed = renameInput.value.trim();
    if (typed === '' || typed === stem) {
      showRename(false);
      return;
    }
    const name = `${typed}${extension}`;
    void runAction((current) => current.onRename(image.value, name), name);
  }

  /** Nom, dimensions, poids et usage de l'image sélectionnée, sous la grille. */
  function showSelected() {
    updateActionButtons();
    okButton.disabled = selected === null;
    details.textContent = notice.text;
    details.classList.toggle('is-error', notice.isError);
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
      details.textContent = [
        ...(notice.text ? [notice.text] : []),
        ...duplicate,
        ...(usage ? [usage] : []),
      ].join(' — ');
    }
  }

  /** @param {HTMLButtonElement | undefined} item */
  function select(item) {
    if (!item) return;
    ask(null);
    showRename(false);
    notice = { text: '', isError: false };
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
          if (report.borrowed.length > 0) blocks.push(borrowedBlock(report.borrowed));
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
    ask(null);
    showRename(false);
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
          // Après une action : l'image renommée ou gardée reste sélectionnée.
          if (wantedSelection !== null && reportImages.has(wantedSelection)) {
            selected = wantedSelection;
          }
          wantedSelection = null;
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
    if (selected !== null) ask({ kind: 'delete', files: deletable(selected) });
  });
  deleteAllButton.addEventListener('click', () => ask({ kind: 'delete', files: deletable(null) }));
  keepButton.addEventListener('click', () => {
    const image = selectedReportImage();
    if (!image || !report) return;
    ask({ kind: 'keep', file: image.value, copies: duplicateCopies(report.images, image.value) });
  });
  renameButton.addEventListener('click', () => showRename(true));
  confirmOk.addEventListener('click', () => confirmPending(true));
  confirmAlt.addEventListener('click', () => confirmPending(false));
  confirmCancel.addEventListener('click', () => ask(null));
  renameForm.addEventListener('submit', (event) => {
    event.preventDefault();
    submitRename();
  });
  renameCancel.addEventListener('click', () => showRename(false));
  renameInput.addEventListener('keydown', (event) => {
    // Échap : abandonne le renommage sans fermer la fenêtre.
    if (event.key !== 'Escape') return;
    event.preventDefault();
    event.stopPropagation();
    showRename(false);
  });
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
    ask(null);
    showRename(false);
    notice = { text: '', isError: false };
    wantedSelection = null;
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
