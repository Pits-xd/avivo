// Control de pantallas desde Avivo: aviso cuando el proyector está duplicando la pantalla del operador y cambio de
// modo. Windows: DisplaySwitch (extender, duplicar, solo el PC, solo el proyector). Mac: duplicar o extender con
// CoreGraphics por osascript (los dos vienen con el sistema: no se instala nada). Corre dentro del proceso principal
// de Electron (llega por la actualización automática, sin instalador nuevo). Solo desde esta compu: desde el celular
// o la red no se cambia el modo de las pantallas.
import { execFile } from 'node:child_process';
import { join } from 'node:path';
import { isLocal, type RouteModule } from './server';
import { MODE_NUMBER, isDuplicating, modesFor, parseActiveMonitors, parseMacDisplays, type DisplayMode, type MacDisplays } from '../shared/monitors';

type Electron = typeof import('electron');
function electron(): Electron | null {
  if (!process.versions?.electron) return null;
  try { return typeof require === 'function' ? require('electron') : null; } catch { return null; }
}
const screens = () => { try { return electron()?.screen.getAllDisplays().length ?? 0; } catch { return 0; } };
const platformModes = () => (electron() ? modesFor(process.platform) : []);

const run = (file: string, args: string[], timeout = 8000) => new Promise<string>(res => {
  execFile(file, args, { timeout, windowsHide: true, maxBuffer: 4 * 1024 * 1024 }, (_e, out) => res(String(out ?? '')));
});

async function macDisplays(): Promise<MacDisplays | null> {
  return parseMacDisplays(await run('/usr/sbin/system_profiler', ['SPDisplaysDataType', '-json'], 10_000));
}

// Monitores encendidos según el sistema (al duplicar, Electron ve una sola pantalla, pero los dos están encendidos).
let cache: { at: number; n: number | null } | null = null;
async function activeMonitors(force = false): Promise<number | null> {
  if (!force && cache && Date.now() - cache.at < 8000) return cache.n;
  let n: number | null = null;
  if (process.platform === 'win32') {
    n = parseActiveMonitors(await run('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command',
      '(Get-CimInstance -Namespace root\\wmi -ClassName WmiMonitorBasicDisplayParams -ErrorAction SilentlyContinue | Where-Object Active).Count']));
  } else if (process.platform === 'darwin') {
    n = (await macDisplays())?.ids.length ?? null;
  }
  cache = { at: Date.now(), n };
  return n;
}

export async function displayStatus(force = false) {
  const modes = platformModes();
  const supported = modes.length > 0;
  const n = screens();
  const active = supported ? await activeMonitors(force) : null;
  return { supported, modes, screens: n, active, duplicating: supported && isDuplicating(n, active) };
}

const wait = (ms: number) => new Promise(r => setTimeout(r, ms));
/** Espera a que el sistema termine de cambiar (la cantidad de pantallas cambia o pasa el tiempo). */
async function settle(before: number, ms = 5000) {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) { await wait(250); if (screens() !== before) { await wait(600); return true; } }
  return false;
}

async function setModeWindows(mode: DisplayMode) {
  const exe = join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'DisplaySwitch.exe');
  const before = screens();
  // Extender deja más de una pantalla; duplicar o "solo uno", una. Si ya estaba así no hay cambio que esperar.
  const done = () => (mode === 'extend' ? screens() > 1 : screens() === 1);
  const already = done();
  await run(exe, [`/${mode}`], 4000);
  if (already) { await wait(800); return; }
  if (await settle(before) || done()) return;
  // Algunas versiones de Windows 11 solo aceptan el número del modo.
  await run(exe, [MODE_NUMBER[mode]], 4000);
  await settle(before);
}

/**
 * Mac: cada pantalla que no es la principal se duplica de la principal (clone) o se suelta (extend), en una sola
 * configuración de CoreGraphics. Los ids de system_profiler son los mismos que usa CoreGraphics.
 */
export function macMirrorScript(mainId: number, others: number[], mirror: boolean): string {
  const master = mirror ? mainId : 0; // 0 = kCGNullDirectDisplay: deja de duplicar
  return [
    "ObjC.import('CoreGraphics');",
    'var cfg = Ref();',
    'if ($.CGBeginDisplayConfiguration(cfg) !== 0) throw new Error("begin");',
    ...others.map(id => `$.CGConfigureDisplayMirrorOfDisplay(cfg[0], ${id}, ${master});`),
    '$.CGCompleteDisplayConfiguration(cfg[0], 2);', // kCGConfigurePermanently: queda así después de reiniciar
    "'ok';",
  ].join('\n');
}

async function setModeMac(mode: DisplayMode) {
  if (mode !== 'extend' && mode !== 'clone') return;
  const d = await macDisplays();
  if (!d || d.mainId === null) return;
  const others = d.ids.filter(id => id !== d.mainId);
  if (!others.length) return;
  const before = screens();
  await run('/usr/bin/osascript', ['-l', 'JavaScript', '-e', macMirrorScript(d.mainId, others, mode === 'clone')], 8000);
  await settle(before);
}

export const displayRoutes: RouteModule = app => {
  app.get('/api/displays/status', async (q, res) => {
    if (!isLocal(q.socket.remoteAddress)) { res.status(403).json({ error: 'local' }); return; }
    res.json(await displayStatus(q.query.force === '1'));
  });
  app.post('/api/displays/mode', async (q, res) => {
    if (!isLocal(q.socket.remoteAddress)) { res.status(403).json({ error: 'local' }); return; }
    const mode = String(q.body?.mode ?? '') as DisplayMode;
    if (!(['extend', 'clone', 'internal', 'external'] as string[]).includes(mode)) { res.status(400).json({ error: 'mode' }); return; }
    if (!platformModes().includes(mode)) { res.json({ ok: false, supported: false }); return; }
    if (process.platform === 'win32') await setModeWindows(mode); else await setModeMac(mode);
    cache = null;
    res.json({ ok: true, ...(await displayStatus(true)) });
  });
};
