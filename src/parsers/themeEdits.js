// @ts-check
/**
 * Modifications d'un thème faites dans l'éditeur, et leur application au texte du fichier.
 *
 * Format : `{ [section]: { [clé]: valeur } }`, ex. `{ MainText1: { Size: '60' } }`.
 * Application (`applyEdits`) fidèle au fichier d'origine :
 * - seules les lignes modifiées changent (commentaires, ordre, espaces conservés) ;
 * - une clé absente est ajoutée à la fin de sa section ;
 * - une section absente du thème mais présente dans son BaseTheme y est **recopiée**
 *   (avec la modification) : le thème la redéfinit, le BaseTheme n'est jamais touché ;
 * - les fins de ligne (CRLF / LF) du fichier sont conservées.
 * @module parsers/themeEdits
 */

import { pathKey } from './imageUsage.js';
import { sectionEntries } from './iniFile.js';

/** @typedef {Record<string, Record<string, string>>} ThemeEdits */

const NAME_PATTERN = /^[A-Za-z0-9_]{1,64}$/;
/** Nom de section, de clé ou de couleur accepté par l'éditeur. */
export const COLOR_NAME_PATTERN = NAME_PATTERN;
const RGB_PATTERN = /^(\d{1,3}) (\d{1,3}) (\d{1,3})$/;
/** Un changement de police sur tout le thème touche près de 200 sections (Modern). */
const MAX_SECTIONS = 1000;
const MAX_COMPONENT = 255;
const COLORS_SECTION = 'colors';

/** Clés modifiables d'un texte et leurs valeurs permises. */
const TEXT_RULES = Object.freeze({
  Size: { min: 1, max: 200 },
  Align: { min: 0, max: 2 },
  Font: { min: 0, max: 99 },
  Style: { min: 0, max: 3 },
  X: { min: -2000, max: 2000 },
  Y: { min: -2000, max: 2000 },
  // Boutons
  W: { min: 0, max: 2000 },
  H: { min: 0, max: 2000 },
  SelectW: { min: 0, max: 2000 },
  SelectH: { min: 0, max: 2000 },
  Fade: { min: 0, max: 1 },
  // Groupe de boutons du menu principal (0 = aucun ; octet dans le jeu).
  Parent: { min: 0, max: 255 },
  // Masquer : image fixe ou texte désactivé (Enabled = 0), bouton caché (Visible = 0).
  Enabled: { min: 0, max: 1 },
  Visible: { min: 0, max: 1 },
  // Image fixe ou bouton : reflet (booléen), écart du reflet (entier) ; bouton : écart quand il
  // n'est pas sélectionné ; image fixe : opacité (flottant 0 à 1).
  Reflection: { min: 0, max: 1 },
  ReflectionSpacing: { min: 0, max: 2000 },
  DeSelectReflectionSpacing: { min: 0, max: 2000 },
  Alpha: { min: 0, max: 1, float: true },
  // Liste de choix : largeur du fond de la zone des choix, taille des textes.
  SBGW: { min: 0, max: 2000 },
  TextSize: { min: 1, max: 200 },
  // Texte ajouté par le jeu à un bouton, écrit dans le thème (nombre de textes du bouton,
  // couleur en composantes 0 à 1).
  Texts: { min: 0, max: 20 },
  ColR: { min: 0, max: 1, float: true },
  ColG: { min: 0, max: 1, float: true },
  ColB: { min: 0, max: 1, float: true },
});

/**
 * Clés dont la valeur est un nom : couleur, texture du skin (liste de choix : fond de la zone
 * des choix, TexSBG / SBGColor / SBGDColor ; couleur du choix affiché, STColor).
 */
const NAME_KEYS = new Set(['Color', 'DColor', 'Tex', 'TexSBG', 'SBGColor', 'SBGDColor', 'STColor']);
/** Clés d'un type d'image (bouton ou image fixe, fond de la zone des choix d'une liste). */
const TYPE_KEYS = new Set(['Type', 'TypeSBG']);
/** Type d'image d'un bouton. */
const TEXTURE_TYPES = new Set(['Plain', 'Transparent', 'Colorized']);
/** `Text` : identifiant de traduction (SING_…), ou vide pour masquer le texte d'un bouton. */
const TEXT_ID = /^[A-Za-z0-9_]{0,64}$/;
/** Texte d'un bouton (`MainButtonSoloText1`, `StatMainButtonExitText1`). */
const BUTTON_TEXT_SECTION = /Button\w*Text\d+$/;

/**
 * @param {string} value
 * @param {{ min: number, max: number }} rule
 */
function isIntegerInRange(value, { min, max }) {
  if (!/^-?\d+$/.test(value)) return false;
  const number = Number(value);
  return number >= min && number <= max;
}

/** Opacité (`Alpha`) : flottant 0 à 1, deux décimales au plus. */
const FLOAT_PATTERN = /^-?\d+(\.\d{1,2})?$/;

/**
 * @param {string} value
 * @param {{ min: number, max: number }} rule
 */
function isFloatInRange(value, { min, max }) {
  if (!FLOAT_PATTERN.test(value)) return false;
  const number = Number(value);
  return number >= min && number <= max;
}

/**
 * Vérifie des modifications reçues du navigateur. Seules les clés prévues par l'éditeur
 * sont acceptées : couleurs de [Colors] (« R V B ») et propriétés des textes.
 * @param {unknown} edits
 * @returns {edits is ThemeEdits}
 */
export function isValidEdits(edits) {
  if (typeof edits !== 'object' || edits === null || Array.isArray(edits)) return false;
  const sections = Object.entries(edits);
  if (sections.length > MAX_SECTIONS) return false;
  return sections.every(([section, keys]) => {
    if (!NAME_PATTERN.test(section)) return false;
    if (typeof keys !== 'object' || keys === null || Array.isArray(keys)) return false;
    return Object.entries(keys).every(([key, value]) => {
      if (!NAME_PATTERN.test(key) || typeof value !== 'string') return false;
      if (section.toLowerCase() === COLORS_SECTION) {
        const match = RGB_PATTERN.exec(value);
        return Boolean(match?.slice(1).every((c) => Number(c) <= MAX_COMPONENT));
      }
      if (NAME_KEYS.has(key)) return NAME_PATTERN.test(value);
      if (TYPE_KEYS.has(key)) return TEXTURE_TYPES.has(value);
      if (key === 'Text') return TEXT_ID.test(value);
      // Inherits : seulement un texte de bouton, vide pour couper l'héritage quand on le
      // masque, ou la section remise quand on le réaffiche (buttonTextEdits, editState.js).
      if (key === 'Inherits') return BUTTON_TEXT_SECTION.test(section) && TEXT_ID.test(value);
      const rule = TEXT_RULES[/** @type {keyof typeof TEXT_RULES} */ (key)];
      if (rule === undefined) return false;
      return 'float' in rule && rule.float
        ? isFloatInRange(value, rule)
        : isIntegerInRange(value, rule);
    });
  });
}

/**
 * Textures de fond modifiables : fonds d'écran (noms finissant par « BG », ex. MainBG) et
 * fonds des fenêtres (« interface_dialog_background… »).
 */
const BACKGROUND_TEXTURE = /^(?:[A-Za-z0-9_]{1,62}BG|interface_dialog_background\d?)$/;
/** Image d'un bouton choisie dans l'éditeur : texture propre au bouton (« OptionsButtonGameImg »). */
const BUTTON_TEXTURE = /^[A-Za-z0-9_]{1,61}Img$/;
/** Icône partagée par plusieurs écrans (Thème → Icônes : « PartyIcon », « icon_song_video »). */
const ICON_TEXTURE = /^(?=[A-Za-z0-9_]{1,64}$)[A-Za-z0-9_]*icon[A-Za-z0-9_]*$/i;
/** Image d'une des 8 notes de l'écran Score (`Rating_0` à `Rating_7`, UGraphic.LoadTextures). */
const RATING_TEXTURE = /^Rating_[0-7]$/;
/**
 * Fond : image fixe du dossier du skin, d'un dossier de thème voisin (« ../Modern/… ») ou de
 * la racine des thèmes (« ../… »). Pas de chemin absolu, pas de remontée plus haute.
 */
const BACKGROUND_VALUE =
  /^(?:\.\.\/(?:[^/\\:*?"<>|]+\/)?)?[^/\\:*?"<>|.][^/\\:*?"<>|]*\.(?:jpe?g|png)$/i;
const MAX_SKIN_EDITS = 60;

/**
 * Fichier d'image acceptable dans [Textures] : dossier du skin, dossier de thème voisin ou
 * racine des thèmes, jamais plus haut.
 * @param {unknown} value
 * @returns {value is string}
 */
export function isValidImageFile(value) {
  return (
    typeof value === 'string' && BACKGROUND_VALUE.test(value) && !value.split('/').includes('..', 1)
  );
}

/**
 * Vérifie des modifications de skin : seulement des images dans [Textures] (fonds, images
 * de bouton, notes du Score et icônes).
 * @param {unknown} edits
 * @returns {edits is ThemeEdits}
 */
export function isValidSkinEdits(edits) {
  if (typeof edits !== 'object' || edits === null || Array.isArray(edits)) return false;
  const sections = Object.entries(edits);
  if (sections.length === 0) return true;
  if (sections.length > 1 || sections[0][0] !== 'Textures') return false;
  const keys = sections[0][1];
  if (typeof keys !== 'object' || keys === null || Array.isArray(keys)) return false;
  const entries = Object.entries(keys);
  return (
    entries.length <= MAX_SKIN_EDITS &&
    entries.every(
      ([key, value]) =>
        [BACKGROUND_TEXTURE, BUTTON_TEXTURE, RATING_TEXTURE, ICON_TEXTURE].some((rule) =>
          rule.test(key),
        ) && isValidImageFile(value),
    )
  );
}

/**
 * @typedef {object} SectionBlock
 * @property {string} name
 * @property {number} header  Index de la ligne d'en-tête.
 * @property {number} end     Index de la première ligne après la section.
 */

/**
 * @param {string[]} lines
 * @returns {SectionBlock[]}
 */
function findBlocks(lines) {
  /** @type {SectionBlock[]} */
  const blocks = [];
  lines.forEach((line, index) => {
    const match = /^\s*\[([^\]]*)\]/.exec(line);
    if (!match) return;
    if (blocks.length > 0) blocks[blocks.length - 1].end = index;
    blocks.push({ name: match[1].trim(), header: index, end: lines.length });
  });
  return blocks;
}

/** @param {string} line */
const isEntryLine = (line) => {
  const trimmed = line.trim();
  return (
    trimmed !== '' && !trimmed.startsWith(';') && !trimmed.startsWith('#') && line.includes('=')
  );
};

/**
 * Séparateur utilisé dans la section (« Clé = valeur » ou « Clé=valeur »).
 * @param {string[]} lines
 * @param {SectionBlock} block
 */
function separatorOf(lines, block) {
  for (let index = block.header + 1; index < block.end; index++) {
    if (isEntryLine(lines[index])) return /\s=\s/.test(lines[index]) ? ' = ' : '=';
  }
  return ' = ';
}

/**
 * Index de la ligne d'une clé dans les blocs d'une section (première occurrence), ou -1.
 * @param {string[]} lines
 * @param {SectionBlock[]} blocks
 * @param {string} key
 */
function findKeyLine(lines, blocks, key) {
  for (const block of blocks) {
    for (let index = block.header + 1; index < block.end; index++) {
      const line = lines[index];
      if (!isEntryLine(line)) continue;
      if (line.slice(0, line.indexOf('=')).trim().toLowerCase() === key.toLowerCase()) return index;
    }
  }
  return -1;
}

/**
 * Applique les modifications au texte d'un fichier de thème.
 * @param {string} text  Contenu actuel du fichier.
 * @param {ThemeEdits} edits
 * @param {import('./iniFile.js').IniFile | null} baseIni  Fichier du BaseTheme (sections à recopier).
 * @returns {string}
 */
export function applyEdits(text, edits, baseIni) {
  const eol = text.includes('\r\n') ? '\r\n' : '\n';
  const endsWithEol = text === '' || /\r?\n$/.test(text);
  const lines = text.split(/\r\n|\n|\r/);
  if (endsWithEol && lines.at(-1) === '') lines.pop();

  for (const [section, keys] of Object.entries(edits)) {
    const blocks = findBlocks(lines).filter((b) => b.name.toLowerCase() === section.toLowerCase());
    if (blocks.length === 0) {
      appendSection(lines, section, keys, baseIni);
      continue;
    }
    const separator = separatorOf(lines, blocks[0]);
    for (const [key, value] of Object.entries(keys)) {
      const index = findKeyLine(lines, blocks, key);
      if (index >= 0) {
        const line = lines[index];
        const prefix = /^(\s*[^=]*?=\s*)/.exec(line)?.[1] ?? `${key}${separator}`;
        lines[index] = `${prefix}${value}`;
        continue;
      }
      // Clé absente : ajoutée après la dernière ligne non vide de la section.
      const block = findBlocks(lines).find((b) => b.name.toLowerCase() === section.toLowerCase());
      if (!block) continue;
      let insertAt = block.end;
      while (insertAt > block.header + 1 && lines[insertAt - 1].trim() === '') insertAt--;
      lines.splice(insertAt, 0, `${key}${separator}${value}`);
    }
  }
  return lines.join(eol) + (endsWithEol ? eol : '');
}

/**
 * Ajoute une section en fin de fichier : copie de celle du BaseTheme (si elle existe), avec
 * les valeurs modifiées, puis les clés nouvelles.
 * @param {string[]} lines
 * @param {string} section
 * @param {Record<string, string>} keys
 * @param {import('./iniFile.js').IniFile | null} baseIni
 */
function appendSection(lines, section, keys, baseIni) {
  const remaining = new Map(Object.entries(keys).map(([k, v]) => [k.toLowerCase(), [k, v]]));
  const copied = (baseIni ? sectionEntries(baseIni, section) : []).map(({ key, value }) => {
    const edited = remaining.get(key.toLowerCase());
    remaining.delete(key.toLowerCase());
    return `${key} = ${edited ? edited[1] : value}`;
  });
  const added = [...remaining.values()].map(([key, value]) => `${key} = ${value}`);
  if (lines.length > 0 && lines.at(-1)?.trim() !== '') lines.push('');
  lines.push(`[${section}]`, ...copied, ...added);
}

/**
 * Lignes d'un texte, chacune avec sa fin (\r\n, \n ou \r) : recollées telles quelles.
 * @param {string} text
 */
const splitKeepingEol = (text) =>
  text.match(/[^\r\n]*(?:\r\n|\n|\r|$)/g)?.filter((line) => line !== '') ?? [];

/**
 * Entrées des sections [Textures] (toutes, nom comparé sans casse) : index de la ligne, nom de
 * la texture, fichier.
 * @param {string[]} lines  Lignes avec leur fin (splitKeepingEol).
 * @returns {{ index: number, texture: string, value: string }[]}
 */
function textureEntries(lines) {
  const blocks = findBlocks(lines).filter((block) => block.name.toLowerCase() === 'textures');
  return blocks.flatMap((block) => {
    const entries = [];
    for (let index = block.header + 1; index < block.end; index++) {
      const line = lines[index];
      if (!isEntryLine(line)) continue;
      const separator = line.indexOf('=');
      entries.push({
        index,
        texture: line.slice(0, separator).trim(),
        value: line.slice(separator + 1).trim(),
      });
    }
    return entries;
  });
}

/**
 * Retire des sections [Textures] d'un skin les lignes qui nomment un des fichiers (image
 * supprimée : sinon elles deviendraient des textures manquantes). Le reste du texte (fins de
 * ligne, commentaires, autres sections) est gardé tel quel.
 * @param {string} text  Contenu du skin.
 * @param {ReadonlySet<string>} files  Fichiers, en `pathKey`.
 * @returns {{ text: string, removed: string[] }}  removed : noms de texture retirés, dans
 *   l'ordre du fichier.
 */
export function removeTextureFiles(text, files) {
  const lines = splitKeepingEol(text);
  const dropped = textureEntries(lines).filter(({ value }) => files.has(pathKey(value)));
  if (dropped.length === 0) return { text, removed: [] };
  const drop = new Set(dropped.map(({ index }) => index));
  return {
    text: lines.filter((_, index) => !drop.has(index)).join(''),
    removed: dropped.map(({ texture }) => texture),
  };
}

/**
 * Fait pointer les lignes [Textures] d'un skin vers un autre fichier du même dossier (image
 * renommée, ou doublon remplacé par l'image gardée). Le dossier écrit dans la ligne est gardé
 * (« ../NouvelAn/[main]a.png » → « ../NouvelAn/[main]b.png ») ; le reste du texte, tel quel.
 * @param {string} text  Contenu du skin.
 * @param {ReadonlyMap<string, string>} targets  Fichier actuel, en `pathKey` → nouveau nom
 *   du fichier (sans dossier).
 * @param {{ wholeValue?: boolean }} [options]  wholeValue : la valeur entière est remplacée
 *   (image copiée dans le thème, ou image prise dans Modern), sans garder le dossier écrit.
 * @returns {{ text: string, changed: string[] }}  changed : noms de texture réécrits, dans
 *   l'ordre du fichier.
 */
export function retargetTextureFiles(text, targets, { wholeValue = false } = {}) {
  const lines = splitKeepingEol(text);
  /** @type {string[]} */
  const changed = [];
  for (const { index, texture, value } of textureEntries(lines)) {
    const name = targets.get(pathKey(value));
    if (name === undefined) continue;
    const line = lines[index];
    const separator = line.indexOf('=');
    const spaces = /^[ \t]*/.exec(line.slice(separator + 1))?.[0] ?? '';
    const folder = wholeValue
      ? ''
      : value.slice(0, Math.max(value.lastIndexOf('/'), value.lastIndexOf('\\')) + 1);
    const eol = /(?:\r\n|\n|\r)$/.exec(line)?.[0] ?? '';
    lines[index] = `${line.slice(0, separator + 1)}${spaces}${folder}${name}${eol}`;
    changed.push(texture);
  }
  return changed.length === 0 ? { text, changed } : { text: lines.join(''), changed };
}
