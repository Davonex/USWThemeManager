// @ts-check
/**
 * Images d'un thème et leur usage, pour la fenêtre « Images du thème » : quels skins les
 * nomment et pour quels écrans, lesquelles ne servent à rien, lesquelles sont des copies.
 * - Une image est « utilisée » si un skin du thème la nomme sous une texture demandée par le
 *   thème ou par le code du jeu (textureUsage.js). Les skins d'un thème partagent son dossier.
 * - Chemins comparés sans tenir compte de la casse (fichiers Windows), « \ » lu comme « / ».
 * - Doublons : même contenu (empreinte). La référence est la première copie utilisée, sinon
 *   la première par ordre alphabétique ; une image du thème identique à une image du
 *   BaseTheme est une copie de celle-ci.
 * Fonction pure : les fichiers sont lus par services/imageFiles.js.
 * @module parsers/imageUsage
 */
import { textureFile } from './skinFile.js';

/** @typedef {import('./textureUsage.js').TextureUse} TextureUse */
/** @typedef {import('../services/imageFiles.js').ImageFileInfo} ImageFileInfo */

/**
 * @typedef {object} ImageUse
 * @property {string} skin
 * @property {string} texture
 * @property {TextureUse[]} uses  Écrans et sections qui demandent cette texture.
 */

/**
 * @typedef {object} ImageDeclaration
 * @property {string} skin
 * @property {string} texture  Texture qui nomme l'image sans que rien ne la demande.
 */

/**
 * @typedef {object} ThemeImage
 * @property {string} value  Chemin comme dans un skin : « x.png » ou « ../Modern/x.png ».
 * @property {'theme' | 'base'} group
 * @property {string} folder  Dossier du thème ou du BaseTheme.
 * @property {number} size
 * @property {number} width
 * @property {number} height
 * @property {ImageUse[]} uses
 * @property {ImageDeclaration[]} unusedTextures
 * @property {string | null} duplicateOf  `value` de l'image de référence au même contenu.
 */

/**
 * Chemin d'un skin ramené à une forme comparable (barres obliques, « ./ », casse ignorée :
 * le disque de Windows ne distingue pas la casse).
 * @param {string} value
 */
export function pathKey(value) {
  return value
    .replaceAll('\\', '/')
    .replace(/^(?:\.\/)+/, '')
    .toLowerCase();
}

/**
 * @param {object} options
 * @param {string} options.ownFolder  Dossier du thème (celui de ses skins).
 * @param {ImageFileInfo[]} options.ownFiles
 * @param {string} options.baseFolder  Dossier du BaseTheme ; '' : aucun.
 * @param {ImageFileInfo[]} options.baseFiles
 * @param {{ name: string, skin: import('./skinFile.js').SkinFile }[]} options.skins
 * @param {Map<string, TextureUse[]>} options.uses  Textures demandées (textureUses).
 * @returns {ThemeImage[]}  Images du thème (ordre reçu), puis celles du BaseTheme.
 */
export function buildImageReport({ ownFolder, ownFiles, baseFolder, baseFiles, skins, uses }) {
  /** @type {ThemeImage[]} */
  const images = [
    ...ownFiles.map((file) => toImage(file, file.name, 'theme', ownFolder)),
    ...(baseFolder
      ? baseFiles.map((file) => toImage(file, `../${baseFolder}/${file.name}`, 'base', baseFolder))
      : []),
  ];
  const byPath = new Map(images.map((image) => [pathKey(image.value), image]));
  // Un skin peut nommer une image de son propre dossier par « ../<dossier>/<fichier> ».
  const ownPrefix = `../${ownFolder.toLowerCase()}/`;
  /** @param {string} value */
  const imageOf = (value) => {
    const key = pathKey(value);
    return byPath.get(key.startsWith(ownPrefix) ? key.slice(ownPrefix.length) : key);
  };

  // Chaque texture d'un skin (première valeur d'une clé répétée, comme le jeu).
  for (const { name: skinName, skin } of skins) {
    const seen = new Set();
    for (const { name: texture } of skin.textures) {
      if (seen.has(texture)) continue;
      seen.add(texture);
      const image = imageOf(textureFile(skin, texture) ?? '');
      if (!image) continue;
      const list = uses.get(texture) ?? [];
      if (list.length > 0) image.uses.push({ skin: skinName, texture, uses: list });
      else image.unusedTextures.push({ skin: skinName, texture });
    }
  }

  markDuplicates(images, [...ownFiles, ...(baseFolder ? baseFiles : [])]);
  return images;
}

/**
 * @param {ImageFileInfo} file
 * @param {string} value
 * @param {ThemeImage['group']} group
 * @param {string} folder
 * @returns {ThemeImage}
 */
function toImage(file, value, group, folder) {
  return {
    value,
    group,
    folder,
    size: file.size,
    width: file.width,
    height: file.height,
    uses: [],
    unusedTextures: [],
    duplicateOf: null,
  };
}

/**
 * Renseigne `duplicateOf` des images du thème.
 * @param {ThemeImage[]} images
 * @param {ImageFileInfo[]} files  Fichier de chaque image, même ordre.
 */
function markDuplicates(images, files) {
  /** @type {Map<string, ThemeImage[]>} */
  const ownByHash = new Map();
  /** @type {Map<string, ThemeImage>} */
  const baseByHash = new Map();
  images.forEach((image, index) => {
    const { hash } = files[index];
    if (hash === '') return; // fichier illisible : contenu inconnu
    if (image.group === 'base') {
      if (!baseByHash.has(hash)) baseByHash.set(hash, image);
      return;
    }
    ownByHash.set(hash, [...(ownByHash.get(hash) ?? []), image]);
  });
  for (const [hash, copies] of ownByHash) {
    if (copies.length === 1) {
      copies[0].duplicateOf = baseByHash.get(hash)?.value ?? null;
      continue;
    }
    const sorted = [...copies].sort(
      (a, b) =>
        Number(a.uses.length === 0) - Number(b.uses.length === 0) ||
        a.value.localeCompare(b.value, 'en'),
    );
    for (const copy of sorted.slice(1)) copy.duplicateOf = sorted[0].value;
  }
}

/**
 * @typedef {object} BorrowedImage
 * @property {string} skin
 * @property {string} texture
 * @property {string} value  Chemin tel qu'écrit dans le skin (« ../Deluxe/x.png »).
 * @property {string} folder  Dossier du thème d'origine, tel qu'écrit.
 * @property {string} file  Nom du fichier.
 * @property {TextureUse[]} uses  Écrans et sections qui demandent la texture (vide : aucun).
 */

/** « ../<dossier>/<fichier> », barres droites ou inverses. */
const OTHER_FOLDER = /^\.\.[\\/]([^\\/]+)[\\/](.+)$/;

/**
 * Lignes [Textures] des skins du thème qui prennent une image dans un autre thème que le
 * sien et que son BaseTheme : le thème n'est plus autonome (première valeur d'une clé
 * répétée, comme le jeu).
 * @param {object} options
 * @param {string} options.ownFolder
 * @param {string} options.baseFolder  '' : aucun BaseTheme.
 * @param {{ name: string, skin: import('./skinFile.js').SkinFile }[]} options.skins
 * @param {Map<string, TextureUse[]>} options.uses
 * @returns {BorrowedImage[]}
 */
export function borrowedImages({ ownFolder, baseFolder, skins, uses }) {
  const own = new Set([ownFolder.toLowerCase(), baseFolder.toLowerCase()].filter(Boolean));
  /** @type {BorrowedImage[]} */
  const found = [];
  for (const { name: skinName, skin } of skins) {
    const seen = new Set();
    for (const { name: texture } of skin.textures) {
      if (seen.has(texture)) continue;
      seen.add(texture);
      const value = textureFile(skin, texture) ?? '';
      const match = OTHER_FOLDER.exec(value);
      // « ../../… » sort du dossier des thèmes : ce n'est pas un autre thème.
      if (!match || match[1] === '.' || match[1] === '..') continue;
      if (own.has(match[1].toLowerCase())) continue;
      const file = match[2].split(/[\\/]/).pop() ?? match[2];
      found.push({
        skin: skinName,
        texture,
        value,
        folder: match[1],
        file,
        uses: uses.get(texture) ?? [],
      });
    }
  }
  return found;
}
