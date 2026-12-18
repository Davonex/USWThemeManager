// @ts-check
/**
 * Mise en page du tableau du popup Aide, copie de TScreenPopupHelp.ShowPopup
 * (UScreenPopup.pas) : rangées empilées (hauteur, traits, textes), retours à la ligne mot
 * par mot selon la largeur mesurée. Pur : la mesure des textes est fournie par l'appelant.
 * @module helpLayout
 */

/** Cadre du tableau (Rect) et hauteur d'une rangée (fieldh). */
export const HELP_BOX = Object.freeze({ left: 25, right: 770, top: 120, bottom: 575 });
const FIELD_H = 22;
/** Séparation touches / description : 40 % de la largeur (KeyEnd). */
const KEY_END = roundPascal((HELP_BOX.right - HELP_BOX.left) * 0.4);

/**
 * @typedef {{ fX: number, fY: number, tX: number, tY: number }} HelpLine
 * @typedef {{ x: number, y: number, size: number, text: string }} HelpText
 * @typedef {{ y: number, h: number, lines: HelpLine[], texts: HelpText[] }} HelpRow
 */

/**
 * Arrondi de Pascal (Round) : au pair le plus proche pour les demis.
 * @param {number} value
 */
function roundPascal(value) {
  const floor = Math.floor(value);
  const diff = value - floor;
  if (diff > 0.5) return floor + 1;
  if (diff < 0.5) return floor;
  return floor % 2 === 0 ? floor : floor + 1;
}

/**
 * @param {string} title  Titre complet (« Aide: Main Menu »).
 * @param {import('./api.js').HelpEntry} entry
 * @param {(text: string, size: number) => number} measure  Largeur du texte en police 0,
 *   gras (style 1), à cette taille, en coordonnées 800×600.
 * @returns {{ rows: HelpRow[], maxHigh: number }}
 */
export function layoutHelp(title, entry, measure) {
  const { left, right } = HELP_BOX;
  /** @type {HelpRow[]} */
  const rows = [];
  let line = 0;
  let size = 7;
  /** @type {HelpText | null} */
  let current = null;

  /** Trait vertical sur toute la rangée. */
  const vertical = (/** @type {number} */ x) => {
    const row = rows[line];
    row.lines.push({ fX: x, fY: row.y, tX: x, tY: row.y + row.h });
  };
  /** @param {number} y */
  const horizontal = (y) => rows[line].lines.push({ fX: left, fY: y, tX: right, tY: y });
  /** Rangée suivante (NewLine) ; les rangées au-delà sont oubliées, comme SetLength. */
  const newLine = (/** @type {number} */ h) => {
    line += 1;
    rows.length = line;
    const previous = rows[line - 1];
    rows.push({ y: previous.y + previous.h, h, lines: [], texts: [] });
  };
  const newText = (/** @type {number} */ x) => {
    current = { x, y: rows[line].y + 2, size, text: '' };
    rows[line].texts.push(current);
  };
  /** Bordures gauche et droite seules. */
  const sides = (/** @type {number} */ h) => {
    newLine(h);
    vertical(left);
    vertical(right);
  };
  /** Rangée fermée par un trait horizontal en haut ou en bas, avec ses bordures. */
  const closed = (/** @type {number} */ h, /** @type {'top' | 'bottom'} */ at) => {
    newLine(h);
    horizontal(at === 'top' ? rows[line].y : rows[line].y + rows[line].h);
    vertical(left);
    vertical(right);
  };
  const setText = (/** @type {string} */ text) => {
    if (current) current.text = text;
  };
  /**
   * Retour à la ligne mot par mot (boucle ExtractStrings / TextWidth du jeu).
   * @param {string} text
   * @param {number} width
   * @param {number} x
   */
  const wrapped = (text, width, x) => {
    const words = text.split(' ').filter((word) => word !== '');
    let line = '';
    words.forEach((word, index) => {
      const last = index === words.length - 1;
      if (measure(`${line}${word} `, size) <= width) {
        line = last ? `${line}${word}` : `${line}${word} `;
        setText(line);
      } else {
        setText(line);
        sides(FIELD_H);
        newText(x);
        line = last ? word : `${word} `;
        setText(line);
      }
    });
  };

  // Titre.
  rows.push({ y: HELP_BOX.top, h: roundPascal(FIELD_H / 4), lines: [], texts: [] });
  horizontal(HELP_BOX.top);
  vertical(left);
  vertical(right);
  sides(FIELD_H * 2);
  newText(left + 5);
  /** @type {HelpText} */ (current).size = 36;
  setText(title);
  closed(roundPascal(FIELD_H / 4), 'top');

  // Description.
  size = 24;
  const hasDescription = entry.description.split(' ').some((word) => word !== '');
  if (hasDescription) {
    closed(roundPascal(FIELD_H / 4), 'top');
    sides(FIELD_H);
    newText(left + 5);
    wrapped(entry.description, right - left - 10, left + 5);
  }
  if (entry.subs.length < 1) closed(roundPascal(FIELD_H / 4), 'bottom');
  else sides(roundPascal(FIELD_H / 4));

  // Paragraphes.
  entry.subs.forEach((sub, index) => {
    size = 24;
    sides(roundPascal(FIELD_H / 2));
    sides(FIELD_H);
    newText(left + 5);
    setText(`${sub.title}:`);
    size = 20;
    for (const text of sub.lines) {
      sides(FIELD_H);
      newText(left + 5);
      wrapped(text, right - left - 10, left + 5);
    }
    if (index < entry.subs.length - 1) sides(roundPascal(FIELD_H / 4));
    else closed(roundPascal(FIELD_H / 2), 'bottom');
  });

  // Tableaux de touches.
  for (const section of entry.sections) {
    size = 28;
    sides(roundPascal(FIELD_H / 2));
    sides(roundPascal(FIELD_H * 1.4));
    newText(left + roundPascal((right - left - 10) / 2 - measure(section.name, size) / 2));
    setText(section.name);
    closed(roundPascal(FIELD_H / 2), 'bottom');
    size = 20;
    for (const row of section.rows) {
      keyRow(row);
    }
  }

  /**
   * Une touche : combinaison à gauche (« + »), description à droite, chacune sur autant de
   * rangées que nécessaire ; la description réutilise les rangées des touches.
   * @param {import('./api.js').HelpRow} row
   */
  function keyRow(row) {
    const keyLine = () => {
      newLine(FIELD_H);
      vertical(left);
      vertical(KEY_END);
      vertical(right);
    };
    keyLine();
    let count = 1;
    newText(left + 5);
    let text = '';
    row.keys.forEach((key, index) => {
      const last = index === row.keys.length - 1;
      if (measure(`${text}${key}+`, size) <= KEY_END - left - 10) {
        text = last ? `${text}${key}` : `${text}${key}+`;
        setText(text);
      } else {
        setText(text);
        keyLine();
        newText(left + 5);
        text = last ? key : `${key}+`;
        setText(text);
        count += 1;
      }
    });

    line = line - count + 1;
    newText(KEY_END + 5);
    text = '';
    const words = row.description.split(' ').filter((word) => word !== '');
    words.forEach((word, index) => {
      const last = index === words.length - 1;
      if (measure(`${text}${word} `, size) <= right - KEY_END - 10) {
        text = last ? `${text}${word}` : `${text}${word} `;
        setText(text);
      } else {
        setText(text);
        if (count < 2) keyLine();
        else {
          count -= 1;
          line += 1;
        }
        newText(KEY_END + 5);
        text = last ? word : `${word} `;
        setText(text);
      }
    });
    line = line + count - 1;
    newLine(roundPascal(FIELD_H / 4));
    vertical(left);
    vertical(KEY_END);
    vertical(right);
    horizontal(rows[line].y + rows[line].h);
  }

  const lastRow = rows[rows.length - 1];
  return { rows, maxHigh: lastRow.y + lastRow.h || 1 };
}
