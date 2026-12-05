// @ts-check
/**
 * Démarre l'application sur un port libre, pour les tests de bout en bout.
 */
import { createApp } from '../../src/app.js';
import { loadConfig } from '../../src/config/index.js';

/**
 * @param {NodeJS.ProcessEnv} [env]
 * @returns {Promise<{ baseUrl: string, close: () => Promise<unknown> }>}
 */
export async function startApp(env = {}) {
  const server = createApp(loadConfig(env)).listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  const { port } = /** @type {import('node:net').AddressInfo} */ (server.address());
  return {
    baseUrl: `http://127.0.0.1:${port}`,
    close: () => new Promise((resolve) => server.close(resolve)),
  };
}
