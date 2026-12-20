// @ts-check
/**
 * Thème → Icônes : les icônes du skin partagées par plusieurs écrans (ex. `PartyIcon`, que
 * Modern montre sur 14 écrans). Changer une icône ici change la ligne du skin, donc l'icône
 * de tous les écrans qui l'utilisent. Les éléments qui ont leur propre image (choisie pour
 * eux seuls dans l'éditeur) sont signalés, avec « Revenir à l'icône commune ».
 * @module iconPanel
 */
import { getIcons, textureImageUrl } from './api.js';
import { t } from './i18n.js';
import { describeUses } from './imageCheckText.js';

/**
 * @typedef {object} IconContext  Thème affiché et modifications en attente.
 * @property {string} theme
 * @property {string} skin
 * @property {import('./api.js').ThemeEdits} edits
 * @property {import('./api.js').ThemeEdits} skinEdits
 * @property {boolean} isWritable  Thème du dossier de travail (import possible).
 * @property {import('./api.js').BackgroundChoice[]} images  Images PNG proposées.
 */

/**
 * @typedef {object} IconHooks
 * @property {() => IconContext | null} context
 * @property {(texture: string, file: string) => void} choose  Nouveau fichier de l'icône.
 * @property {(sections: string[], texture: string) => void} revert  Sections remises sur
 *   l'icône commune.
 * @property {(texture: string, file: File) => Promise<string>} importFile  Copie l'image
 *   puis la choisit ; renvoie le message à afficher.
 * @property {(error: unknown) => void} showError
 */

/**
 * @param {string} tag
 * @param {string} [className]
 * @param {string} [text]
 */
function node(tag, className = '', text = '') {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text) element.textContent = text;
  return element;
}

/**
 * Liste des images, groupées par dossier ; le fichier actuel est ajouté s'il n'y est pas.
 * @param {string | null} current
 * @param {import('./api.js').BackgroundChoice[]} images
 */
function imageSelect(current, images) {
  const select = /** @type {HTMLSelectElement} */ (node('select', 'form-select form-select-sm'));
  if (!current) {
    const empty = /** @type {HTMLOptionElement} */ (node('option', '', t('icons.missing')));
    empty.value = '';
    empty.disabled = true;
    select.append(empty);
  } else if (!images.some((image) => image.value === current)) {
    const option = /** @type {HTMLOptionElement} */ (node('option', '', current));
    option.value = current;
    select.append(option);
  }
  /** @type {Map<string, HTMLOptGroupElement>} */
  const groups = new Map();
  for (const image of images) {
    let group = groups.get(image.folder);
    if (!group) {
      group = /** @type {HTMLOptGroupElement} */ (node('optgroup'));
      group.label = image.folder || t('edit.themesFolder');
      groups.set(image.folder, group);
      select.append(group);
    }
    // Nom du fichier seul : le dossier est le titre du groupe.
    const option = /** @type {HTMLOptionElement} */ (
      node('option', '', image.value.split('/').pop() ?? image.value)
    );
    option.value = image.value;
    group.append(option);
  }
  select.value = current ?? '';
  return select;
}

/**
 * @param {HTMLElement} root  Bloc `[data-theme-panel="icons"]`.
 * @param {IconHooks} hooks
 */
export function createIconPanel(root, hooks) {
  const list = /** @type {HTMLElement} */ (root.querySelector('.icon-list'));
  const fileInput = /** @type {HTMLInputElement} */ (root.querySelector('input[type="file"]'));
  /** Icône dont l'image est en cours d'import. */
  let importing = '';
  /** Message d'import affiché sous une icône jusqu'au prochain changement de thème. */
  let note = { key: '', texture: '', text: '' };
  /** Signature du dernier affichage : rien n'est relu si rien n'a changé. */
  let shownKey = '';
  /** Change après un import : les vignettes ne restent pas sur l'ancienne image. */
  let stamp = Date.now();
  let requestId = 0;

  fileInput.addEventListener('change', async () => {
    const file = fileInput.files?.[0];
    const texture = importing;
    fileInput.value = '';
    const context = hooks.context();
    if (!file || !texture || !context) return;
    try {
      const text = await hooks.importFile(texture, file);
      stamp = Date.now();
      note = { key: `${context.theme}|${context.skin}`, texture, text };
      shownKey = '';
      await refresh();
    } catch (error) {
      hooks.showError(error);
    }
  });

  /**
   * Bloc d'une icône : vignette, nom, écrans, liste d'images, import, éléments remplacés.
   * @param {import('./api.js').IconTexture} icon
   * @param {IconContext} context
   */
  function iconBlock(icon, context) {
    const block = node('section', 'edit-section icon-item');
    const head = node('div', 'icon-head');
    const thumb = node('div', 'icon-thumb');
    if (icon.file) {
      const image = /** @type {HTMLImageElement} */ (node('img'));
      image.alt = '';
      image.src = textureImageUrl(context.theme, context.skin, icon.texture, icon.file, stamp);
      image.addEventListener('error', () => image.remove());
      thumb.append(image);
    }
    const title = node('div', 'icon-title');
    title.append(node('h3', 'side-title', icon.texture));
    const where = describeUses(icon.uses, t);
    title.append(
      node(
        'p',
        'edit-hint',
        where ? t('icons.uses', { n: icon.uses.length, screens: where }) : t('icons.unused'),
      ),
    );
    head.append(thumb, title);
    block.append(head);

    const select = imageSelect(icon.file, context.images);
    select.setAttribute('aria-label', t('icons.image', { name: icon.texture }));
    select.addEventListener('change', () => hooks.choose(icon.texture, select.value));
    block.append(select);

    if (context.isWritable) {
      const button = node('button', 'btn btn-sm btn-save-as', t('icons.import'));
      button.setAttribute('type', 'button');
      button.addEventListener('click', () => {
        importing = icon.texture;
        fileInput.click();
      });
      block.append(button);
    }

    if (icon.overrides.length > 0) {
      const names = icon.overrides
        .map((item) => `${t(`gameScreens.${item.screen}`)} (${item.section})`)
        .join(', ');
      block.append(node('p', 'warning-text', t('icons.overridden', { names })));
      const revert = node('button', 'btn btn-sm btn-discard', t('icons.revert'));
      revert.setAttribute('type', 'button');
      revert.addEventListener('click', () =>
        hooks.revert(
          icon.overrides.map((item) => item.section),
          icon.texture,
        ),
      );
      block.append(revert);
    }

    if (note.key === `${context.theme}|${context.skin}` && note.texture === icon.texture) {
      const status = node('p', 'edit-hint', note.text);
      status.setAttribute('role', 'status');
      block.append(status);
    }
    return block;
  }

  /**
   * Icônes affichées par le thème (ou remplacées), puis, repliées, celles du skin que rien
   * n'affiche (ex. `LyricIcon_P1`). Ces dernières ne sont construites qu'à l'ouverture : la
   * liste d'images de chaque bloc est longue.
   * @param {import('./api.js').IconTexture[]} icons
   * @param {IconContext} context
   * @returns {HTMLElement[]}
   */
  function iconBlocks(icons, context) {
    if (icons.length === 0) return [node('p', 'edit-hint', t('icons.none'))];
    const isShownByTheme = (/** @type {import('./api.js').IconTexture} */ icon) =>
      icon.uses.length > 0 || icon.overrides.length > 0;
    const shown = icons.filter(isShownByTheme);
    const others = icons.filter((icon) => !isShownByTheme(icon));
    /** @type {HTMLElement[]} */
    const blocks = shown.map((icon) => iconBlock(icon, context));
    if (others.length > 0) {
      const details = /** @type {HTMLDetailsElement} */ (node('details', 'icon-others'));
      details.append(node('summary', 'icon-others-title', t('icons.others', { n: others.length })));
      details.addEventListener(
        'toggle',
        () => details.append(...others.map((icon) => iconBlock(icon, context))),
        { once: true },
      );
      blocks.push(details);
    }
    return blocks;
  }

  /** Relit les icônes si le thème, le skin ou les modifications en attente ont changé. */
  async function refresh() {
    const context = hooks.context();
    if (!context) {
      shownKey = '';
      list.replaceChildren(node('p', 'edit-hint', t('icons.noTheme')));
      return;
    }
    const key = JSON.stringify([
      context.theme,
      context.skin,
      context.edits,
      context.skinEdits,
      context.isWritable,
      context.images.length,
    ]);
    if (key === shownKey) return;
    const id = ++requestId;
    try {
      const { data } = await getIcons(
        context.theme,
        context.skin,
        context.edits,
        context.skinEdits,
      );
      if (id !== requestId) return;
      shownKey = key;
      list.replaceChildren(...iconBlocks(data, context));
    } catch (error) {
      if (id === requestId) hooks.showError(error);
    }
  }

  return {
    refresh,
    /** Bloc visible (panneau ouvert sur Icônes) : seul cas où il faut le tenir à jour. */
    isShown: () => !root.hidden && Boolean(root.closest('.offcanvas.show')),
    /** Retraduit les textes (changement de langue) : relu tout de suite s'il est visible. */
    translate() {
      shownKey = '';
      if (!root.hidden && root.closest('.offcanvas.show')) refresh();
    },
  };
}
