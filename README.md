# USWThemeManager

Prévisualisation des thèmes **UltraStar Deluxe** dans le navigateur, sans lancer le jeu :
écrans Chargement, Menu principal et Options, en 1024×768.

## Installation

```bash
npm install
copy .env.example .env   # puis adapter USDX_DIR et THEMES_DIR
npm run dev
```

Ouvrir <http://127.0.0.1:3001>.

L'outil ne fait que **lire** les fichiers d'USDX et du dossier de travail des thèmes.

## Développement

| Commande       | Rôle                                  |
| -------------- | ------------------------------------- |
| `npm run dev`  | Serveur avec rechargement automatique |
| `npm test`     | Tests                                 |
| `npm run lint` | Vérification du code (Biome)          |

Plan et étapes : [PLAN.md](PLAN.md).
