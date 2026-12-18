// Bloqueo de anuncios en la app de escritorio (YouTube del panel de música y del telão). Usa el motor de Ghostery
// (@ghostery/adblocker-electron, MPL-2.0) en la sesión de Electron. Llega por la actualización automática: el
// servidor corre dentro del proceso principal de Electron. En el navegador (npm start) no hace nada.

import { existsSync, statSync } from 'node:fs';
import { readFile, rm, writeFile } from 'node:fs/promises';
import { withTimeout } from '../shared/withTimeout';
import { AVIVO_EXCEPTIONS } from './adblockRules';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { RouteModule } from './server';

type Blocker = { enableBlockingInSession(s: unknown): unknown; disableBlockingInSession(s: unknown): void };
let blocker: Blocker | null = null;
let enabled = false;
let busy: Promise<void> = Promise.resolve();

/** Dónde quedó el preload del bloqueador: junto al servidor (build OTA) o en node_modules (npm run electron:dev). */
function preloadPath(): string | null {
  try {
    const here = dirname(fileURLToPath(import.meta.url));
    const local = join(here, 'adblock-preload.cjs');
    if (existsSync(local)) return local;
  } catch { /* sin import.meta.url */ }
  try { return typeof require === 'function' ? require.resolve('@ghostery/adblocker-electron-preload') : null; } catch { return null; }
}

/** Prende o apaga el bloqueo en la sesión principal de Electron. `dataDir`: caché de la lista de filtros. */
export function enableAdblock(on: boolean, dataDir: string): Promise<void> {
  busy = busy.then(() => apply(on, dataDir)).catch(err => console.warn('[adblock]', err instanceof Error ? err.message : err));
  return busy;
}

async function apply(on: boolean, dataDir: string) {
  if (!process.versions?.electron || on === enabled) return;
  let electron: typeof import('electron') | null = null;
  try { electron = typeof require === 'function' ? require('electron') : null; } catch { return; }
  const ses = electron?.session?.defaultSession;
  if (!ses) return;
  if (!on) { if (blocker) blocker.disableBlockingInSession(ses); enabled = false; return; }
  if (!blocker) {
    // Sin registerPreloadScript (Electron viejo) no hay filtros cosméticos: queda solo el bloqueo de red.
    const pre = typeof (ses as { registerPreloadScript?: unknown }).registerPreloadScript === 'function' ? preloadPath() : null;
    (globalThis as { __avivoAdblockPreload?: string }).__avivoAdblockPreload = pre ?? '';
    const { ElectronBlocker } = await import('@ghostery/adblocker-electron');
    const cache = join(dataDir, 'adblock-engine.bin');
    const caching = { path: cache, read: (p: string) => readFile(p), write: (p: string, buf: Uint8Array) => writeFile(p, buf) };
    const load = () => withTimeout(ElectronBlocker.fromPrebuiltAdsAndTracking(fetch, caching), 30_000);
    // Caché dañada (o vieja de más de 7 días): se borra y se vuelve a bajar.
    let b: Awaited<ReturnType<typeof load>>;
    try {
      if (existsSync(cache) && Date.now() - statSync(cache).mtimeMs > 7 * 864e5) await rm(cache, { force: true });
      b = await load();
    } catch { await rm(cache, { force: true }); b = await load(); }
    const cfg = b.config as { loadCosmeticFilters: boolean; enableMutationObserver: boolean };
    if (!pre) cfg.loadCosmeticFilters = false;
    // Sin observar cada cambio del DOM: gasta CPU en compus débiles; las reglas de YouTube siguen funcionando.
    cfg.enableMutationObserver = false;
    // Las ventanas y archivos del propio Avivo no se tocan.
    b.updateFromDiff({ added: AVIVO_EXCEPTIONS });
    blocker = b as unknown as Blocker;
  }
  try { blocker.enableBlockingInSession(ses); }
  catch (e) { try { blocker.disableBlockingInSession(ses); } catch { /* no quedó activo */ } throw e; }
  enabled = true;
  console.log('[adblock] anúncios bloqueados');
}

export const adblockRoutes: RouteModule = (_app, { store, opts }) => {
  void enableAdblock((store.getSettings() as { adblock?: boolean }).adblock !== false, opts.root);
};
