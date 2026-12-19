// @ts-check
/**
 * Icônes d'un skin (Thème → Icônes) : textures partagées par plusieurs écrans, comme
 * `PartyIcon`, que Modern fait hériter à 14 sections par `[DefaultPartyIcon]`. Changer la
 * ligne du skin change l'icône partout.
 * - Une icône est une texture dont le nom contient « icon » (casse ignorée) : `MainIcon`,
 *   `IconEdit`, `icon_song_video`… Elle vient du skin, ou d'une section qui la demande.
 * - Une section « remplacée » a sa propre clé `Tex` dans le thème (ex. une image choisie
 *   pour ce seul élément dans l'éditeur, `PartyOptionsStatic3Img`) alors que, sans elle,
 *   elle aurait l'icône commune : elle ne suit plus un changement de l'icône.
 * @module parsers/iconTextures
 */
import { readString } from './iniFile.js';
import { createSectionResolver, readInherited } from './sectionResolver.js';
import { textureFile } from './skinFile.js';
import { screenOfSection, textureUses } from './textureUsage.js';

/** Nom d'une texture d'icône. */
export const ICON_TEXTURE = /icon/i;

/**
 * @typedef {object} IconOverride
 * @property {string} section  Section du thème qui a sa propre image.
 * @property {import('./textureUsage.js').ScreenKey} screen
 * @property {string} texture  Sa texture actuelle (valeur de `Tex`).
 */

/**
 * @typedef {object} IconTexture
 * @property {string} texture  Nom de la texture (casse respectée, comme dans le jeu).
 * @property {string | null} file  Fichier du skin ; null : demandée mais absente du skin.
 * @property {import('./textureUsage.js').TextureUse[]} uses  Sections qui l'affichent.
 * @property {IconOverride[]} overrides  Sections qui l'auraient sans leur propre image.
 */

/**
 * Sections remplacées, regroupées par icône commune.
 * @param {import('./iniFile.js').IniFile} themeIni
 * @param {import('./iniFile.js').IniFile | null} baseIni
 * @param {Set<string>} icons
 * @returns {Map<string, IconOverride[]>}
 */
function findOverrides(themeIni, baseIni, icons) {
  const resolver = createSectionResolver(themeIni, baseIni);
  const baseResolver = baseIni ? createSectionResolver(baseIni, null) : null;
  /** @type {Map<string, IconOverride[]>} */
  const overrides = new Map();
  for (const { name } of themeIni.sections.values()) {
    const screen = screenOfSection(name);
    // Section « Default… » : changer son image est un choix du thème, pas d'un écran.
    if (screen === null) continue;
    const own = readString(themeIni, name, 'Tex');
    if (own === '') continue;
    // Image commune : celle de la suite de la chaîne Inherits, sinon celle de la même
    // section dans le BaseTheme.
    const common =
      readInherited(resolver.sectionList(name).slice(1), 'Tex') ||
      (baseResolver ? readInherited(baseResolver.sectionList(name), 'Tex') : '');
    if (common === own || !icons.has(common)) continue;
    overrides.set(common, [
      ...(overrides.get(common) ?? []),
      { section: name, screen, texture: own },
    ]);
  }
  return overrides;
}

/**
 * Icônes du skin, dans l'ordre de son fichier, puis celles demandées par le thème mais
 * absentes du skin.
 * @param {import('./iniFile.js').IniFile} themeIni
 * @param {import('./iniFile.js').IniFile | null} baseIni
 * @param {import('./skinFile.js').SkinFile} skin
 * @returns {IconTexture[]}
 */
export function listIcons(themeIni, baseIni, skin) {
  const uses = textureUses(themeIni, baseIni);
  const icons = new Set([
    ...skin.textures.map((entry) => entry.name).filter((name) => ICON_TEXTURE.test(name)),
    ...[...uses.keys()].filter((name) => ICON_TEXTURE.test(name)),
  ]);
  const overrides = findOverrides(themeIni, baseIni, icons);
  return [...icons].map((texture) => ({
    texture,
    file: textureFile(skin, texture),
    uses: (uses.get(texture) ?? []).filter((use) => use.section !== null),
    overrides: overrides.get(texture) ?? [],
  }));
}
