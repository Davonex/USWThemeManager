// @ts-check
/**
 * Texte de l'aide F1 d'USDX, lu dans un fichier de langue (UHelp.pas, THelp.ChangeLanguage et
 * GetHelpStr). Le texte brut est lu ici, pas par `parseIni` : une section d'aide peut répéter
 * une clé (deux `SEC_010`…), et le jeu les garde toutes (ReadSectionValues).
 * @module parsers/helpFile
 */

/**
 * @typedef {object} HelpRow
 * @property {string[]} keys  Touches de la combinaison, traduites et entre crochets
 *   (`[Alt]`, `[Enter]`) ; le jeu les relie par « + » à l'affichage.
 * @property {string} description
 */

/**
 * @typedef {object} HelpEntry
 * @property {string} title
 * @property {string} description
 * @property {{ title: string, lines: string[] }[]} subs  Paragraphes (`SUB_` puis `ENT_`).
 * @property {{ name: string, rows: HelpRow[] }[]} sections  Tableaux de touches (`SEC_`).
 */

/** Lignes de commentaire (TIniFile de Free Pascal). */
const COMMENT = /^[;#]/;

/**
 * Paires « nom = valeur » de chaque section, dans l'ordre, doublons compris. Noms de section
 * sans casse ; première section de ce nom seulement, comme TIniFile.
 * @param {string} text
 * @returns {Map<string, [string, string][]>}
 */
function readSections(text) {
  /** @type {Map<string, [string, string][]>} */
  const sections = new Map();
  /** @type {[string, string][] | null} */
  let current = null;
  for (const raw of text.replace(/^﻿/, '').split(/\r\n|\n|\r/)) {
    const line = raw.trim();
    if (line === '' || COMMENT.test(line)) continue;
    if (line.startsWith('[') && line.endsWith(']')) {
      const name = line.slice(1, -1).trim().toLowerCase();
      current = sections.has(name) ? null : [];
      if (current) sections.set(name, current);
      continue;
    }
    const equals = line.indexOf('=');
    if (!current || equals < 0) continue;
    current.push([line.slice(0, equals).trim(), line.slice(equals + 1).trim()]);
  }
  return sections;
}

/**
 * Aide d'un écran (`ID_001`…), ou null si le fichier ne l'a pas. Comme le jeu : seuls les
 * numéros jusqu'à `[config] NumIDs` comptent ; une touche absente de `[Keymap]` devient
 * « Error ».
 * @param {string} text  Contenu du fichier de langue.
 * @param {string} id  `ID_` suivi de 3 chiffres.
 * @returns {HelpEntry | null}
 */
export function parseHelp(text, id) {
  const sections = readSections(text);
  const value = (/** @type {string} */ section, /** @type {string} */ key) =>
    sections.get(section)?.find(([name]) => name.toLowerCase() === key.toLowerCase())?.[1];
  const count = Number.parseInt(value('config', 'NumIDs') ?? '0', 10) || 0;
  const number = Number.parseInt(id.replace(/^ID_/i, ''), 10);
  const pairs = sections.get(id.toLowerCase());
  if (!pairs || !(number >= 1 && number <= count)) return null;

  const keymap = new Map(sections.get('keymap') ?? []);
  /** @type {HelpEntry} */
  const entry = {
    title: value(id.toLowerCase(), 'Title') ?? `error title: ${id}`,
    description: value(id.toLowerCase(), 'Description') ?? `error description: ${id}`,
    subs: [],
    sections: [],
  };
  for (const [name, text] of pairs) {
    if (name === 'Title' || name === 'Description') continue;
    const parts = name.split('_').filter((part) => part !== '');
    const kind = parts[0];
    if (kind === 'SUB') entry.subs.push({ title: text, lines: [] });
    else if (kind === 'ENT') entry.subs.at(-1)?.lines.push(text);
    else if (kind === 'SEC') entry.sections.push({ name: text, rows: [] });
    else {
      // Touches avant toute section : ignorées (le jeu les signale dans son journal).
      entry.sections.at(-1)?.rows.push({
        keys: parts.map((key) => `[${keymap.get(key) ?? 'Error'}]`),
        description: text,
      });
    }
  }
  return entry;
}
