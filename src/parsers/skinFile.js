// @ts-check
/**
 * Fichier de skin (sections [Skin] et [Textures]), comme USkins.pas d'USDX.
 * @module parsers/skinFile
 */
import { readString, sectionEntries } from './iniFile.js';

/** Teintes d'interface proposées par USDX, dans l'ordre de UIni.pas (IColor). */
export const SKIN_COLOR_NAMES = Object.freeze([
  'Blue',
  'Green',
  'Pink',
  'Red',
  'Violet',
  'Orange',
  'Yellow',
  'Brown',
  'Black',
]);

/**
 * @typedef {object} SkinTexture
 * @property {string} name  Nom de texture (ex. « MainBG »), sensible à la casse.
 * @property {string} file  Chemin relatif au dossier du skin (ex. « [bg-main]2026.jpg »).
 */

/**
 * @typedef {object} SkinFile
 * @property {string} theme  Thème auquel le skin est rattaché.
 * @property {string} name
 * @property {string} creator
 * @property {number} defaultColor  Index dans SKIN_COLOR_NAMES (0 = Blue si absent ou inconnu).
 * @property {SkinTexture[]} textures  Dans l'ordre du fichier.
 */

/**
 * Index d'une teinte (casse ignorée), 0 si elle est inconnue — comme
 * `Max(0, GetArrayIndex(IColor, …, true))`.
 * @param {string} colorName
 * @returns {number}
 */
export function skinColorIndex(colorName) {
  const index = SKIN_COLOR_NAMES.findIndex(
    (name) => name.toLowerCase() === colorName.trim().toLowerCase(),
  );
  return Math.max(0, index);
}

/**
 * @param {import('./iniFile.js').IniFile} ini
 * @returns {SkinFile}
 */
export function parseSkin(ini) {
  return {
    theme: readString(ini, 'Skin', 'Theme'),
    name: readString(ini, 'Skin', 'Name'),
    creator: readString(ini, 'Skin', 'Creator'),
    defaultColor: skinColorIndex(readString(ini, 'Skin', 'Color')),
    textures: sectionEntries(ini, 'Textures').map(({ key, value }) => ({
      name: key,
      file: value,
    })),
  };
}

/**
 * Fichier d'une texture, ou null si elle n'est pas définie (ou vide). Comme
 * TSkin.GetTextureFileName : nom sensible à la casse. Si une clé est répétée dans le
 * fichier, la première valeur gagne (TMemIniFile.ReadString).
 * @param {SkinFile} skin
 * @param {string} textureName
 * @returns {string | null}
 */
export function textureFile(skin, textureName) {
  const texture = skin.textures.find((entry) => entry.name === textureName);
  return texture && texture.file !== '' ? texture.file : null;
}
