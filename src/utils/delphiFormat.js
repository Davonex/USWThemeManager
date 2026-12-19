// @ts-check

/**
 * Une spécification de format Delphi : `%[index:][-][largeur][.précision]type`, ou `%%`.
 * Types utilisés par les fichiers de langue d'USDX : `s` (texte), `d` (entier), `f` (réel).
 */
const SPEC = /%%|%(?:(\d+):)?(-)?(\d+)?(?:\.(\d+))?([sdf])/g;

/**
 * Remplit un format à la manière de `Format` de Delphi (SysUtils), comme le fait le jeu avec
 * les textes de ses fichiers de langue (ex. `STAT_PAGE=Page %0:d sur %1:d`).
 * - `%0:s` : argument d'index 0 ; sans index, l'argument suivant le dernier utilisé ;
 * - `%.2d` : entier sur au moins 2 chiffres (zéros à gauche) ; `%.2f` : 2 décimales ;
 * - largeur (`%5d`) : espaces à gauche, à droite avec `-`.
 * Argument manquant : la spécification est laissée telle quelle (le jeu journalise l'erreur).
 * @param {string} format
 * @param {(string | number)[]} args
 * @returns {string}
 */
export function formatDelphi(format, args) {
  let next = 0;
  return format.replace(SPEC, (spec, index, left, width, precision, type) => {
    if (spec === '%%') return '%';
    const position = index === undefined ? next : Number(index);
    next = position + 1;
    if (position >= args.length) return spec;
    const value = args[position];
    let text;
    if (type === 'd') {
      const digits = String(Math.trunc(Math.abs(Number(value))));
      const padded = precision === undefined ? digits : digits.padStart(Number(precision), '0');
      text = Number(value) < 0 ? `-${padded}` : padded;
    } else if (type === 'f') {
      text = Number(value).toFixed(precision === undefined ? 2 : Number(precision));
    } else {
      text = String(value);
    }
    if (width === undefined) return text;
    return left ? text.padEnd(Number(width)) : text.padStart(Number(width));
  });
}
