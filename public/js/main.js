// @ts-check
/**
 * Assemblage de l'interface : aperçu, sélecteurs et mode édition.
 * @module main
 */
import {
  ApiError,
  copyImagesIntoTheme,
  copyThemeToGame,
  deleteThemeImages,
  getBackgrounds,
  getEditedPreview,
  getFontChange,
  getFonts,
  getGameLanguages,
  getPinnedEdit,
  getPreview,
  getThemeImages,
  getThemes,
  importBackground,
  importButtonImage,
  importFont,
  importIcon,
  keepThemeImage,
  renameThemeImage,
  saveTheme,
  saveThemeAs,
  textureImageUrl,
} from './api.js';
import { initAboutDialog, initLanguageItems, initTextSizeItems } from './appMenu.js';
import {
  backgroundPrefix,
  buttonImagePrefix,
  MAX_BACKGROUND_BYTES,
  suggestBackgroundName,
  suggestElementImageName,
} from './backgroundName.js';
import { createColorPanel } from './colorPanel.js';
import { createEditPanel } from './editPanel.js';
import {
  arrowStep,
  createEditSession,
  hitAt,
  mainButtonEntries,
  ownTexture,
  raiseHits,
  SCREEN_SELECTION,
  sectionBox,
  themeKey,
} from './editState.js';
import { setGameFonts } from './fontRegistry.js';
import { snapDrag } from './grid.js';
import { initI18n, onLanguageChange, t } from './i18n.js';
import { createIconPanel } from './iconPanel.js';
import { describeUses } from './imageCheckText.js';
import { createImagePicker } from './imagePicker.js';
import { clearImageCache, drawPreview, USDX_HEIGHT, USDX_WIDTH } from './previewCanvas.js';
import { renderPalette, renderWarningCount, renderWarnings } from './previewInfo.js';
import { initScreenTabs } from './screenTabs.js';
import {
  browserStorage,
  normalizeGridSettings,
  readGridSettings,
  readTextSize,
  TEXT_SIZES,
  writeGridSettings,
  writeTextSize,
} from './settings.js';
import { createThemePanel } from './themePanel.js';
import { createThemeSelectors } from './themeSelectors.js';
import { renderTypography } from './typographyInfo.js';
import { createViewport } from './viewport.js';
import { isClickMove, usdxFromClient } from './zoom.js';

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
  save: buttonById('edit-save'),
  saveAs: buttonById('edit-save-as'),
  status: byId('edit-status'),
};
/** Fenêtres Bootstrap (bootstrap.bundle.min.js, chargé avant ce module). */
const { Modal } = /** @type {any} */ (window).bootstrap;
const saveAsDialog = Modal.getOrCreateInstance(byId('save-as-dialog'));
const unsavedDialog = Modal.getOrCreateInstance(byId('unsaved-dialog'));
const gameCopyDialog = Modal.getOrCreateInstance(byId('game-copy-dialog'));
const saveAsName = /** @type {HTMLInputElement} */ (byId('save-as-name'));

/** @type {import('./api.js').ThemePreview | null} */
let preview = null;
/** Numéro de la dernière demande d'aperçu : une réponse plus ancienne est ignorée. */
let requestId = 0;
/** Zones des textes modifiables de l'écran affiché (coordonnées USDX). */
/** @type {import('./sceneRenderer.js').HitBox[]} */
let hits = [];
let isSaving = false;
/** @type {ReturnType<typeof setTimeout> | undefined} */
let previewTimer;
/** @type {ReturnType<typeof setTimeout> | undefined} */
let statusTimer;
const session = createEditSession();
// Panneau Thème → Couleurs : partir d'un jeu de couleurs, brouillon Appliquer / Annuler.
const colorPanel = createColorPanel({
  session,
  preview: () => preview,
  themes: () => selectors.usableThemes().map((entry) => entry.name),
  onColorsChange() {
    updateEditButtons();
    schedulePreview();
  },
  onError: (error) => showError(error),
  onNameError: (input, errorBox, error) => showNameError(input, errorBox, error),
  onMessage: (text) => flashStatus(text),
});
// Panneau Thème → Icônes : icônes partagées du skin (une ligne du skin pour tous les écrans).
const iconPanel = createIconPanel(byId('icon-panel'), {
  context: () =>
    preview
      ? {
          theme: preview.theme,
          skin: preview.skin,
          edits: session.edits(),
          skinEdits: session.skinEdits(),
          isWritable: preview.isWritable ?? false,
        }
      : null,
  pick(texture, file) {
    if (!preview) return;
    imagePicker.open({
      texture,
      current: file,
      choices: backgrounds.icon,
      prefix: '',
      themeName: preview.theme,
      canImport: false,
      imageUrl: (value) => imageUrl(texture, value),
      loadReport: loadImageReport,
      onChoose(chosen) {
        session.setBackground(texture, chosen);
        updateEditButtons();
        schedulePreview();
        iconPanel.refresh();
      },
      // Import d'une icône : bouton « Importer une image… » du panneau (nom imposé).
      onImport: null,
    });
  },
  revert(sections, texture) {
    // `Tex = <icône>` dans la section : même image que par héritage, et elle suit de
    // nouveau les changements de l'icône.
    for (const section of sections) session.set(section, 'Tex', texture);
    updateEditButtons();
    schedulePreview();
    iconPanel.refresh();
  },
  importFile: (texture, file) => importIconFile(texture, file),
  showError: (error) => showError(error),
});
/** Réglages de la grille (Paramètres → Grille), mémorisés dans le navigateur. */
const storage = browserStorage();
let gridSettings = readGridSettings(storage);
/** Fonds proposés pour le skin affiché, et la clé « thème|skin » correspondante. */
/** @type {{ screen: import('./api.js').BackgroundChoice[], popup: import('./api.js').BackgroundChoice[], button: import('./api.js').BackgroundChoice[], icon: import('./api.js').BackgroundChoice[] }} */
let backgrounds = { screen: [], popup: [], button: [], icon: [] };
/** Écran « Quitter » : menu principal visible sous la fenêtre (sinon la fenêtre seule). */
let showUnder = false;
/**
 * Écran « Score » : note montrée (0 à 7). Gardée d'un thème à l'autre, jamais écrite dans le
 * thème. 5 = DEFAULT_RATING de src/parsers/screens/scoreScreen.js (« Chanteur vedette »).
 */
let scoreRating = 5;
/** Écran « Score » : nombre de joueurs montré (1, 2, 3, 4 ou 6), choix d'aperçu comme la note. */
let scorePlayers = 1;
/**
 * Menu principal : bouton montré sélectionné (rang dans l'écran, 0 : Chanter, comme à
 * l'ouverture) ; un bouton d'un groupe ouvre ce groupe. Choix d'aperçu, jamais écrit.
 */
let mainButton = 0;
/** Statistiques : Détail : type de liste montré (0 : meilleurs scores). Choix d'aperçu. */
let statDetailType = 0;
/** Éléments masqués dessinés (estompés) dans l'aperçu. */
let showHidden = false;
let backgroundsKey = '';

// ---------- Aperçu ----------

/** Redessine l'écran actif avec l'aperçu courant, et décrit l'image pour les lecteurs d'écran. */
/**
 * Écran à dessiner. « Quitter » sans le menu dessous : la fenêtre seule, sur fond noir.
 * Éléments masqués seulement avec « Montrer les éléments masqués » (ou `keepHidden`).
 * @param {import('./api.js').ScreenPreview | null} screen
 * @param {boolean} [keepHidden]  Garder les éléments masqués (liste Élément du panneau).
 * @returns {import('./api.js').ScreenPreview | null}
 */
function visiblePart(screen, keepHidden = showHidden) {
  if (!screen?.elements) return screen;
  const hideUnder = !showUnder && screen.elements.some((element) => element.under);
  const hideHidden = !keepHidden && screen.elements.some((element) => element.hidden);
  if (!hideUnder && !hideHidden) return screen;
  return {
    ...screen,
    url: hideUnder ? null : screen.url,
    elements: screen.elements.filter(
      (element) => !(hideUnder && element.under) && !(hideHidden && element.hidden),
    ),
  };
}

/**
 * Montrer les éléments masqués (Enabled = 0, Visible = 0) : dessinés estompés, en pointillés,
 * et cliquables. Choix d'affichage, jamais écrit.
 * @param {boolean} value
 */
function setShowHidden(value) {
  showHidden = value;
  /** @type {HTMLInputElement} */ (byId('show-hidden')).checked = value;
}

/** Écrans qui montrent la liste « Joueurs » (choix d'aperçu). */
const PLAYER_COUNT_SCREENS = new Set(['score', 'name']);

/**
 * Listes « Note » (écran Score, masquée ailleurs : les 8 notes dans la langue du jeu) et
 * « Joueurs » (écrans Score et Noms des joueurs).
 * @param {string[]} labels  Vide : liste « Note » masquée.
 * @param {boolean} showPlayers  Liste « Joueurs » affichée.
 */
function fillScoreRatings(labels, showPlayers) {
  const select = selectById('score-rating');
  byId('score-rating-field').hidden = labels.length === 0 && !showPlayers;
  byId('score-rating-part').hidden = labels.length === 0;
  const signature = labels.join('\n');
  if (select.dataset.signature !== signature) {
    select.dataset.signature = signature;
    select.replaceChildren(
      ...labels.map((label, index) => new Option(`${index} · ${label}`, String(index))),
    );
  }
  select.value = String(scoreRating);
  selectById('score-players').value = String(scorePlayers);
}

/**
 * Liste « Bouton sélectionné » du menu principal (masquée ailleurs). Les boutons d'un groupe
 * sont réunis sous son nom ; un bouton que le jeu ne peut pas sélectionner (caché) est grisé,
 * et le choix revient à Chanter s'il l'était.
 * @param {import('./api.js').ScreenPreview | null | undefined} screen  Menu principal, sinon
 *   undefined.
 */
function fillMainButtons(screen) {
  const buttons = screen?.buttons ?? [];
  byId('main-button-field').hidden = buttons.length === 0;
  if (!buttons.some((button) => button.index === mainButton && button.selectable)) mainButton = 0;
  /** @param {import('./api.js').MainButtonChoice} button */
  const option = (button) => {
    const label = button.selectable
      ? button.label
      : t('screens.mainButtonHidden', { label: button.label });
    const item = new Option(button.index === 0 ? t('screens.mainButtonFirst', { label }) : label);
    item.value = String(button.index);
    item.disabled = !button.selectable;
    return item;
  };
  const select = selectById('main-button');
  select.replaceChildren(
    ...mainButtonEntries(buttons, screen?.groups ?? []).map((entry) => {
      if (entry.kind === 'button') return option(entry.button);
      const group = document.createElement('optgroup');
      group.label = entry.group.label;
      group.append(...entry.buttons.map(option));
      return group;
    }),
  );
  select.value = String(mainButton);
}

function renderScreen() {
  const screenId = activeScreen();

  const fullScreen = preview?.screens[screenId] ?? null;
  const screen = visiblePart(fullScreen);
  // Fenêtre par-dessus un écran (« Quitter », « Recherche ») : case « écran dessous ».
  byId('show-under-field').hidden = !fullScreen?.elements?.some((element) => element.under);
  // Écran sans élément masqué : case inutile, cachée (mais l'état est gardé).
  byId('show-hidden-field').hidden = !fullScreen?.elements?.some((element) => element.hidden);
  fillScoreRatings(
    screenId === 'score' ? (preview?.scoreRatings ?? []) : [],
    PLAYER_COUNT_SCREENS.has(screenId),
  );
  fillMainButtons(screenId === 'main' ? fullScreen : undefined);
  byId('stat-type-field').hidden = screenId !== 'statDetail';
  selectById('stat-type').value = String(statDetailType);
  byId('status-screen').textContent = screenTitle(screenId);
  const message = preview ? t('preview.noBackground') : t('preview.noTheme');
  canvas.setAttribute(
    'aria-label',
    preview
      ? t('preview.canvasDescription', {
          screen: screenTitle(screenId),
          theme: preview.theme,
          skin: preview.skin,
          color: t(`colors.${preview.color}`),
        })
      : t('preview.canvasLabel'),
  );
  // Polices de cet écran : celles des textes affichés dans le jeu (pas des masqués).
  renderTypography(
    byId('edit-typography'),
    screen?.elements?.filter((element) => !element.hidden) ?? null,
    preview?.fontNames ?? [],
  );
  // Le panneau connaît aussi les éléments masqués : liste Élément, case « Visible ».
  if (preview) {
    panel.update(preview, visiblePart(fullScreen, true)?.elements ?? [], screen);
  }
  updateBackgroundImport(fullScreen);
  updateButtonImageImport();
  shown = { screen, message };
  drawCurrent();
}

/** Écran affiché et message s'il est vide (redessinés tels quels après un zoom). */
/** @type {{ screen: import('./api.js').ScreenPreview | null, message: string } | null} */
let shown = null;

/** Dessine l'écran affiché à la taille actuelle du canvas (zoom). */
function drawCurrent() {
  if (!shown) return;
  drawPreview(canvas, shown.screen, shown.message)
    .then((boxes) => {
      if (!boxes) return;
      // Image de la note : cliquable même sous le cadre dessiné par-dessus.
      const ratings = new Set(
        (shown?.screen?.elements ?? []).flatMap((element) =>
          element.kind === 'image' && element.editable?.kind === 'rating'
            ? [element.editable.section]
            : [],
        ),
      );
      hits = raiseHits(boxes, ratings);
      showSelection();
      // Déplacement au clavier : écrit et redessiné, la prochaine flèche repart de la nouvelle
      // position ; encore en attente, son cadre reste à la position visée.
      if (nudge?.timer) placeNudgeBox(nudge);
      else nudge = null;
    })
    .catch(console.error);
}

/**
 * Textes ajoutés par le jeu (pas encore dans le thème), de tous les écrans de l'aperçu :
 * section → modifications qui l'écrivent.
 * @param {import('./api.js').ThemePreview} data
 * @returns {Record<string, import('./api.js').ThemeEdits>}
 */
function creationsOf(data) {
  /** @type {Record<string, import('./api.js').ThemeEdits>} */
  const creations = {};
  for (const screen of Object.values(data.screens)) {
    for (const element of screen?.elements ?? []) {
      if (element.kind === 'text' && element.section && element.create) {
        creations[element.section] = element.create;
      }
    }
  }
  return creations;
}

/** @param {import('./themeSelectors.js').Selection} selection */
async function loadPreview({ theme, skin, color, lang }) {
  const id = ++requestId;
  try {
    const { data } = session.isDirty()
      ? await getEditedPreview(
          theme,
          skin,
          color,
          lang,
          session.edits(),
          session.skinEdits(),
          scoreRating,
          scorePlayers,
          mainButton,
          statDetailType,
        )
      : await getPreview(
          theme,
          skin,
          color,
          lang,
          scoreRating,
          scorePlayers,
          mainButton,
          statDetailType,
        );
    if (id !== requestId) return;
    preview = data;
    session.setCreations(creationsOf(data));
    await loadBackgrounds();
    if (id !== requestId) return;
    // Palette de la teinte (ColorDark…) seulement si le thème l'utilise ; les couleurs du
    // thème ne sont montrées qu'une fois, dans l'éditeur du panneau Couleurs.
    byId('tint-section').hidden = !data.usesSkinColor;
    renderPalette(byId('palette'), data.usesSkinColor ? data.palette : {});
    colorPanel.refresh();
    selectors.setColorUseful(data.usesSkinColor);
    showWarnings(data.warnings);
    // Thème, skin, modifications enregistrées ou abandonnées : les icônes suivent.
    if (iconPanel.isShown()) iconPanel.refresh();
  } catch (error) {
    if (id !== requestId) return;
    preview = null;
    showError(error);
  }
  byId('current-theme').textContent = preview ? `${preview.theme} · ${preview.skin}` : '';
  renderScreen();
  updateEditButtons();
}

// ---------- Fenêtre « Images du thème » (mode choix) ----------

const imagePicker = createImagePicker();
/** Change quand l'aperçu oublie ses images (image remplacée) : les vignettes suivent. */
let imageStamp = 0;

/** Images oubliées par l'aperçu et par les vignettes (fichier remplacé sous le même nom). */
function forgetImages() {
  clearImageCache();
  imageStamp += 1;
}

/**
 * Vignette d'une image du skin affiché, pas forcément enregistrée.
 * @param {string} texture
 * @param {string} file
 */
function imageUrl(texture, file) {
  return preview ? textureImageUrl(preview.theme, preview.skin, texture, file, imageStamp) : '';
}

/**
 * Images du thème affiché avec leur usage, leurs doublons et les images manquantes,
 * modifications en attente comprises (badges et mode gestion de la fenêtre).
 * @returns {Promise<import('./api.js').ImageReport>}
 */
async function loadImageReport() {
  if (!preview) throw new ApiError('THEME_NOT_FOUND', 'No theme shown', 404);
  const { data } = await getThemeImages(
    preview.theme,
    preview.skin,
    session.edits(),
    session.skinEdits(),
  );
  return data;
}

/**
 * « Choisir… » d'un champ image du panneau : liste, filtre de l'écran, import et affectation
 * selon le champ.
 * @param {import('./editPanel.js').ImageFieldRequest} field
 */
function pickImage(field) {
  if (!preview) return;
  const { target, texture, file, section } = field;
  const screen = activeScreen();
  /** @type {Record<typeof target, { choices: import('./api.js').BackgroundChoice[],
   *   prefix: string, onImport: (() => void) | null }>} */
  const settings = {
    background: {
      choices: backgrounds.screen,
      prefix: backgroundPrefix(screen),
      onImport: () => openImageImport(''),
    },
    dialog: { choices: backgrounds.popup, prefix: '', onImport: null },
    button: {
      choices: backgrounds.button,
      prefix: buttonImagePrefix(screen),
      onImport: () => openImageImport(section),
    },
    rating: {
      choices: backgrounds.button,
      prefix: 'score',
      onImport: () => openImageImport(section),
    },
  };
  const { choices, prefix, onImport } = settings[target];
  imagePicker.open({
    texture,
    current: file,
    choices,
    prefix,
    themeName: preview.theme,
    canImport: preview.isWritable ?? false,
    loadReport: loadImageReport,
    imageUrl: (value) => imageUrl(texture, value),
    onChoose(chosen) {
      if (target === 'button') {
        setButtonImage(section, panel.imageKind(section) ?? 'button', chosen);
        return;
      }
      // Fond, fond de la fenêtre, image de la note : texture du skin, changée comme un fond.
      session.setBackground(texture, chosen);
      updateEditButtons();
      schedulePreview();
    },
    onImport,
  });
}

/** Liste des fonds du skin affiché (relue quand le thème ou le skin change). */
async function loadBackgrounds() {
  if (!preview) return;
  const key = `${preview.theme}|${preview.skin}`;
  if (key === backgroundsKey) return;
  try {
    const [screen, popup, button, icon] = await Promise.all([
      getBackgrounds(preview.theme, preview.skin, 'screen'),
      getBackgrounds(preview.theme, preview.skin, 'popup'),
      getBackgrounds(preview.theme, preview.skin, 'button'),
      getBackgrounds(preview.theme, preview.skin, 'icon'),
    ]);
    backgrounds = { screen: screen.data, popup: popup.data, button: button.data, icon: icon.data };
    backgroundsKey = key;
  } catch (error) {
    backgrounds = { screen: [], popup: [], button: [], icon: [] };
    showError(error);
  }
}

/** Aperçu redemandé peu après la dernière modification (pas à chaque mouvement de souris). */
function schedulePreview() {
  clearTimeout(previewTimer);
  previewTimer = setTimeout(() => loadPreview(selectors.current()), EDIT_PREVIEW_DELAY_MS);
}

/**
 * Avertissements : liste (fenêtre) et compteur de la barre d'état.
 * @param {import('./api.js').ThemeWarning[]} warnings
 */
function showWarnings(warnings) {
  renderWarnings(byId('warnings'), warnings);
  renderWarningCount(buttonById('status-warnings'), warnings.length);
}

/** @param {unknown} error */
function showError(error) {
  const code = error instanceof ApiError ? error.code : 'INTERNAL_ERROR';
  showWarnings([{ code, message: t(`errors.${code}`), params: {} }]);
}

/** Intertitre d'un groupe d'onglets → clé du titre composé de ses écrans. */
const GROUP_TITLE_KEYS = Object.freeze({
  'screens.songMenuGroup': 'screens.songMenuMode',
  'screens.tournamentGroup': 'screens.tournamentMode',
  'screens.statGroup': 'screens.statMode',
});

/**
 * Nom d'un écran pour la barre d'état et l'aperçu : un onglet d'un groupe (mode du menu de
 * la chanson, écran du Tournoi) porte aussi le nom du groupe, lu sur l'intertitre qui le
 * précède.
 * @param {string} screenId
 * @returns {string}
 */
function screenTitle(screenId) {
  const name = t(`screens.${screenId}`);
  const tab = document.getElementById(`tab-${screenId}`);
  // Groupe d'onglets qui donne son nom à tous ses écrans (Jukebox).
  const groupTitle = tab?.closest('[data-group-title]');
  if (groupTitle instanceof HTMLElement && groupTitle.dataset.groupTitle) {
    return t(groupTitle.dataset.groupTitle, { mode: name });
  }
  if (!tab?.classList.contains('screen-tab-sub')) return name;
  let heading = tab.previousElementSibling;
  while (heading && !heading.classList.contains('screen-list-heading')) {
    heading = heading.previousElementSibling;
  }
  const key =
    GROUP_TITLE_KEYS[
      /** @type {keyof typeof GROUP_TITLE_KEYS} */ (
        heading instanceof HTMLElement ? (heading.dataset.i18n ?? '') : ''
      )
    ];
  return key ? t(key, { mode: name }) : name;
}

/** Polices du jeu (fonts.ini) : vraies polices dans l'aperçu, bouton d'import. */
async function loadGameFonts() {
  try {
    const { data } = await getFonts();
    setGameFonts(data.fonts);
    byId('font-import-open').hidden = !data.canImport;
    buttonById('menu-font-import').disabled = !data.canImport;
  } catch {
    setGameFonts([]);
    buttonById('menu-font-import').disabled = true;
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

// ---------- Import d'une image (fond de l'écran, ou image d'un bouton / d'une image fixe) ----------

const backgroundImportDialog = Modal.getOrCreateInstance(byId('background-import-dialog'));
const backgroundImportFile = /** @type {HTMLInputElement} */ (byId('background-import-file'));
const backgroundImportName = /** @type {HTMLInputElement} */ (byId('background-import-name'));

/** Écran (thème|skin|écran) auquel se rapporte la note affichée sous le bouton. */
let importNoteKey = '';
/** Élément (thème|skin|section) auquel se rapporte la note sous l'image du bouton. */
let buttonImportNoteKey = '';
/** Section du bouton ou de l'image fixe visé par la fenêtre ; vide : fond de l'écran. */
let importSection = '';

/**
 * Bouton « Importer une image » : caché si l'écran n'a pas de fond, grisé pour un thème du jeu.
 * @param {import('./api.js').ScreenPreview | null} screen
 */
function updateBackgroundImport(screen) {
  const button = buttonById('edit-background-import');
  const canWrite = preview?.isWritable ?? false;
  button.hidden = !screen?.texture;
  // Note du dernier import : gardée tant que l'écran, le thème et le skin ne changent pas.
  const key = `${preview?.theme}|${preview?.skin}|${activeScreen()}`;
  if (button.hidden || key !== importNoteKey) {
    byId('edit-background-import-note').textContent = '';
    importNoteKey = '';
  }
  button.disabled = !canWrite;
  button.title = preview && !canWrite ? t('backgroundImport.readOnly') : '';
}

/**
 * Note de l'import d'une image d'élément : bloc « Image de la note » ou bloc « Image ».
 * @param {string} section
 */
function buttonImportNoteId(section) {
  return panel.imageKind(section) === 'rating'
    ? 'edit-rating-import-note'
    : 'edit-button-image-import-note';
}

/**
 * Boutons « Importer une image » des blocs Image et Image de la note (élément sélectionné).
 */
function updateButtonImageImport() {
  const canWrite = preview?.isWritable ?? false;
  // Note du dernier import : gardée tant que le même élément reste sélectionné.
  if (`${preview?.theme}|${preview?.skin}|${panel.selected()}` !== buttonImportNoteKey) {
    byId('edit-button-image-import-note').textContent = '';
    byId('edit-rating-import-note').textContent = '';
    buttonImportNoteKey = '';
  }
  for (const id of ['edit-button-image-import', 'edit-rating-import']) {
    const button = buttonById(id);
    button.disabled = !canWrite;
    button.title = preview && !canWrite ? t('backgroundImport.readOnly') : '';
  }
}

/**
 * Ouvre la fenêtre d'import, pour le fond de l'écran (section vide) ou pour l'image d'un
 * bouton / d'une image fixe (PNG seulement).
 * @param {string} section
 */
function openImageImport(section) {
  importSection = section;
  const isButton = section !== '';
  /** @type {[string, string][]} */
  const texts = [
    ['background-import-title', isButton ? 'buttonImageImport.title' : 'backgroundImport.title'],
    ['background-import-file-label', isButton ? 'buttonImageImport.file' : 'backgroundImport.file'],
    ['background-import-help', isButton ? 'buttonImageImport.help' : 'backgroundImport.help'],
  ];
  // data-i18n changé aussi : textes justes après un changement de langue.
  for (const [id, key] of texts) {
    byId(id).dataset.i18n = key;
    byId(id).textContent = t(key);
  }
  backgroundImportFile.accept = isButton ? '.png' : '.png,.jpg,.jpeg';
  /** @type {HTMLFormElement} */ (byId('background-import-form')).reset();
  // Image d'élément : nom tiré de l'élément (« [options]ButtonGameImg.png »), modifiable.
  if (isButton) backgroundImportName.value = elementImageName(section);
  byId('background-import-error').textContent = '';
  const note = isButton ? buttonImportNoteId(section) : 'edit-background-import-note';
  byId(note).textContent = '';
  if (isButton) buttonImportNoteKey = '';
  else importNoteKey = '';
  showBackgroundFinalName();
  backgroundImportDialog.show();
}

/**
 * Nom proposé pour l'image d'un élément : sa texture (celle de la note, ou la texture propre
 * créée pour lui) sans le préfixe de l'écran, suivie du skin si le thème en a plusieurs.
 * @param {string} section
 */
function elementImageName(section) {
  const kind = panel.imageKind(section) ?? 'button';
  const texture =
    kind === 'rating' ? (panel.editable(section)?.texture ?? '') : ownTexture(kind, section);
  // Plusieurs skins dans le dossier du thème : nom du skin ajouté (pas de remplacement croisé).
  const skin = preview && selectors.skinCount(preview.theme) > 1 ? preview.skin : '';
  return suggestElementImageName(activeScreen(), texture, skin);
}

/** Nom final affiché : `[préfixe]nom.ext`, l'extension suivant le type du fichier choisi. */
function showBackgroundFinalName() {
  const file = backgroundImportFile.files?.[0];
  const extension = file?.type === 'image/png' ? 'png' : 'jpg';
  const name = backgroundImportName.value.trim();
  const finalName = importSection
    ? `[${buttonImagePrefix(activeScreen())}]${name}.png`
    : `[${backgroundPrefix(activeScreen())}]${name}.${extension}`;
  byId('background-import-final').textContent = name ? finalName : '';
}

/** @param {SubmitEvent} event */
async function submitBackgroundImport(event) {
  event.preventDefault();
  const file = backgroundImportFile.files?.[0];
  const name = backgroundImportName.value.trim();
  const errorBox = byId('background-import-error');
  errorBox.textContent = '';
  const texture = preview?.screens[activeScreen()]?.texture;
  if (!preview || (!importSection && !texture)) return;
  if (!file || !name) {
    errorBox.textContent = t('backgroundImport.missing');
    return;
  }
  if (file.size > MAX_BACKGROUND_BYTES) {
    errorBox.textContent = t('errors.IMAGE_TOO_LARGE');
    return;
  }
  // Contrôlé aussi par le serveur (contenu du fichier) : ici, pour éviter un envoi inutile.
  if (importSection && file.type !== 'image/png') {
    errorBox.textContent = t('errors.PNG_REQUIRED');
    return;
  }
  const submit = buttonById('background-import-submit');
  submit.disabled = true;
  try {
    if (importSection) {
      await submitButtonImage(importSection, name, await readBase64(file));
    } else if (texture) {
      await submitScreenBackground(texture, name, await readBase64(file));
    }
  } catch (error) {
    const code = error instanceof ApiError ? error.code : 'INTERNAL_ERROR';
    errorBox.textContent = t(`errors.${code}`);
  } finally {
    submit.disabled = false;
  }
}

/**
 * Fond de l'écran affiché : image copiée dans le skin, puis choisie comme fond.
 * @param {string} texture  Texture du skin (ex. « MainBG »).
 * @param {string} name
 * @param {string} data  Fichier en base64.
 */
async function submitScreenBackground(texture, name, data) {
  if (!preview) return;
  const { data: result } = await importBackground(
    preview.theme,
    preview.skin,
    activeScreen(),
    name,
    data,
  );
  backgroundImportDialog.hide();
  backgroundsKey = '';
  await loadBackgrounds();
  session.setBackground(texture, result.value);
  updateEditButtons();
  schedulePreview();
  const warnings = result.warnings.map((code) =>
    t(`backgroundImport.warnings.${code}`, { width: result.width, height: result.height }),
  );
  importNoteKey = `${preview.theme}|${preview.skin}|${activeScreen()}`;
  // Image déjà dans le thème sous un autre nom : réutilisée, pas de doublon.
  const message = result.duplicateOf
    ? 'backgroundImport.duplicate'
    : result.reused
      ? 'backgroundImport.reused'
      : 'backgroundImport.done';
  byId('edit-background-import-note').textContent = [
    t(message, { file: result.value }),
    ...warnings,
  ].join(' ');
}

/**
 * Image d'un bouton ou d'une image fixe : PNG copié dans le skin, puis choisi pour cet
 * élément seulement (comme un choix dans la liste).
 * @param {string} section
 * @param {string} name
 * @param {string} data  Fichier PNG en base64.
 */
async function submitButtonImage(section, name, data) {
  if (!preview) return;
  const { data: result } = await importButtonImage(
    preview.theme,
    preview.skin,
    activeScreen(),
    name,
    data,
  );
  backgroundImportDialog.hide();
  backgroundsKey = '';
  await loadBackgrounds();
  // Fichier remplacé : même nom, nouveau contenu ; l'aperçu ne doit pas garder l'ancienne image.
  if (result.replaced) forgetImages();
  await setButtonImage(section, panel.imageKind(section) ?? 'button', result.value);
  buttonImportNoteKey = `${preview.theme}|${preview.skin}|${section}`;
  const message = result.replaced
    ? 'buttonImageImport.replaced'
    : result.reused
      ? 'buttonImageImport.reused'
      : 'buttonImageImport.done';
  byId(buttonImportNoteId(section)).textContent = [
    t(message, { file: result.value, section }),
    ...identicalNote(result.duplicateOf),
  ].join(' ');
}

/**
 * Icône partagée : PNG copié dans le skin sous `[icon]<texture>.png` (nom du skin ajouté si
 * le thème en a plusieurs), puis choisi pour cette icône.
 * @param {string} texture
 * @param {File} file
 * @returns {Promise<string>}  Message affiché sous l'icône.
 */
async function importIconFile(texture, file) {
  if (!preview) return '';
  // Contrôlés aussi par le serveur : ici, pour éviter un envoi inutile.
  if (file.size > MAX_BACKGROUND_BYTES) {
    throw new ApiError('IMAGE_TOO_LARGE', 'Image is too large', 413);
  }
  if (file.type !== 'image/png') throw new ApiError('PNG_REQUIRED', 'Not a PNG image', 400);
  const skin = selectors.skinCount(preview.theme) > 1 ? preview.skin : '';
  const name = suggestElementImageName('', texture, skin);
  const { data: result } = await importIcon(
    preview.theme,
    preview.skin,
    name,
    await readBase64(file),
  );
  backgroundsKey = '';
  await loadBackgrounds();
  // Fichier remplacé : même nom, nouveau contenu ; l'aperçu ne doit pas garder l'ancienne image.
  if (result.replaced) forgetImages();
  session.setBackground(texture, result.value);
  updateEditButtons();
  schedulePreview();
  const message = result.replaced
    ? 'icons.replaced'
    : result.reused
      ? 'icons.reused'
      : 'icons.imported';
  return [t(message, { file: result.value }), ...identicalNote(result.duplicateOf)].join(' ');
}

/**
 * Image d'élément ou icône identique à une autre image du thème : gardée en copie propre
 * (remplaçable seule), mais signalée.
 * @param {string | null} duplicateOf
 * @returns {string[]}
 */
function identicalNote(duplicateOf) {
  return duplicateOf ? [t('buttonImageImport.identical', { file: duplicateOf })] : [];
}

/** (Re)lit la liste des thèmes sur le serveur. */
async function loadThemes() {
  await loadGameFonts();
  try {
    const [{ data }, { data: gameLanguages }] = await Promise.all([
      getThemes(),
      getGameLanguages(),
    ]);
    forgetImages();
    selectors.setThemes(data, gameLanguages);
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
  const section = panel.selected();
  // « Écran » : cadre autour de tout l'aperçu.
  const box =
    section === SCREEN_SELECTION
      ? { x: 0, y: 0, w: USDX_WIDTH, h: USDX_HEIGHT }
      : section
        ? sectionBox(hits, section)
        : null;
  placeBox(selectionBox, box);
}

/**
 * Point du canvas sous la souris, en coordonnées USDX.
 * @param {MouseEvent} event
 */
function usdxPoint(event) {
  return usdxFromClient(event.clientX, event.clientY, canvas.getBoundingClientRect());
}

/** @param {string | null} section */
function selectText(section) {
  flushNudge();
  panel.select(section);
  // Élément masqué choisi dans la liste : on le montre (estompé) pour le voir et le cliquer.
  if (section && panel.isHidden(section)) setShowHidden(true);
  renderScreen();
}

/**
 * Déplacement à la souris du bouton, de l'image fixe ou du texte sélectionné (cadre déplacé
 * pendant le geste ; X et Y écrits au relâchement).
 * Avec le magnétisme, `dx` / `dy` sont ceux qui posent l'élément sur la grille ; `isClick` :
 * la souris a très peu bougé (en pixels écran, quel que soit le zoom) : simple clic.
 * @type {{ section: string, start: { x: number, y: number },
 *   origin: { kind: 'image' | 'text', x: number, y: number, baseX: number, baseY: number },
 *   box: { x: number, y: number, w: number, h: number }, dx: number, dy: number,
 *   client: { x: number, y: number }, isClick: boolean } | null}
 */
let drag = null;
/** Le clic qui termine un déplacement ne doit pas changer la sélection. */
let skipClick = false;

/**
 * Élément sélectionné déplaçable sous ce point de l'aperçu, ou null.
 * @param {{ x: number, y: number }} point
 */
function draggableAt(point) {
  const hit = hitAt(hits, point.x, point.y);
  if (!hit || hit.section !== panel.selected()) return null;
  const position = panel.position(hit.section);
  return position ? { section: hit.section, ...position } : null;
}

canvas.addEventListener('mousedown', (event) => {
  if (event.button !== 0) return;
  skipClick = false;
  const point = usdxPoint(event);
  const element = draggableAt(point);
  const box = element ? sectionBox(hits, element.section) : null;
  if (!element || !box) return;
  event.preventDefault();
  drag = {
    section: element.section,
    start: point,
    origin: element,
    box,
    dx: 0,
    dy: 0,
    client: { x: event.clientX, y: event.clientY },
    isClick: true,
  };
});
window.addEventListener('mousemove', (event) => {
  if (!drag) return;
  const point = usdxPoint(event);
  const dx = Math.round(point.x - drag.start.x);
  const dy = Math.round(point.y - drag.start.y);
  drag.isClick = isClickMove(event.clientX - drag.client.x, event.clientY - drag.client.y);
  // Grille magnétique (sauf Alt) : la position à l'écran tombe sur un multiple du pas.
  const enabled = gridSettings.snap && !event.altKey;
  const { origin } = drag;
  const step = gridSettings.step;
  drag.dx = snapDrag({ origin: origin.x, delta: dx, base: origin.baseX, step, enabled }) - origin.x;
  drag.dy = snapDrag({ origin: origin.y, delta: dy, base: origin.baseY, step, enabled }) - origin.y;
  placeBox(selectionBox, { ...drag.box, x: drag.box.x + drag.dx, y: drag.box.y + drag.dy });
  placeBox(hoverBox, null);
});
window.addEventListener('mouseup', () => {
  if (!drag) return;
  const { section, origin, dx, dy, isClick } = drag;
  drag = null;
  // Petit glissement involontaire (ou retour sur la même case) : simple clic.
  if (isClick || (dx === 0 && dy === 0)) {
    showSelection();
    return;
  }
  skipClick = true;
  commitMove(section, origin, dx, dy);
});

/**
 * Écrit la nouvelle position d'un élément déplacé (souris ou clavier).
 * @param {string} section
 * @param {{ kind: 'image' | 'text', x: number, y: number }} origin  Position avant le geste.
 * @param {number} dx
 * @param {number} dy
 * @returns {Promise<void>}
 */
async function commitMove(section, origin, dx, dy) {
  if (origin.kind === 'text') {
    // Texte : comme les champs X / Y du groupe « Position ».
    session.set(section, 'X', String(origin.x + dx));
    session.set(section, 'Y', String(origin.y + dy));
    updateEditButtons();
    schedulePreview();
  } else {
    await moveElement(section, origin.x + dx, origin.y + dy);
  }
}

/**
 * Déplacement au clavier de l'élément sélectionné. Les flèches s'additionnent ; X et Y sont
 * écrits `NUDGE_DELAY` ms après la dernière (pas une requête par touche maintenue). Le
 * déplacement reste ouvert jusqu'au redessin de l'aperçu : une flèche appuyée entre-temps
 * repart de la même origine (valeurs écrites absolues, jamais d'écart perdu).
 * @type {{ section: string, origin: { kind: 'image' | 'text', x: number, y: number },
 *   box: { x: number, y: number, w: number, h: number }, dx: number, dy: number,
 *   timer: number } | null}
 */
let nudge = null;
const NUDGE_DELAY = 400;

/** @param {NonNullable<typeof nudge>} move */
function placeNudgeBox(move) {
  placeBox(selectionBox, { ...move.box, x: move.box.x + move.dx, y: move.box.y + move.dy });
}

/**
 * @param {number} dx
 * @param {number} dy
 * @returns {boolean}  L'élément sélectionné peut se déplacer.
 */
function nudgeSelection(dx, dy) {
  const section = panel.selected();
  if (nudge && nudge.section !== section) flushNudge();
  if (!nudge) {
    const origin = section ? panel.position(section) : null;
    const box = origin && section ? sectionBox(hits, section) : null;
    if (!section || !origin || !box) return false;
    nudge = { section, origin, box, dx: 0, dy: 0, timer: 0 };
  }
  const move = nudge;
  move.dx += dx;
  move.dy += dy;
  placeNudgeBox(move);
  clearTimeout(move.timer);
  move.timer = window.setTimeout(() => {
    move.timer = 0;
    commitMove(move.section, move.origin, move.dx, move.dy);
  }, NUDGE_DELAY);
  return true;
}

/**
 * Écrit tout de suite un déplacement au clavier en attente (changement de sélection,
 * Enregistrer).
 * @returns {Promise<void>}
 */
function flushNudge() {
  const move = nudge;
  if (!move?.timer) return Promise.resolve();
  clearTimeout(move.timer);
  move.timer = 0;
  return commitMove(move.section, move.origin, move.dx, move.dy);
}

/**
 * Les flèches déplacent l'élément seulement quand le focus n'est sur aucun contrôle (champ,
 * liste, onglet, menu) : après un clic dans l'aperçu, le focus est sur la page.
 * @param {EventTarget | null} target
 */
function isFreeFocus(target) {
  return target === document.body || target === canvas;
}

canvas.addEventListener('click', (event) => {
  if (skipClick) {
    skipClick = false;
    return;
  }
  const { x, y } = usdxPoint(event);
  // Clic dans le vide de l'aperçu : l'écran (son fond).
  selectText(hitAt(hits, x, y)?.section ?? SCREEN_SELECTION);
});
// Clic dans la zone grise autour de l'aperçu : plus rien de sélectionné.
byId('stage').addEventListener('click', (event) => {
  // Fin d'un glisser relâché hors de l'aperçu : le navigateur envoie le clic à la zone.
  if (skipClick) {
    skipClick = false;
    return;
  }
  if (event.target === event.currentTarget) selectText(null);
});
canvas.addEventListener('mousemove', (event) => {
  const point = usdxPoint(event);
  // Barre d'état : position de la souris en coordonnées du thème (800×600).
  byId('status-pointer').textContent = `x ${Math.round(point.x)}  y ${Math.round(point.y)}`;
  if (drag) return;
  const hit = hitAt(hits, point.x, point.y);
  placeBox(
    hoverBox,
    hit && hit.section !== panel.selected() ? sectionBox(hits, hit.section) : null,
  );
  canvas.style.cursor = draggableAt(point) ? 'move' : hit ? 'pointer' : '';
});
canvas.addEventListener('mouseleave', () => {
  placeBox(hoverBox, null);
  byId('status-pointer').textContent = '';
});

// ---------- Mode édition : boutons ----------

/** « Enregistrer » et « Enregistrer sous » s'allument dès la première modification. */
function updateEditButtons() {
  const isDirty = session.isDirty();
  const canWrite = preview?.isWritable ?? false;
  editButtons.save.disabled = isSaving || !isDirty || !canWrite;
  editButtons.saveAs.disabled = isSaving || !isDirty;
  // Thème du jeu : « Enregistrer » reste grisé, l'infobulle dit pourquoi.
  editButtons.save.title = preview && !canWrite ? t('edit.readOnly') : '';
  // Tester dans le jeu : seulement un thème du dossier de travail (le jeu voit déjà les siens).
  const gameCopy = buttonById('menu-game-copy');
  gameCopy.disabled = isSaving || !canWrite;
  gameCopy.title = preview && !canWrite ? t('gameCopy.readOnly') : '';
  // Images du thème : tout thème affiché (modifications en attente comprises).
  buttonById('menu-theme-images').disabled = !preview;
  if (isDirty) {
    clearTimeout(statusTimer);
    setStatus(t('edit.unsaved'), true);
  }
}

/**
 * Modifications non enregistrées : demande « Enregistrer / Abandonner / Annuler ».
 * @returns {Promise<'save' | 'discard' | 'cancel'>}
 */
function askUnsaved() {
  const canWrite = preview?.isWritable ?? false;
  buttonById('unsaved-save').disabled = !canWrite;
  byId('unsaved-read-only').hidden = canWrite;
  return new Promise((resolve) => {
    /** @type {'save' | 'discard' | 'cancel'} */
    let choice = 'cancel';
    const dialog = byId('unsaved-dialog');
    /** @param {'save' | 'discard'} value */
    const choose = (value) => () => {
      choice = value;
      unsavedDialog.hide();
    };
    const onSave = choose('save');
    const onDiscard = choose('discard');
    buttonById('unsaved-save').addEventListener('click', onSave);
    buttonById('unsaved-discard').addEventListener('click', onDiscard);
    // Fermeture (Annuler, Échap, clic à côté) : le choix fait, « annuler » par défaut.
    dialog.addEventListener(
      'hidden.bs.modal',
      () => {
        buttonById('unsaved-save').removeEventListener('click', onSave);
        buttonById('unsaved-discard').removeEventListener('click', onDiscard);
        resolve(choice);
      },
      { once: true },
    );
    unsavedDialog.show();
  });
}

/**
 * Avant de changer d'écran, de thème ou de skin, ou de relire les thèmes : s'il y a des
 * modifications, on les enregistre ou on les abandonne d'abord.
 * @returns {Promise<boolean>} false : on reste où l'on est.
 */
async function confirmLeave() {
  await colorPanel.settle();
  if (!session.isDirty()) return true;
  const choice = await askUnsaved();
  if (choice === 'save') return save();
  if (choice === 'cancel') return false;
  // Abandon : l'aperçu contenait les modifications, on le redemande sans elles.
  session.reset();
  colorPanel.forget();
  byId('font-apply-result').textContent = '';
  setStatus('', false);
  updateEditButtons();
  await loadPreview(selectors.current());
  return true;
}

/**
 * Avant de changer d'écran. Des choix du skin seuls (icônes, fonds, images de note) valent
 * pour tous les écrans et l'aperçu les contient déjà : ils sont gardés sans question, pour
 * voir une icône changée sur les autres écrans. Une modification du thème pose la question.
 * @returns {Promise<boolean>}
 */
async function confirmScreenChange() {
  await colorPanel.settle();
  return session.hasThemeEdits() ? confirmLeave() : true;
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

/** Demandes « pinned-edit » l'une après l'autre (saisie rapide d'une taille). */
let pinnedQueue = Promise.resolve();

/**
 * Change une clé d'une section sans toucher à celles qui en héritent : le serveur calcule les
 * modifications, ajoutées à celles en attente.
 * @param {string} section
 * @param {string} key
 * @param {string} value
 * @returns {Promise<void>}
 */
function addPinnedEdit(section, key, value) {
  const run = async () => {
    if (!preview) return;
    const { data } = await getPinnedEdit(preview.theme, session.edits(), section, key, value);
    for (const [name, keys] of Object.entries(data)) {
      for (const [entry, entryValue] of Object.entries(keys)) session.set(name, entry, entryValue);
    }
  };
  const result = pinnedQueue.then(run);
  pinnedQueue = result.catch(() => {});
  return result;
}

/**
 * Masquer ou réafficher un élément. Bouton : `Visible` pour lui seul (ceux qui en héritent
 * restent visibles) ; image fixe ou texte : `Enabled` (non hérité). Rien n'est supprimé.
 * @param {string} section
 * @param {'Visible' | 'Enabled'} key
 * @param {boolean} visible
 */
async function setElementVisible(section, key, visible) {
  const value = visible ? '1' : '0';
  if (key === 'Visible') {
    await setButtonValue(section, key, value);
    return;
  }
  session.set(section, key, value);
  updateEditButtons();
  schedulePreview();
}

/**
 * Réglage d'un bouton (affichage, couleurs, tailles, effet) : ce bouton seulement.
 * @param {string} section
 * @param {string} key
 * @param {string} value
 */
async function setButtonValue(section, key, value) {
  try {
    await addPinnedEdit(section, key, value);
    updateEditButtons();
    schedulePreview();
  } catch (error) {
    showError(error);
  }
}

/**
 * Groupe d'un bouton du menu principal (ce bouton seulement). Rattaché à un groupe, il n'est
 * visible que groupe ouvert : l'aperçu le montre sélectionné, son groupe ouvert.
 * @param {string} section
 * @param {number} parent  0 : hors de tout groupe.
 */
function setButtonGroup(section, parent) {
  const button = preview?.screens.main?.buttons?.find(
    (entry) => entry.section.toLowerCase() === section.toLowerCase(),
  );
  if (parent !== 0 && button) mainButton = button.index;
  return setButtonValue(section, 'Parent', String(parent));
}

/**
 * Nouvelle position d'un bouton ou d'une image fixe (ce seul élément).
 * @param {string} section
 * @param {number} x
 * @param {number} y
 */
async function moveElement(section, x, y) {
  try {
    await addPinnedEdit(section, 'X', String(x));
    await addPinnedEdit(section, 'Y', String(y));
    updateEditButtons();
    schedulePreview();
  } catch (error) {
    showError(error);
  }
}

/**
 * Image d'un bouton, d'une image fixe ou d'une liste de choix : texture propre à l'élément
 * (« OptionsButtonGameImg ») dans le thème, et son fichier dans le skin. Les éléments qui
 * héritaient de son image gardent la leur.
 * @param {string} section
 * @param {import('./editState.js').ImageKind} kind
 * @param {string} file
 */
async function setButtonImage(section, kind, file) {
  // Image de la note : seule sa texture du skin (Rating_<n>) change, rien dans le thème.
  if (kind === 'rating') {
    const texture = panel.editable(section)?.texture;
    if (!texture) return;
    session.setBackground(texture, file);
    updateEditButtons();
    schedulePreview();
    return;
  }
  const texture = ownTexture(kind, section);
  try {
    await addPinnedEdit(section, themeKey(kind, 'Tex'), texture);
    session.setBackground(texture, file);
    updateEditButtons();
    schedulePreview();
  } catch (error) {
    showError(error);
  }
}

/**
 * Textes d'un bouton masqués ou réaffichés (`Text`, `Enabled` : voir buttonTextEdits).
 * @param {{ section: string, key: 'Text' | 'Enabled', value: string }[]} texts
 */
async function setButtonTexts(texts) {
  try {
    // `Text` pour ce texte seulement (ceux qui en héritent la gardent) ; `Enabled` et
    // `Inherits` ne sont pas hérités.
    for (const { section, key, value } of texts) {
      if (key === 'Text') await addPinnedEdit(section, key, value);
      else session.set(section, key, value);
    }
    updateEditButtons();
    schedulePreview();
  } catch (error) {
    showError(error);
  }
}

/**
 * « Police de tout le thème » : ajoute aux modifications en attente le changement de police
 * de tous les textes (tous les écrans). Rien n'est écrit avant « Enregistrer ».
 * @param {number} font
 * @param {number | null} from  Seulement les textes de cette police (null : tous).
 */
async function applyFontToTheme(font, from) {
  if (!preview) return;
  const result = byId('font-apply-result');
  const submit = buttonById('font-apply-submit');
  submit.disabled = true;
  result.textContent = '';
  try {
    const { data } = await getFontChange(preview.theme, session.edits(), font, from);
    const sections = Object.entries(data.edits);
    if (sections.length === 0) {
      result.textContent = t('fontApply.none');
      return;
    }
    for (const [section, keys] of sections) {
      for (const [key, value] of Object.entries(keys)) session.set(section, key, value);
    }
    const name = preview.fontNames[font] ?? String(font);
    result.textContent = [
      t('fontApply.done', { texts: data.texts, name, sections: sections.length }),
      data.copied > 0 ? t('fontApply.copied', { n: data.copied }) : '',
    ]
      .filter(Boolean)
      .join(' ');
    updateEditButtons();
    await loadPreview(selectors.current());
  } catch (error) {
    showError(error);
  } finally {
    submit.disabled = false;
  }
}

/** @returns {Promise<boolean>} true si tout est enregistré. */
async function save() {
  await colorPanel.settle();
  if (!preview || !session.isDirty()) return true;
  isSaving = true;
  updateEditButtons();
  try {
    await saveTheme(preview.theme, session.edits(), preview.version, {
      skin: preview.skin,
      edits: session.skinEdits(),
      version: preview.skinVersion,
    });
    session.reset();
    colorPanel.forget();
    byId('font-apply-result').textContent = '';
    // Les images gardées en mémoire portent les mêmes adresses qu'avant l'enregistrement :
    // on les oublie pour afficher les fonds enregistrés.
    forgetImages();
    await loadPreview(selectors.current());
    flashStatus(t('edit.saved'));
    return true;
  } catch (error) {
    showError(error);
    return false;
  } finally {
    isSaving = false;
    updateEditButtons();
  }
}

// ---------- Tester dans le jeu ----------

/**
 * Fenêtre « Tester dans le jeu » : question (remplacer ?) ou compte rendu.
 * @param {'confirm' | 'result'} mode
 */
function showGameCopyMode(mode) {
  byId('game-copy-confirm').hidden = mode !== 'confirm';
  byId('game-copy-result').hidden = mode !== 'result';
  buttonById('game-copy-cancel').hidden = mode !== 'confirm';
  buttonById('game-copy-replace').hidden = mode !== 'confirm';
  buttonById('game-copy-ok').hidden = mode !== 'result';
}

/**
 * Le thème est déjà dans le dossier du jeu : le remplacer ?
 * @param {string} theme
 * @returns {Promise<boolean>}
 */
function askReplaceInGame(theme) {
  showGameCopyMode('confirm');
  byId('game-copy-question').textContent = t('gameCopy.exists', { theme });
  return new Promise((resolve) => {
    let isConfirmed = false;
    const onReplace = () => {
      isConfirmed = true;
      gameCopyDialog.hide();
    };
    const replace = buttonById('game-copy-replace');
    replace.addEventListener('click', onReplace);
    byId('game-copy-dialog').addEventListener(
      'hidden.bs.modal',
      () => {
        replace.removeEventListener('click', onReplace);
        resolve(isConfirmed);
      },
      { once: true },
    );
    gameCopyDialog.show();
  });
}

/**
 * Liste d'images du compte rendu (vide : titre et liste cachés).
 * @param {string} titleId
 * @param {string} listId
 * @param {string} title
 * @param {string[]} images
 */
function fillImageList(titleId, listId, title, images) {
  byId(titleId).textContent = images.length ? title : '';
  byId(titleId).hidden = images.length === 0;
  byId(listId).replaceChildren(
    ...images.map((image) => {
      const item = document.createElement('li');
      item.textContent = image;
      return item;
    }),
  );
}

/**
 * Compte rendu de la copie. Chaque image introuvable dit si c'est grave : les écrans qui
 * l'utilisent, ou « sans effet ».
 * @param {{ theme: string, replaced: boolean, addedImages: string[],
 *   missingImages: import('./api.js').MissingImage[] }} result
 */
function showGameCopyResult(result) {
  showGameCopyMode('result');
  byId('game-copy-done').textContent = t(
    result.replaced ? 'gameCopy.replaced' : 'gameCopy.copied',
    { theme: result.theme },
  );
  fillImageList('game-copy-added', 'game-copy-added-list', t('gameCopy.added'), result.addedImages);
  fillImageList(
    'game-copy-missing',
    'game-copy-missing-list',
    t('gameCopy.missing'),
    result.missingImages.map(
      ({ file, verdict, uses }) =>
        `${file} — ${verdict === 'fix' ? describeUses(uses, t) : t('gameCopy.harmless')}`,
    ),
  );
  gameCopyDialog.show();
}

/**
 * Fichier → Tester dans le jeu : copie la version enregistrée du thème dans le dossier des
 * thèmes du jeu. Modifications en attente : les enregistrer ou les abandonner d'abord.
 */
async function testInGame() {
  if (!preview?.isWritable) return;
  if (!(await confirmLeave())) return;
  const theme = preview.theme;
  try {
    let result;
    try {
      ({ data: result } = await copyThemeToGame(theme, false));
    } catch (error) {
      if (!(error instanceof ApiError) || error.code !== 'GAME_THEME_EXISTS') throw error;
      if (!(await askReplaceInGame(theme))) return;
      ({ data: result } = await copyThemeToGame(theme, true));
    }
    showGameCopyResult(result);
  } catch (error) {
    showError(error);
  }
}

/**
 * Nom refusé par le serveur (Enregistrer sous, Nouveau) : message sous le champ.
 * @param {HTMLInputElement} input
 * @param {HTMLElement} errorBox
 * @param {unknown} error
 */
function showNameError(input, errorBox, error) {
  const code = error instanceof ApiError ? error.code : 'INTERNAL_ERROR';
  errorBox.textContent = t(`errors.${code}`);
  input.classList.add('is-invalid');
  input.focus();
}

async function openSaveAs() {
  // Brouillon de couleurs non appliqué : la question vient avant la fenêtre.
  await colorPanel.settle();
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
    colorPanel.forget();
    saveAsDialog.hide();
    // Le nouveau thème devient le thème affiché et édité.
    selectors.rememberTheme(name);
    await loadThemes();
    flashStatus(t('edit.created', { name }));
  } catch (error) {
    showNameError(saveAsName, byId('save-as-error'), error);
  } finally {
    isSaving = false;
    buttonById('save-as-submit').disabled = false;
    updateEditButtons();
  }
}

editButtons.save.addEventListener('click', save);
editButtons.saveAs.addEventListener('click', openSaveAs);
buttonById('menu-game-copy').addEventListener('click', testInGame);
/**
 * Action de la fenêtre Images du thème qui écrit sur le disque : ensuite, même en cas d'échec
 * en route (skins déjà réécrits), aperçu et versions relus, sinon Enregistrer serait refusé.
 * @param {() => Promise<string>} action
 * @returns {Promise<string>}  Message de l'action.
 */
async function afterDiskChange(action) {
  try {
    return await action();
  } finally {
    imageStamp = Date.now();
    await loadPreview(selectors.current());
  }
}

buttonById('menu-theme-images').addEventListener('click', () => {
  if (!preview) return;
  // Vignettes : n'importe quel nom de texture convient, seul le fichier compte (?file=).
  const theme = preview.theme;
  imagePicker.open({
    mode: 'manage',
    themeName: theme,
    imageUrl: (file) => imageUrl('image', file),
    loadReport: loadImageReport,
    // Actions sur la version enregistrée : pas de modification en attente.
    writeState: !preview.isWritable ? 'readOnly' : session.isDirty() ? 'unsaved' : 'ok',
    onDelete: (files) =>
      afterDiskChange(async () => {
        const { data } = await deleteThemeImages(theme, files);
        return t('imagePicker.deleted', { n: data.deleted.length });
      }),
    onRename: (file, name) =>
      afterDiskChange(async () => {
        const { data } = await renameThemeImage(theme, file, name);
        return t('imagePicker.renamed', { name: data.renamed, n: data.updatedTextures.length });
      }),
    onCopyIn: (values) =>
      afterDiskChange(async () => {
        const { data } = await copyImagesIntoTheme(theme, values);
        return t('imagePicker.copiedIn', {
          n: data.copied.length,
          reused: data.reused.length,
          lines: data.updatedTextures.length,
        });
      }),
    onKeep: (file, deleteCopies) =>
      afterDiskChange(async () => {
        const { data } = await keepThemeImage(theme, file, deleteCopies);
        const message = t('imagePicker.kept', {
          n: data.updatedTextures.length,
          deleted: data.deleted.length,
        });
        const spared = data.spared.map(({ file: copy, themes }) =>
          t('imagePicker.keptSpared', { name: copy, themes }),
        );
        return [message, ...spared].join(' ');
      }),
  });
});
byId('save-as-form').addEventListener('submit', (event) =>
  submitSaveAs(/** @type {SubmitEvent} */ (event)),
);
byId('save-as-dialog').addEventListener('shown.bs.modal', () => saveAsName.select());
saveAsName.addEventListener('input', () => saveAsName.classList.remove('is-invalid'));
document.addEventListener('keydown', (event) => {
  // Ctrl+S : Enregistrer (quand l'entrée du menu Fichier est active).
  if (event.ctrlKey && event.key.toLowerCase() === 's') {
    event.preventDefault();
    // Pas pendant une fenêtre (ex. Ouvrir un thème : son choix n'est pas encore appliqué).
    if (!document.querySelector('.modal.show')) {
      // Un déplacement au clavier en attente fait partie de ce qu'on enregistre.
      flushNudge().then(() => {
        if (!editButtons.save.disabled) save();
      });
    }
    return;
  }
  // Flèches : déplacer l'élément sélectionné (Maj : un pas de la grille).
  const step = arrowStep(event.key, event.shiftKey, gridSettings.step);
  if (
    step &&
    !event.ctrlKey &&
    !event.altKey &&
    !event.metaKey &&
    !drag &&
    isFreeFocus(event.target) &&
    !document.querySelector('.modal.show') &&
    nudgeSelection(step.dx, step.dy)
  ) {
    event.preventDefault();
    return;
  }
  // Suppr : masquer l'élément sélectionné (jamais supprimé : « Visible » le réaffiche).
  if (
    event.key === 'Delete' &&
    isFreeFocus(event.target) &&
    !document.querySelector('.modal.show') &&
    panel.hideSelected()
  ) {
    event.preventDefault();
    return;
  }
  // Ctrl+0 : aperçu ajusté à la zone centrale.
  if (event.ctrlKey && event.key === '0') {
    event.preventDefault();
    viewport.fit();
    return;
  }
  // Échap dans une fenêtre : il ne ferme que la fenêtre (Bootstrap l'a déjà masquée, la
  // classe `show` n'est plus là pour le savoir).
  if (event.key === 'Escape' && event.target instanceof Element && event.target.closest('.modal')) {
    return;
  }
  // Échap avec le panneau Thème ouvert le ferme (Bootstrap le fait déjà quand le focus est
  // dedans) sans désélectionner l'élément.
  if (event.key === 'Escape' && themePanel.isOpen() && !document.querySelector('.modal.show')) {
    if (!byId('theme-panel').contains(document.activeElement)) themePanel.close();
    return;
  }
  if (
    event.key === 'Escape' &&
    panel.selected() &&
    !document.querySelector('.modal.show') &&
    !themePanel.isOpen()
  ) {
    selectText(null);
  }
});
// Montrer les éléments masqués : redessine l'écran (sans nouvelle requête).
byId('show-hidden').addEventListener('change', (event) => {
  setShowHidden(/** @type {HTMLInputElement} */ (event.target).checked);
  renderScreen();
});
// Fermer l'onglet avec des modifications non enregistrées : le navigateur demande confirmation.
window.addEventListener('beforeunload', (event) => {
  if (session.isDirty()) event.preventDefault();
});

// ---------- Démarrage ----------

await initI18n();
initLanguageItems(byId('language-items'));
// Taille du texte de toute l'interface (menu Paramètres), mémorisée dans le navigateur.
/** @param {import('./settings.js').TextSize} size */
const applyTextSize = (size) =>
  document.documentElement.style.setProperty('--ui-scale', String(TEXT_SIZES[size]));
const textSize = readTextSize(storage);
applyTextSize(textSize);
initTextSizeItems(byId('text-size-items'), textSize, (size) => {
  applyTextSize(size);
  writeTextSize(storage, size);
});
initAboutDialog(byId('about-dialog'));
const panel = createEditPanel(
  {
    panel: byId('edit-panel'),
    body: byId('edit-panel-body'),
    background: buttonById('edit-background'),
    backgroundTexture: byId('edit-background-texture'),
    rating: buttonById('edit-rating'),
    ratingTexture: byId('edit-rating-texture'),
    ratingHint: byId('edit-rating-hint'),
    screenBackgroundField: byId('edit-screen-bg-field'),
    songBackgroundHint: byId('edit-song-bg-hint'),
    dialogField: byId('edit-dialog-field'),
    dialog: buttonById('edit-dialog'),
    dialogHint: byId('edit-dialog-hint'),
    dialogTexture: byId('edit-dialog-texture'),
    element: selectById('edit-element'),
    tabList: /** @type {HTMLElement} */ (document.querySelector('#edit-panel [role="tablist"]')),
    blocks: [...document.querySelectorAll('#edit-panel [data-for]')].map(
      (element) => /** @type {HTMLElement} */ (element),
    ),
    size: /** @type {HTMLInputElement} */ (byId('edit-size')),
    x: /** @type {HTMLInputElement} */ (byId('edit-x')),
    y: /** @type {HTMLInputElement} */ (byId('edit-y')),
    positionHint: byId('edit-position-hint'),
    parentButton: /** @type {HTMLButtonElement} */ (byId('edit-parent-button')),
    fonts: byId('edit-fonts'),
    fontApply: /** @type {HTMLFormElement} */ (byId('font-apply-form')),
    fontApplyFont: selectById('font-apply-font'),
    fontApplyFrom: selectById('font-apply-from'),
    color: selectById('edit-color'),
    colorSwatch: byId('edit-color-swatch'),
    align: selectById('edit-align'),
    font: selectById('edit-font'),
    style: selectById('edit-style'),
    buttonX: /** @type {HTMLInputElement} */ (byId('edit-button-x')),
    buttonY: /** @type {HTMLInputElement} */ (byId('edit-button-y')),
    buttonImage: buttonById('edit-button-image'),
    buttonType: selectById('edit-button-type'),
    buttonColor: selectById('edit-button-color'),
    buttonDColor: selectById('edit-button-dcolor'),
    slideSize: /** @type {HTMLInputElement} */ (byId('edit-slide-size')),
    slideColor: selectById('edit-slide-color'),
    buttonW: /** @type {HTMLInputElement} */ (byId('edit-button-w')),
    buttonH: /** @type {HTMLInputElement} */ (byId('edit-button-h')),
    buttonSelectW: /** @type {HTMLInputElement} */ (byId('edit-button-select-w')),
    buttonSelectH: /** @type {HTMLInputElement} */ (byId('edit-button-select-h')),
    buttonShowText: /** @type {HTMLInputElement} */ (byId('edit-button-show-text')),
    buttonFade: /** @type {HTMLInputElement} */ (byId('edit-button-fade')),
    buttonReflection: /** @type {HTMLInputElement} */ (byId('edit-button-reflection')),
    buttonDeselectReflectionSpacing: /** @type {HTMLInputElement} */ (
      byId('edit-button-deselect-reflection-spacing')
    ),
    buttonReflectionSpacing: /** @type {HTMLInputElement} */ (
      byId('edit-button-reflection-spacing')
    ),
    buttonAlpha: /** @type {HTMLInputElement} */ (byId('edit-button-alpha')),
    buttonHint: byId('edit-button-hint'),
    buttonTextHint: byId('edit-button-text-hint'),
    buttonTexts: byId('edit-button-texts'),
    keepRatio: /** @type {HTMLInputElement} */ (byId('edit-keep-ratio')),
    groupBlock: byId('edit-group-block'),
    groupField: byId('edit-group-field'),
    buttonGroup: selectById('edit-button-group'),
    visibleBlock: byId('edit-visible-block'),
    visible: /** @type {HTMLInputElement} */ (byId('edit-visible')),
    visibleHint: byId('edit-visible-hint'),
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
      colorPanel.refresh();
      updateEditButtons();
      schedulePreview();
    },
    onPickImage: pickImage,
    imageUrl,
    onFontApply: applyFontToTheme,
    onButtonChange: setButtonValue,
    onGroupChange: setButtonGroup,
    onButtonTexts: setButtonTexts,
    onVisibleChange: setElementVisible,
  },
);
// Zoom : zone centrale et boutons de la barre d'état ; grille par-dessus l'aperçu.
const viewport = createViewport({
  stage: byId('stage'),
  frame: byId('preview-frame'),
  canvas,
  gridCanvas: /** @type {HTMLCanvasElement} */ (byId('grid-canvas')),
  gridSettings: () => gridSettings,
  onRedraw: drawCurrent,
});
// Paramètres → Grille : chaque changement est appliqué et mémorisé tout de suite.
const gridFields = {
  show: /** @type {HTMLInputElement} */ (byId('grid-show')),
  snap: /** @type {HTMLInputElement} */ (byId('grid-snap')),
  step: /** @type {HTMLInputElement} */ (byId('grid-step')),
  color: /** @type {HTMLInputElement} */ (byId('grid-color')),
};
byId('grid-dialog').addEventListener('show.bs.modal', () => {
  gridFields.show.checked = gridSettings.show;
  gridFields.snap.checked = gridSettings.snap;
  gridFields.step.value = String(gridSettings.step);
  gridFields.color.value = gridSettings.color;
});
byId('grid-form').addEventListener('submit', (event) => event.preventDefault());
byId('grid-form').addEventListener('change', () => {
  gridSettings = normalizeGridSettings({
    show: gridFields.show.checked,
    snap: gridFields.snap.checked,
    step: Number(gridFields.step.value),
    color: gridFields.color.value,
  });
  gridFields.step.value = String(gridSettings.step);
  writeGridSettings(storage, gridSettings);
  viewport.redrawGrid();
});
byId('zoom-in').addEventListener('click', () => viewport.zoomIn());
byId('zoom-out').addEventListener('click', () => viewport.zoomOut());
byId('zoom-fit').addEventListener('click', () => viewport.fit());
viewport.onChange((zoom, isFit) => {
  byId('zoom-level').textContent = `${Math.round(zoom * 100)} %`;
  byId('zoom-fit').classList.toggle('active', isFit);
  byId('zoom-fit').setAttribute('aria-pressed', String(isFit));
});
// Changer de thème ou de skin, ou relire les thèmes : enregistrer ou abandonner d'abord les
// modifications en attente (confirmLeave). Changer d'écran : seulement s'il y en a dans le
// thème (confirmScreenChange).
const activeScreen = initScreenTabs(
  byId('screen-tabs'),
  byId('preview-panel'),
  () => {
    // Nouvel écran : rien de sélectionné.
    panel.select(null);
    renderScreen();
  },
  confirmScreenChange,
  byId('screen-groups'),
);
const selectors = createThemeSelectors(
  {
    theme: selectById('theme-select'),
    skin: selectById('skin-select'),
    color: selectById('color-select'),
    lang: selectById('game-language-select'),
  },
  loadPreview,
  confirmLeave,
);
byId('reload-themes').addEventListener('click', async () => {
  if (await confirmLeave()) await loadThemes();
});
/** Fenêtre « Importer une police » (menu Fichier ou panneau Polices du jeu). */
function openFontImport() {
  /** @type {HTMLFormElement} */ (byId('font-import-form')).reset();
  byId('font-import-error').textContent = '';
  fontImportDialog.show();
}
byId('font-import-open').addEventListener('click', openFontImport);
byId('menu-font-import').addEventListener('click', openFontImport);
// Menu Thème : panneau à droite.
const themePanel = createThemePanel(byId('theme-panel'), {
  onOpen(name) {
    if (name === 'colors') colorPanel.begin();
    if (name === 'icons') iconPanel.refresh();
  },
  async beforeLeave(name) {
    if (name === 'colors') await colorPanel.settle();
  },
});
byId('menu-colors').addEventListener('click', () => themePanel.open('colors'));
byId('menu-fonts').addEventListener('click', () => themePanel.open('fonts'));
byId('menu-font-apply').addEventListener('click', () => themePanel.open('fontApply'));
byId('menu-icons').addEventListener('click', () => themePanel.open('icons'));
// Fichier → Ouvrir un thème : la fenêtre se ferme d'abord, puis le choix est appliqué (la
// question « modifications non enregistrées » ne s'ouvre jamais par-dessus une autre fenêtre).
const openDialog = Modal.getOrCreateInstance(byId('open-dialog'));
let applyOnClose = false;
byId('menu-open').addEventListener('click', () => openDialog.show());
byId('open-form').addEventListener('submit', (event) => {
  event.preventDefault();
  applyOnClose = true;
  openDialog.hide();
});
byId('open-dialog').addEventListener('hidden.bs.modal', () => {
  if (applyOnClose) selectors.applyThemeChoice().catch(showError);
  else selectors.revertThemeChoice();
  applyOnClose = false;
});
// Fichier → Nouveau : copie complète d'un thème existant. Les modifications en attente sont
// réglées avant d'ouvrir la fenêtre ; une erreur de nom s'affiche dans la fenêtre.
const newDialog = Modal.getOrCreateInstance(byId('new-dialog'));
const newName = /** @type {HTMLInputElement} */ (byId('new-name'));
const newSource = selectById('new-source');
byId('menu-new').addEventListener('click', async () => {
  if (!(await confirmLeave())) return;
  const themes = selectors.usableThemes();
  newSource.replaceChildren(
    ...themes.map((entry) => {
      const option = document.createElement('option');
      option.value = entry.name;
      option.textContent = entry.name;
      return option;
    }),
  );
  if (preview && themes.some((entry) => entry.name === preview?.theme)) {
    newSource.value = preview.theme;
  }
  newName.value = newSource.value ? `${newSource.value}-copie` : '';
  newName.classList.remove('is-invalid');
  newDialog.show();
});
byId('new-dialog').addEventListener('shown.bs.modal', () => newName.select());
newName.addEventListener('input', () => newName.classList.remove('is-invalid'));
byId('new-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  const source = selectors.usableThemes().find((entry) => entry.name === newSource.value);
  if (!source || isSaving) return;
  const name = newName.value.trim();
  const submit = buttonById('new-submit');
  isSaving = true;
  submit.disabled = true;
  try {
    await saveThemeAs(source.name, name, {}, { skin: source.defaultSkin, edits: {} });
    newDialog.hide();
    // Le nouveau thème s'ouvre sur son skin par défaut.
    selectors.rememberTheme(name, '');
    await loadThemes();
    flashStatus(t('edit.created', { name }));
  } catch (error) {
    showNameError(newName, byId('new-error'), error);
  } finally {
    isSaving = false;
    submit.disabled = false;
    updateEditButtons();
  }
});
byId('edit-background-import').addEventListener('click', () => openImageImport(''));
for (const id of ['edit-button-image-import', 'edit-rating-import']) {
  byId(id).addEventListener('click', () => {
    const section = panel.selected();
    if (section && panel.editable(section)) openImageImport(section);
  });
}
// Note de l'écran Score : un choix d'aperçu, les modifications en attente sont gardées.
selectById('score-rating').addEventListener('change', (event) => {
  scoreRating = Number(/** @type {HTMLSelectElement} */ (event.target).value);
  loadPreview(selectors.current());
});
// Bouton sélectionné du menu principal : choix d'aperçu, comme la note.
selectById('main-button').addEventListener('change', (event) => {
  mainButton = Number(/** @type {HTMLSelectElement} */ (event.target).value);
  loadPreview(selectors.current());
});
// Type de liste des Statistiques (Détail) : choix d'aperçu, comme la note.
selectById('stat-type').addEventListener('change', (event) => {
  statDetailType = Number(/** @type {HTMLSelectElement} */ (event.target).value);
  loadPreview(selectors.current());
});
// Nombre de joueurs de l'écran Score : idem, la disposition du thème pour ce nombre.
selectById('score-players').addEventListener('change', (event) => {
  scorePlayers = Number(/** @type {HTMLSelectElement} */ (event.target).value);
  loadPreview(selectors.current());
});
backgroundImportFile.addEventListener('change', () => {
  const file = backgroundImportFile.files?.[0];
  // Fond seulement : le nom d'une image d'élément vient de l'élément, pas du fichier.
  if (file && !importSection) backgroundImportName.value = suggestBackgroundName(file.name);
  showBackgroundFinalName();
});
backgroundImportName.addEventListener('input', showBackgroundFinalName);
byId('background-import-form').addEventListener('submit', (event) =>
  submitBackgroundImport(/** @type {SubmitEvent} */ (event)),
);
byId('font-import-form').addEventListener('submit', (event) =>
  submitFontImport(/** @type {SubmitEvent} */ (event)),
);
byId('show-under').addEventListener('change', (event) => {
  showUnder = /** @type {HTMLInputElement} */ (event.target).checked;
  renderScreen();
});
onLanguageChange(() => {
  selectors.translate();
  themePanel.translate();
  colorPanel.translate();
  iconPanel.translate();
  panel.reset();
  if (preview) selectors.setColorUseful(preview.usesSkinColor);
  if (preview) showWarnings(preview.warnings);
  updateEditButtons();
  renderScreen();
});
renderScreen();
await loadThemes();
