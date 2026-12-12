// @ts-check
/**
 * Menu flottant : choix de la langue et fenêtre « À propos » (version, état du serveur).
 * L'ouverture du menu et de la fenêtre est gérée par Bootstrap (data-bs-toggle).
 * @module appMenu
 */
import { getHealth } from './api.js';
import { getLanguage, LANGUAGE_NAMES, SUPPORTED_LANGUAGES, setLanguage, t } from './i18n.js';
import { TEXT_SIZES } from './settings.js';

/**
 * Une entrée de menu par langue, la langue courante cochée.
 * @param {HTMLElement} container
 */
export function initLanguageItems(container) {
  const items = SUPPORTED_LANGUAGES.map((code) => {
    const item = document.createElement('button');
    item.type = 'button';
    item.className = 'dropdown-item';
    item.setAttribute('role', 'menuitemradio');
    item.lang = code;
    item.dataset.language = code;
    item.textContent = LANGUAGE_NAMES[/** @type {keyof typeof LANGUAGE_NAMES} */ (code)];
    return item;
  });
  const refresh = () => {
    for (const item of items) {
      item.setAttribute('aria-checked', String(item.dataset.language === getLanguage()));
    }
  };
  container.replaceChildren(...items);
  container.addEventListener('click', (event) => {
    const item = /** @type {HTMLElement} */ (event.target).closest('[data-language]');
    if (!(item instanceof HTMLElement)) return;
    setLanguage(/** @type {string} */ (item.dataset.language))
      .then(refresh)
      .catch(console.error);
  });
  refresh();
}

/**
 * Une entrée de menu par taille du texte de l'interface, la taille courante cochée.
 * @param {HTMLElement} container
 * @param {import('./settings.js').TextSize} current
 * @param {(size: import('./settings.js').TextSize) => void} onChange
 */
export function initTextSizeItems(container, current, onChange) {
  const sizes = /** @type {import('./settings.js').TextSize[]} */ (Object.keys(TEXT_SIZES));
  const items = sizes.map((size) => {
    const item = document.createElement('button');
    item.type = 'button';
    item.className = 'dropdown-item';
    item.setAttribute('role', 'menuitemradio');
    item.dataset.textSize = size;
    item.dataset.i18n = `menu.textSizes.${size}`;
    item.textContent = t(`menu.textSizes.${size}`);
    return item;
  });
  /** @param {string} selected */
  const refresh = (selected) => {
    for (const item of items) {
      item.setAttribute('aria-checked', String(item.dataset.textSize === selected));
    }
  };
  container.replaceChildren(...items);
  container.addEventListener('click', (event) => {
    const item = /** @type {HTMLElement} */ (event.target).closest('[data-text-size]');
    if (!(item instanceof HTMLElement)) return;
    const size = /** @type {import('./settings.js').TextSize} */ (item.dataset.textSize);
    refresh(size);
    onChange(size);
  });
  refresh(current);
}

/**
 * Remplit la fenêtre « À propos » à chaque ouverture (état du serveur à jour).
 * @param {HTMLElement} dialog
 */
export function initAboutDialog(dialog) {
  const version = /** @type {HTMLElement} */ (dialog.querySelector('#about-version'));
  const status = /** @type {HTMLElement} */ (dialog.querySelector('#server-status'));
  dialog.addEventListener('show.bs.modal', async () => {
    status.textContent = t('status.connecting');
    status.className = 'badge text-bg-secondary';
    try {
      const health = await getHealth();
      version.textContent = health.version ?? '—';
      status.textContent = t('status.ok');
      status.className = 'badge text-bg-success';
    } catch {
      status.textContent = t('status.unreachable');
      status.className = 'badge text-bg-danger';
    }
  });
}
