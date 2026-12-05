// @ts-check
/**
 * Prépare dans un dossier temporaire la configuration réelle de Davo :
 * - un dossier « usdx » (comme le jeu installé) avec themes/Modern.ini + Modern/ ;
 * - un dossier « travail » (THEMES_DIR) avec NouvelAn.ini + NouvelAn/, dont le skin
 *   utilise des images « ../Modern/… » qui ne sont que dans le jeu.
 */
import { cp, mkdtemp, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const FIXTURES = fileURLToPath(new URL('../fixtures/themes/', import.meta.url));

/**
 * @returns {Promise<{ usdxDir: string, usdxThemes: string, workDir: string,
 *   write: (relativePath: string, text: string) => Promise<void>, cleanup: () => Promise<void> }>}
 */
export async function createThemeDirs() {
  const root = await mkdtemp(path.join(os.tmpdir(), 'uswtm-'));
  const usdxDir = path.join(root, 'usdx');
  const usdxThemes = path.join(usdxDir, 'themes');
  const workDir = path.join(root, 'travail');
  await cp(path.join(FIXTURES, 'Modern.ini'), path.join(usdxThemes, 'Modern.ini'));
  await cp(path.join(FIXTURES, 'Modern'), path.join(usdxThemes, 'Modern'), { recursive: true });
  await cp(path.join(FIXTURES, 'NouvelAn.ini'), path.join(workDir, 'NouvelAn.ini'));
  await cp(path.join(FIXTURES, 'NouvelAn'), path.join(workDir, 'NouvelAn'), { recursive: true });
  await cp(path.join(FIXTURES, '..', 'languages'), path.join(usdxDir, 'languages'), {
    recursive: true,
  });
  await writeFile(path.join(root, 'secret.txt'), 'hors des dossiers de thèmes');
  return {
    usdxDir,
    usdxThemes,
    workDir,
    write: (relativePath, text) => writeFile(path.join(workDir, relativePath), text),
    cleanup: () => rm(root, { recursive: true, force: true }),
  };
}
