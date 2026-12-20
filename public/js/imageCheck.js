// @ts-check
/**
 * Thème → Vérifier les images… : fenêtre qui liste, skin par skin, les images manquantes
 * « À corriger » (utilisées par un écran) puis « Sans effet » (rien ne les utilise).
 * @module imageCheck
 */
import { getImageCheck } from './api.js';
import { t } from './i18n.js';
import { describeUses } from './imageCheckText.js';

const { Modal } = /** @type {any} */ (window).bootstrap;

/** @param {string} id */
const byId = (id) => /** @type {HTMLElement} */ (document.getElementById(id));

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
 * Ligne d'une image : « fichier (texture) — écrans ».
 * @param {import('./api.js').ImageCheckItem} item
 */
function imageLine(item) {
  const file = item.file ?? t('imageCheck.undeclared');
  const where = describeUses(item.uses, t);
  return element('li', `${file} (${item.texture})${where ? ` — ${where}` : ''}`);
}

/**
 * Titre + liste d'un groupe (rien si le groupe est vide).
 * @param {import('./api.js').ImageCheckItem[]} items
 * @param {string} titleKey
 * @param {string} className
 */
function group(items, titleKey, className) {
  if (items.length === 0) return [];
  const list = document.createElement('ul');
  list.className = 'image-check-list';
  list.replaceChildren(...items.map(imageLine));
  return [element('p', t(titleKey, { n: items.length }), `mb-1 ${className}`), list];
}

/**
 * Ouvre la fenêtre pour un thème (version enregistrée). Les erreurs réseau remontent à
 * l'appelant.
 * @param {string} theme
 * @returns {Promise<void>}
 */
export async function openImageCheck(theme) {
  const { data } = await getImageCheck(theme);
  const body = byId('image-check-body');
  const isSingleSkin = data.skins.length === 1;
  const nodes = data.skins.flatMap((report) => {
    const fix = report.images.filter((item) => item.verdict === 'fix');
    const harmless = report.images.filter((item) => item.verdict === 'harmless');
    const content =
      report.images.length === 0
        ? [element('p', t('imageCheck.allFound'), 'mb-2')]
        : [
            ...group(fix, 'imageCheck.fix', 'warning-text'),
            ...group(harmless, 'imageCheck.harmless', 'edit-hint'),
          ];
    return isSingleSkin
      ? content
      : [element('h3', t('imageCheck.skin', { name: report.skin }), 'fs-6 mt-2'), ...content];
  });
  body.replaceChildren(...nodes);
  Modal.getOrCreateInstance(byId('image-check-dialog')).show();
}
