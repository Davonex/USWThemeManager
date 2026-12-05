// @ts-check
/**
 * Point d'entrée : charge la configuration puis démarre le serveur HTTP.
 * @module server
 */
import { createApp } from './app.js';
import { loadConfig } from './config/index.js';

const config = loadConfig();

if (config.themeDirs.length === 0) {
  console.warn('Neither USDX_DIR nor THEMES_DIR is set: copy .env.example to .env');
}

const app = createApp(config);

const server = app.listen(config.port, config.host, () => {
  console.info(`USWThemeManager listening on http://${config.host}:${config.port}`);
  for (const dir of config.themeDirs) console.info(`  Themes: ${dir}`);
});

/** Arrêt propre (Ctrl+C). */
function shutdown() {
  console.info('Shutting down…');
  server.close(() => process.exit(0));
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
