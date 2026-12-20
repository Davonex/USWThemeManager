// @ts-check
/**
 * Modification d'une clé qui ne doit concerner qu'une section, pas celles qui en héritent.
 *
 * Avec « Inherits », une section reprend les clés qu'elle ne définit pas : dans Modern,
 * [OptionsButtonGraphics] hérite de [OptionsButtonGame] et prend donc son image (`Tex`).
 * Donner une image propre au bouton « Jeu » la donnerait aussi aux autres. Pour l'éviter, les
 * sections qui tenaient cette clé de la section modifiée reçoivent leur valeur actuelle
 * (elles sont « épinglées ») : rien ne change pour elles.
 * @module parsers/pinnedEdits
 */
import { readString } from './iniFile.js';
import { createSectionResolver, readInherited } from './sectionResolver.js';

/**
 * Valeur d'une clé absente de toute la chaîne (valeur par défaut du jeu), quand elle peut
 * s'écrire. Sans valeur ici (Tex, Color…), une section sans la clé n'est pas épinglée.
 * @type {Record<string, (list: import('./sectionResolver.js').SectionRef[]) => string>}
 */
const DEFAULTS = {
  X: () => '0',
  Y: () => '0',
  Type: () => 'Plain',
  W: () => '0',
  H: () => '0',
  Fade: () => '0',
  SelectW: (list) => readInherited(list, 'W', '0'),
  SelectH: (list) => readInherited(list, 'H', '0'),
  Reflection: () => '0',
  ReflectionSpacing: () => '15',
  // Comme le jeu (ThemeLoadButton) : par défaut, l'écart du bouton sélectionné.
  DeSelectReflectionSpacing: (list) => readInherited(list, 'ReflectionSpacing', '15'),
  Alpha: () => '1',
  TypeSBG: () => 'Plain',
  SBGW: () => '400',
  TextSize: () => '30',
  // Bouton hors de tout groupe.
  Parent: () => '0',
  // Bouton visible.
  Visible: () => '1',
};

/**
 * @param {import('./iniFile.js').IniFile} themeIni
 * @param {import('./iniFile.js').IniFile | null} baseIni
 * @param {string} section
 * @param {string} key
 * @param {string} value
 * @returns {import('./themeEdits.js').ThemeEdits}
 */
export function pinnedEdit(themeIni, baseIni, section, key, value) {
  const resolver = createSectionResolver(themeIni, baseIni);
  /** @type {import('./themeEdits.js').ThemeEdits} */
  const edits = { [section]: { [key]: value } };
  /** @type {Map<string, string>} */
  const names = new Map();
  for (const ini of [themeIni, baseIni]) {
    for (const [lower, entry] of ini?.sections ?? []) {
      if (!names.has(lower)) names.set(lower, entry.name);
    }
  }
  const target = section.toLowerCase();
  /** @type {Map<string, { name: string, chain: string[], value: string }>} */
  const pinned = new Map();
  for (const [lower, name] of names) {
    if (lower === target) continue;
    const list = resolver.sectionList(name);
    const at = list.findIndex((ref) => ref.name.toLowerCase() === target);
    if (at < 0) continue;
    // La section ne change que si elle tenait la clé de `section` ou de plus loin.
    const holderAt = list.findIndex((ref) => readString(ref.ini, ref.name, key) !== '');
    if (holderAt >= 0 && holderAt < at) continue;
    const current =
      holderAt >= 0
        ? readString(list[holderAt].ini, list[holderAt].name, key)
        : (DEFAULTS[key]?.(list) ?? '');
    if (current === '' || current === value) continue;
    pinned.set(lower, { name, chain: list.map((ref) => ref.name.toLowerCase()), value: current });
  }
  // Inutile d'épingler une section qui hérite d'une section déjà épinglée (avant `section`).
  for (const { name, chain, value: current } of pinned.values()) {
    const between = chain.slice(1, chain.indexOf(target));
    if (between.some((parent) => pinned.has(parent))) continue;
    edits[name] = { [key]: current };
  }
  return edits;
}
