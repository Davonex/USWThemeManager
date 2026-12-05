# USWThemeManager — consignes pour Claude

Outil web local (Node.js + Express 5 + Bootstrap 5) pour **prévisualiser un thème UltraStar
Deluxe (USDX)** en image fixe : écrans Chargement, Menu principal et Options, en 1024×768.
Plan de développement : @PLAN.md

- Utilisateur : Davo (Didier MATHIEU). **Réponds et commente le code en français.**
- Projet **séparé** d'UltraStarWebManager : le socle (config, sécurité, i18n) en est une
  copie, il n'y a aucun code partagé entre les deux projets.
- L'interface est **multilingue, anglais par défaut** (puis langue du navigateur si disponible,
  modifiable dans l'interface). Langues : `en`, `fr`. Aucun texte d'interface en dur : toujours
  une clé dans `public/locales/*.json` (voir normes, section i18n).
- Il connaît bien JS, Bootstrap et Express. Il veut un code **lisible avant tout**, avec un
  minimum de dépendances. Explique brièvement tes choix quand ils ne sont pas évidents.
- Cible d'exécution : **PC Windows**, Node ≥ 22.9. Chemins Windows possibles dans `.env`.

## Commandes

| Commande           | Rôle                                  |
| ------------------ | ------------------------------------- |
| `npm run dev`      | Serveur avec rechargement automatique |
| `npm test`         | Tests (`node:test`)                   |
| `npm run lint`     | Biome : lint + format (vérification)  |
| `npm run lint:fix` | Biome : corrections automatiques      |

**Une tâche n'est terminée que si `npm run lint` et `npm test` passent.** Lance-les avant de
conclure et signale tout échec plutôt que de le masquer.

## Architecture (à respecter)

```
src/server.js      démarrage uniquement
src/app.js         construction Express (testable sans écoute réseau)
src/config/        lecture/validation du .env — seul endroit qui lit process.env
src/routes/        URL → contrôleur, aucune logique
src/controllers/   lit la requête, valide, appelle un service, répond (JSON)
src/services/      logique métier, accès disque (thèmes, images, polices)
src/parsers/       formats USDX (INI, thèmes, skins, langues) — FONCTIONS PURES, jamais d'accès disque
src/utils/         petits utilitaires génériques
public/            frontend : HTML + Bootstrap + modules ES natifs, SANS build
public/locales/    traductions (en.json = référence, fr.json)
test/              miroir de src/ ; test/fixtures/ = extraits de fichiers USDX
```

Sens des dépendances : routes → controllers → services → parsers/utils. Jamais l'inverse.

**Principe de l'aperçu** : le serveur transforme un écran en **scène JSON** (éléments déjà
résolus : position, taille, Z, image, couleur RVB, texte traduit, reflet) ; le navigateur ne
fait que la dessiner dans un `<canvas>`. Toute la logique USDX vit dans `src/parsers/`.

Référence : le code source d'USDX (<https://github.com/UltraStar-Deluxe/USDX>), notamment
`src/base/UThemes.pas` (thèmes, couleurs, héritage), `src/base/USkins.pas` (skins),
`src/menu/UMenu*.pas` (dessin des éléments) et `src/screens/UScreen*.pas` (écrans).
Écran virtuel USDX : **800×600** ; aperçu : **1024×768** (× 1,28).

## Règles impératives

1. **Lecture seule** : ne jamais modifier, déplacer ou supprimer un fichier de `USDX_DIR` ni
   de `THEMES_DIR`, pendant le développement comme pendant les tests. Les tests utilisent
   uniquement `test/fixtures/` ou un dossier temporaire (`fs.mkdtemp`).
2. Un thème, un skin ou une langue illisible ou incomplet produit un **avertissement** affiché
   avec l'aperçu ; il ne fait jamais planter le serveur.
3. Tout chemin reçu du navigateur (thème, skin, nom de texture, police) est résolu puis
   **vérifié comme étant à l'intérieur** d'un dossier autorisé (`resolveInside`) avant tout
   accès disque.
4. **Pas de nouvelle dépendance npm sans le demander** à l'utilisateur, en justifiant le besoin.
   Préférer les modules intégrés de Node (`node:fs/promises`, `node:path`, `node:test`…).
5. Pas de framework frontend (React, Vue, Angular…) ni d'étape de build.
6. Ne lis pas et n'affiche pas le contenu de `.env`.
7. v1 sans authentification : le serveur refuse de démarrer si `HOST` n'est pas une adresse
   locale. Les appels du navigateur passent **toujours** par `public/js/api.js`.
8. **CSP stricte** : aucun script ni style en ligne dans le HTML (pas de `<script>…</script>`,
   pas d'attribut `style=` ni `onclick=`), aucun fichier chargé depuis un autre domaine (CDN).
   Les styles dynamiques passent par `element.style` ou des classes.

## Normes de code

Détail complet : @.claude/coding-standards.md

## Façon de travailler

- Avancer **par petites étapes** vérifiables (voir les étapes de PLAN.md) ; proposer un plan
  court avant une modification touchant plusieurs couches.
- Tout nouveau parser, service ou utilitaire arrive **avec ses tests**.
- Ne pas réécrire du code existant qui n'est pas concerné par la demande.
- Commits au format _Conventional Commits_ (`feat:`, `fix:`, `refactor:`, `test:`, `docs:`,
  `chore:`), message en français. Ne jamais `git push` sans accord explicite.
