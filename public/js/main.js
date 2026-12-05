// @ts-check
/**
 * Assemblage de l'interface : aperçu, sélecteurs et mode édition.
 * @module main
 */
import {
  ApiError,
  getBackgrounds,
  getEditedPreview,
  getFonts,
  getGameLanguages,
  getPreview,
  getThemes,
  importFont,
  saveTheme,
  saveThemeAs,
} from './api.js';
import { initAboutDialog, initLanguageItems } from './appMenu.js';
import { createEditPanel } from './editPanel.js';
import { createEditSession, hitAt, sectionBox } from './editState.js';
import { setGameFonts } from './fontRegistry.js';
import { initI18n, onLanguageChange, t } from './i18n.js';
import { clearImageCache, drawPreview, USDX_HEIGHT, USDX_WIDTH } from './previewCanvas.js';
import { renderPalette, renderWarnings } from './previewInfo.js';
import { initScreenTabs } from './screenTabs.js';
import { createThemeSelectors } from './themeSelectors.js';
import { renderTypography } from './typographyInfo.js';

/** Délai avant de redemander l'aperçu pendant une saisie (glisser une couleur, taper une taille). */
const EDIT_PREVIEW_DELAY_MS = 150;
const SAVED_MESSAGE_MS = 4000;

/** @param {string} id */
const byId = (id) => /** @type {HTMLElement} */ (document.getElementById(id));
/** @param {string} id */
const selectById = (id) => /** @type {HTMLSelectElement} */ (byId(id));
/** @param {string} id */
const buttonById = (id) => /** @type {HTMLButtonElement} */ (byId(id));

const canvas = /** @type {HTMLCanvasElement} */ (byId('preview-canvas'));
const hoverBox = byId('hover-box');
const selectionBox = byId('selection-box');
const editButtons = {
  toggle: buttonById('edit-toggle'),
  save: buttonById('edit-save'),
  saveAs: buttonById('edit-save-as'),
  exit: buttonById('edit-exit'),
  status: byId('edit-status'),
};
/** Fenêtres Bootstrap (bootstrap.bundle.min.js, chargé avant ce module). */
const { Modal } = /** @type {any} */ (window).bootstrap;
const saveAsDialog = Modal.getOrCreateInstance(byId('save-as-dialog'));
const exitDialog = Modal.getOrCreateInstance(byId('exit-dialog'));
const saveAsName = /** @type {HTMLInputElement} */ (byId('save-as-name'));

/** @type {import('./api.js').ThemePreview | null} */
let preview = null;
/** Numéro de la dernière demande d'aperçu : une réponse plus ancienne est ignorée. */
let requestId = 0;
/** Zones des textes modifiables de l'écran affiché (coordonnées USDX). */
/** @type {import('./sceneRenderer.js').HitBox[]} */
let hits = [];
let isEditing = false;
let isSaving = false;
/** @type {ReturnType<typeof setTimeout> | undefined} */
let previewTimer;
/** @type {ReturnType<typeof setTimeout> | undefined} */
let statusTimer;
const session = createEditSession();
/** Fonds proposés pour le skin affiché, et la clé « thème|skin » correspondante. */
/** @type {{ screen: import('./api.js').BackgroundChoice[], popup: import('./api.js').BackgroundChoice[] }} */
let backgrounds = { screen: [], popup: [] };
/** Écran « Quitter » : menu principal visible sous la fenêtre (sinon la fenêtre seule). */
let showUnder = false;
let backgroundsKey = '';

// ---------- Aperçu ----------

/** Redessine l'écran actif avec l'aperçu courant, et décrit l'image pour les lecteurs d'écran. */
/**
 * Écran à dessiner. « Quitter » sans le menu dessous : la fenêtre seule, sur fond noir.
 * @param {import('./api.js').ScreenPreview | null} screen
 * @returns {import('./api.js').ScreenPreview | null}
 */
function visiblePart(screen) {
  if (!screen || showUnder || !screen.elements?.some((element) => element.under)) return screen;
  return {
    ...screen,
    url: null,
    elements: screen.elements.filter((element) => !element.under),
  };
}

function renderScreen() {
  const screenId = activeScreen();

  const fullScreen = preview?.screens[screenId] ?? null;
  const screen = visiblePart(fullScreen);
  // Fenêtre par-dessus un écran (« Quitter », « Recherche ») : case « écran dessous ».
  byId('show-under-field').hidden = !fullScreen?.elements?.some((element) => element.under);
  const message = preview ? t('preview.noBackground') : t('preview.noTheme');
  canvas.setAttribute(
    'aria-label',
    preview
      ? t('preview.canvasDescription', {
          screen: t(`screens.${screenId}`),
          theme: preview.theme,
          skin: preview.skin,
          color: t(`colors.${preview.color}`),
        })
      : t('preview.canvasLabel'),
  );
  renderBackgroundFile(fullScreen);
  renderTypography(byId('typography'), screen?.elements ?? null, preview?.fontNames ?? []);
  renderTypography(byId('edit-typography'), screen?.elements ?? null, preview?.fontNames ?? []);
  if (isEditing && preview) panel.update(preview, screen?.elements ?? [], screen, backgrounds);
  drawPreview(canvas, screen, message)
    .then((boxes) => {
      if (!boxes) return;
      hits = boxes;
      showSelection();
    })
    .catch(console.error);
}

/**
 * Fichier de fond de l'écran (et nom de la texture dans le skin, en dessous).
 * @param {import('./api.js').ScreenPreview | null} screen
 */
function renderBackgroundFile(screen) {
  const target = byId('background-file');
  // « Quitter » : la fenêtre d'abord, puis le fond de l'écran s'il est affiché dessous.
  const shown = [
    ...(screen?.dialog ? [screen.dialog] : []),
    ...(screen?.texture && screen.url !== null
      ? [{ texture: screen.texture, file: screen.file }]
      : []),
  ];
  if (shown.length === 0) {
    target.textContent = preview ? t('background.none') : '';
    return;
  }
  target.replaceChildren(
    ...shown.flatMap(({ texture, file }) => {
      const name = document.createElement('span');
      name.textContent = file ?? t('background.undefined');
      const textureName = document.createElement('span');
      textureName.className = 'background-texture';
      textureName.textContent = texture;
      return [name, textureName];
    }),
  );
}

/** @param {import('./themeSelectors.js').Selection} selection */
async function loadPreview({ theme, skin, color, lang }) {
  const id = ++requestId;
  try {
    const { data } =
      isEditing && session.isDirty()
        ? await getEditedPreview(theme, skin, color, lang, session.edits(), session.skinEdits())
        : await getPreview(theme, skin, color, lang);
    if (id !== requestId) return;
    preview = data;
    if (isEditing) await loadBackgrounds();
    if (id !== requestId) return;
    // Couleur du jeu sans effet : les couleurs propres au thème prennent la place des
    // couleurs standards (ColorDark…). Sinon, standards en haut, couleurs du thème en dessous.
    renderPalette(byId('palette'), data.usesSkinColor ? data.palette : data.themeColors);
    renderPalette(byId('theme-colors'), data.usesSkinColor ? data.themeColors : {});
    selectors.setColorUseful(data.usesSkinColor);
    renderWarnings(byId('warnings'), data.warnings);
  } catch (error) {
    if (id !== requestId) return;
    preview = null;
    showError(error);
  }
  renderScreen();
  updateEditButtons();
}

/** Liste des fonds du skin affiché (relue quand le thème ou le skin change). */
async function loadBackgrounds() {
  if (!preview) return;
  const key = `${preview.theme}|${preview.skin}`;
  if (key === backgroundsKey) return;
  try {
    const [screen, popup] = await Promise.all([
      getBackgrounds(preview.theme, preview.skin, 'screen'),
      getBackgrounds(preview.theme, preview.skin, 'popup'),
    ]);
    backgrounds = { screen: screen.data, popup: popup.data };
    backgroundsKey = key;
  } catch (error) {
    backgrounds = { screen: [], popup: [] };
    showError(error);
  }
}

/** Aperçu redemandé peu après la dernière modification (pas à chaque mouvement de souris). */
function schedulePreview() {
  clearTimeout(previewTimer);
  previewTimer = setTimeout(() => loadPreview(selectors.current()), EDIT_PREVIEW_DELAY_MS);
}

/** @param {unknown} error */
function showError(error) {
  const code = error instanceof ApiError ? error.code : 'INTERNAL_ERROR';
  renderWarnings(byId('warnings'), [{ code, message: t(`errors.${code}`), params: {} }]);
}

/** Polices du jeu (fonts.ini) : vraies polices dans l'aperçu, bouton d'import. */
async function loadGameFonts() {
  try {
    const { data } = await getFonts();
    setGameFonts(data.fonts);
    byId('font-import-open').hidden = !data.canImport;
  } catch {
    setGameFonts([]);
  }
}

/**
 * Fichier choisi → base64 (sans l'en-tête « data:… »).
 * @param {File} file
 * @returns {Promise<string>}
 */
function readBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.addEventListener('load', () => resolve(String(reader.result).replace(/^[^,]*,/, '')));
    reader.addEventListener('error', () => reject(reader.error));
    reader.readAsDataURL(file);
  });
}

const fontImportDialog = Modal.getOrCreateInstance(byId('font-import-dialog'));

/** @param {SubmitEvent} event */
async function submitFontImport(event) {
  event.preventDefault();
  const name = /** @type {HTMLInputElement} */ (byId('font-import-name')).value.trim();
  const regular = /** @type {HTMLInputElement} */ (byId('font-import-regular')).files?.[0];
  const bold = /** @type {HTMLInputElement} */ (byId('font-import-bold')).files?.[0];
  const errorBox = byId('font-import-error');
  errorBox.textContent = '';
  if (!name || !regular) {
    errorBox.textContent = t('fonts.missing');
    return;
  }
  const submit = buttonById('font-import-submit');
  submit.disabled = true;
  try {
    const { data } = await importFont(
      name,
      await readBase64(regular),
      bold ? await readBase64(bold) : null,
    );
    fontImportDialog.hide();
    await loadGameFonts();
    await loadPreview(selectors.current());
    flashStatus(t('fonts.imported', { name, n: data.index }));
  } catch (error) {
    const code = error instanceof ApiError ? error.code : 'INTERNAL_ERROR';
    errorBox.textContent = t(`errors.${code}`);
  } finally {
    submit.disabled = false;
  }
}

/** (Re)lit la liste des thèmes sur le serveur. */
async function loadThemes() {
  await loadGameFonts();
  try {
    const [{ data }, { data: gameLanguages }] = await Promise.all([
      getThemes(),
      getGameLanguages(),
    ]);
    clearImageCache();
    selectors.setThemes(data, gameLanguages);
    selectors.setLocked(isEditing);
    byId('no-themes').hidden = data.length > 0;
  } catch (error) {
    showError(error);
  }
}

// ---------- Mode édition : cadres sur l'aperçu ----------

/**
 * Place un cadre sur une zone de l'aperçu (coordonnées USDX → % du canvas).
 * @param {HTMLElement} element
 * @param {{ x: number, y: number, w: number, h: number } | null} box
 */
function placeBox(element, box) {
  element.hidden = !box;
  if (!box) return;
  element.style.left = `${(box.x / USDX_WIDTH) * 100}%`;
  element.style.top = `${(box.y / USDX_HEIGHT) * 100}%`;
  element.style.width = `${(box.w / USDX_WIDTH) * 100}%`;
  element.style.height = `${(box.h / USDX_HEIGHT) * 100}%`;
}

function showSelection() {
  const section = isEditing ? panel.selected() : null;
  placeBox(selectionBox, section ? sectionBox(hits, section) : null);
}

/**
 * Point du canvas sous la souris, en coordonnées USDX.
 * @param {MouseEvent} event
 */
function usdxPoint(event) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: ((event.clientX - rect.left) / rect.width) * USDX_WIDTH,
    y: ((event.clientY - rect.top) / rect.height) * USDX_HEIGHT,
  };
}

/** @param {string | null} section */
function selectText(section) {
  panel.select(section);
  renderScreen();
}

canvas.addEventListener('click', (event) => {
  if (!isEditing) return;
  const { x, y } = usdxPoint(event);
  selectText(hitAt(hits, x, y)?.section ?? null);
});
canvas.addEventListener('mousemove', (event) => {
  if (!isEditing) return;
  const { x, y } = usdxPoint(event);
  const hit = hitAt(hits, x, y);
  placeBox(
    hoverBox,
    hit && hit.section !== panel.selected() ? sectionBox(hits, hit.section) : null,
  );
  canvas.style.cursor = hit ? 'pointer' : '';
});
canvas.addEventListener('mouseleave', () => placeBox(hoverBox, null));

// ---------- Mode édition : boutons ----------

function updateEditButtons() {
  const isDirty = session.isDirty();
  const canWrite = preview?.isWritable ?? false;
  document.body.classList.toggle('is-editing', isEditing);
  for (const button of [editButtons.save, editButtons.saveAs, editButtons.exit]) {
    button.hidden = !isEditing;
  }
  editButtons.toggle.disabled = !preview;
  editButtons.save.disabled = isSaving || !isDirty || !canWrite;
  editButtons.saveAs.disabled = isSaving || !isDirty;
  // Thème du jeu : « Enregistrer » reste grisé, l'infobulle dit pourquoi.
  editButtons.save.title = isEditing && !canWrite ? t('edit.readOnly') : '';
  if (isDirty) {
    clearTimeout(statusTimer);
    setStatus(t('edit.unsaved'), true);
  } else if (!isEditing) {
    setStatus('', false);
  }
  byId('reload-themes').toggleAttribute('disabled', isEditing);
  // Un fond changé concerne ce skin : on ne change pas de skin avant d'enregistrer ou quitter.
  selectors.setLocked(isEditing, isEditing && Object.keys(session.skinEdits()).length > 0);
}

/**
 * @param {string} text
 * @param {boolean} isDirty
 */
function setStatus(text, isDirty) {
  const label = document.createElement('span');
  label.className = 'status-text';
  label.textContent = text;
  editButtons.status.replaceChildren(label);
  editButtons.status.classList.toggle('is-dirty', isDirty);
  // Point seul quand il y a des modifications : le texte complet en infobulle.
  editButtons.status.title = isDirty ? text : '';
}

/** @param {string} text  Message affiché quelques secondes (« Enregistré »). */
function flashStatus(text) {
  setStatus(text, false);
  clearTimeout(statusTimer);
  statusTimer = setTimeout(() => setStatus('', false), SAVED_MESSAGE_MS);
}

async function startEditing() {
  isEditing = true;
  session.reset();
  panel.select(null);
  panel.show(true);
  updateEditButtons();
  await loadBackgrounds();
  renderScreen();
}

/** Quitte le mode édition ; les modifications en attente sont abandonnées. */
function stopEditing() {
  const hadChanges = session.isDirty();
  isEditing = false;
  session.reset();
  panel.select(null);
  panel.show(false);
  placeBox(hoverBox, null);
  placeBox(selectionBox, null);
  canvas.style.cursor = '';
  updateEditButtons();
  if (hadChanges) loadPreview(selectors.current());
  else renderScreen();
}

async function save() {
  if (!preview || !session.isDirty()) return;
  isSaving = true;
  updateEditButtons();
  try {
    await saveTheme(preview.theme, session.edits(), preview.version, {
      skin: preview.skin,
      edits: session.skinEdits(),
      version: preview.skinVersion,
    });
    session.reset();
    // Les images gardées en mémoire portent les mêmes adresses qu'avant l'enregistrement :
    // on les oublie pour afficher les fonds enregistrés.
    clearImageCache();
    await loadPreview(selectors.current());
    flashStatus(t('edit.saved'));
  } catch (error) {
    showError(error);
  } finally {
    isSaving = false;
    updateEditButtons();
  }
}

function openSaveAs() {
  if (!preview) return;
  saveAsName.value = `${preview.theme}-copie`;
  saveAsName.classList.remove('is-invalid');
  saveAsDialog.show();
}

/** @param {SubmitEvent} event */
async function submitSaveAs(event) {
  event.preventDefault();
  if (!preview || isSaving) return;
  const name = saveAsName.value.trim();
  isSaving = true;
  buttonById('save-as-submit').disabled = true;
  try {
    await saveThemeAs(preview.theme, name, session.edits(), {
      skin: preview.skin,
      edits: session.skinEdits(),
    });
    session.reset();
    saveAsDialog.hide();
    // Le nouveau thème devient le thème affiché et édité.
    selectors.rememberTheme(name);
    await loadThemes();
    flashStatus(t('edit.created', { name }));
  } catch (error) {
    const code = error instanceof ApiError ? error.code : 'INTERNAL_ERROR';
    byId('save-as-error').textContent = t(`errors.${code}`);
    saveAsName.classList.add('is-invalid');
    saveAsName.focus();
  } finally {
    isSaving = false;
    buttonById('save-as-submit').disabled = false;
    updateEditButtons();
  }
}

editButtons.toggle.addEventListener('click', startEditing);
editButtons.save.addEventListener('click', save);
editButtons.saveAs.addEventListener('click', openSaveAs);
editButtons.exit.addEventListener('click', () => {
  if (session.isDirty()) exitDialog.show();
  else stopEditing();
});
byId('exit-confirm').addEventListener('click', () => {
  exitDialog.hide();
  stopEditing();
});
byId('save-as-form').addEventListener('submit', (event) =>
  submitSaveAs(/** @type {SubmitEvent} */ (event)),
);
byId('save-as-dialog').addEventListener('shown.bs.modal', () => saveAsName.select());
saveAsName.addEventListener('input', () => saveAsName.classList.remove('is-invalid'));
document.addEventListener('keydown', (event) => {
  if (
    event.key === 'Escape' &&
    isEditing &&
    panel.selected() &&
    !document.querySelector('.modal.show')
  ) {
    selectText(null);
  }
});
// Fermer l'onglet avec des modifications non enregistrées : le navigateur demande confirmation.
window.addEventListener('beforeunload', (event) => {
  if (isEditing && session.isDirty()) event.preventDefault();
});

// ---------- Démarrage ----------

await initI18n();
initLanguageItems(byId('language-items'));
initAboutDialog(byId('about-dialog'));
const panel = createEditPanel(
  {
    panel: byId('edit-panel'),
    background: selectById('edit-background'),
    backgroundTexture: byId('edit-background-texture'),
    screenBackgroundField: byId('edit-screen-bg-field'),
    dialogField: byId('edit-dialog-field'),
    dialog: selectById('edit-dialog'),
    dialogHint: byId('edit-dialog-hint'),
    dialogTexture: byId('edit-dialog-texture'),
    element: selectById('edit-element'),
    fields: /** @type {HTMLFieldSetElement} */ (byId('edit-text-fields')),
    size: /** @type {HTMLInputElement} */ (byId('edit-size')),
    x: /** @type {HTMLInputElement} */ (byId('edit-x')),
    y: /** @type {HTMLInputElement} */ (byId('edit-y')),
    positionHint: byId('edit-position-hint'),
    fonts: byId('edit-fonts'),
    color: selectById('edit-color'),
    colorSwatch: byId('edit-color-swatch'),
    align: selectById('edit-align'),
    font: selectById('edit-font'),
    style: selectById('edit-style'),
    colors: byId('edit-colors'),
    noColors: byId('edit-no-colors'),
  },
  {
    onSelect: selectText,
    onTextChange(section, key, value) {
      session.set(section, key, value);
      updateEditButtons();
      schedulePreview();
    },
    onColorChange(name, value) {
      session.set('Colors', name, value);
      updateEditButtons();
      schedulePreview();
    },
    onBackgroundChange(texture, file) {
      session.setBackground(texture, file);
      updateEditButtons();
      schedulePreview();
    },
  },
);
const activeScreen = initScreenTabs(byId('screen-tabs'), byId('preview-panel'), renderScreen);
const selectors = createThemeSelectors(
  {
    theme: selectById('theme-select'),
    skin: selectById('skin-select'),
    color: selectById('color-select'),
    lang: selectById('game-language-select'),
  },
  loadPreview,
);
byId('reload-themes').addEventListener('click', loadThemes);
byId('font-import-open').addEventListener('click', () => {
  /** @type {HTMLFormElement} */ (byId('font-import-form')).reset();
  byId('font-import-error').textContent = '';
  fontImportDialog.show();
});
byId('font-import-form').addEventListener('submit', (event) =>
  submitFontImport(/** @type {SubmitEvent} */ (event)),
);
byId('show-under').addEventListener('change', (event) => {
  showUnder = /** @type {HTMLInputElement} */ (event.target).checked;
  renderScreen();
});
onLanguageChange(() => {
  selectors.translate();
  panel.reset();
  if (preview) selectors.setColorUseful(preview.usesSkinColor);
  if (preview) renderWarnings(byId('warnings'), preview.warnings);
  updateEditButtons();
  renderScreen();
});
renderScreen();
await loadThemes();
