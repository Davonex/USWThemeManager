// @ts-check

/** Saut de ligne des textes d'USDX : la suite littérale `\n` (barre oblique et « n »). */
const LINE_BREAK = '\\n';

/**
 * Coupe un texte sur ses sauts de ligne, comme TText.SetText d'USDX : chaque morceau perd ses
 * espaces de début et de fin (Trim). Un texte sans saut de ligne est rendu tel quel.
 * @param {string} text
 * @returns {string[]}
 */
export function splitLineBreaks(text) {
  if (!text.includes(LINE_BREAK)) return [text];
  return text.split(LINE_BREAK).map((part) => part.trim());
}
