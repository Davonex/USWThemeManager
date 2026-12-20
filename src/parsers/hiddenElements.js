// @ts-check
/**
 * Éléments masqués d'un écran : images fixes et textes désactivés (`Enabled = 0`), boutons
 * cachés (`Visible = 0`). Le jeu ne les dessine pas ; l'éditeur les montre à part (« Montrer
 * les éléments masqués »), pour pouvoir les sélectionner et les réafficher.
 *
 * Méthode : l'écran est construit une seconde fois en faisant comme si rien n'était masqué ;
 * les éléments modifiables qui n'apparaissent que dans cette seconde scène sont les masqués.
 * Masquer n'efface jamais une section : la numérotation (`Static3`, `Static4`…) continue
 * après une section désactivée, et une section effacée reviendrait depuis le BaseTheme.
 * @module parsers/hiddenElements
 */

/**
 * Résolveur qui voit les sections désactivées (`Enabled = 0`) comme actives.
 * @param {import('./sectionResolver.js').SectionResolver} resolver
 * @returns {import('./sectionResolver.js').SectionResolver}
 */
export function revealingResolver(resolver) {
  return {
    ...resolver,
    sectionState(name) {
      const state = resolver.sectionState(name);
      return { ...state, isEnabled: state.exists };
    },
  };
}

/**
 * Section modifiable d'une primitive (image d'un bouton ou image fixe, texte du thème).
 * @param {import('./drawList.js').Primitive} primitive
 * @returns {string | null}
 */
function sectionOf(primitive) {
  if (primitive.kind === 'image') return primitive.editable?.section ?? null;
  if (primitive.kind === 'text') return primitive.section;
  return null;
}

/**
 * Primitives des éléments masqués, marquées `hidden` : celles de `revealed` (scène construite
 * sans rien masquer) dont la section n'est pas dessinée dans `shown` (scène du jeu).
 * @param {import('./drawList.js').Primitive[]} shown
 * @param {import('./drawList.js').Primitive[]} revealed
 * @returns {import('./drawList.js').Primitive[]}
 */
export function hiddenPrimitives(shown, revealed) {
  const drawn = new Set(shown.flatMap((primitive) => sectionOf(primitive)?.toLowerCase() ?? []));
  return revealed.flatMap((primitive) => {
    const section = sectionOf(primitive);
    return section && !drawn.has(section.toLowerCase()) ? [{ ...primitive, hidden: true }] : [];
  });
}
