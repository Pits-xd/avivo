// Salidas NDI propias (además de las 4 fijas): cada una manda un LINK de red por NDI (con sus filtros y su tema).
// Corre dentro de la app de escritorio, desde el servidor que llega por la actualización automática: usa la ventana
// de Electron y la librería NDI que ya trae la app instalada. En el navegador (npm start) no hace nada.
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { existsSync, readFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { registerUpgrade, type RouteModule } from './server';
import { WebSocketServer } from 'ws';
import type { Store } from './store';
import { parseNdiOutput, uniqueNames, type NdiOutput } from '../shared/ndiOutput';

export interface NdiOutputStatus { id: string; on: boolean; sourceName?: string; connections: number; error?: string;
  /** Sonido: 'ok' = está saliendo; 'idle' = la página no manda (nada sonando); 'error' = NDI no lo aceptó; 'nopreload' = la app instalada no deja. */
  audio?: 'ok' | 'idle' | 'error' | 'nopreload'; audioError?: string }

export function parseOutputs(v: unknown): NdiOutput[] {
  return Array.isArray(v) ? uniqueNames(v.slice(0, 8).filter(o => o && typeof o === 'object').map((o, i) => parseNdiOutput(o, i))) : [];
}

type Electron = typeof import('electron');
let electron: Electron | null | undefined;
function getElectron(): Electron | null {
  if (electron !== undefined) return electron;
  try { electron = process.versions?.electron && typeof require === 'function' ? require('electron') as Electron : null; } catch { electron = null; }
  return electron ?? null;
}

let lib: any | null | undefined;
let libError = '';
/** La librería NDI de la app instalada (no viaja en la actualización: se carga desde la carpeta de la app). */
function grandiose(): any | null {
  if (lib !== undefined) return lib;
  const e = getElectron();
  if (!e) { lib = null; libError = 'Só no app de desktop'; return lib; }
  try {
    const req = createRequire(join(e.app.getAppPath(), 'package.json'));
    const m = req('@stagetimerio/grandiose');
    lib = m.send ? m : m.default;
  } catch (err: any) { lib = null; libError = `NDI não disponível neste computador: ${err?.message ?? err}`; }
  return lib;
}

interface Running { cfg: NdiOutput; win: Electron.BrowserWindow; sender: any; timer: NodeJS.Timeout | null; last: Buffer | null; size: { w: number; h: number }; sending: boolean; error?: string; audioError?: boolean;
  /** Último cuadro pintado (sin copiar todavía) y si cambió desde el último envío. */
  img: Electron.NativeImage | null; dirty: boolean; sentAt: number;
  /** Último bloque de sonido que llegó de la página y se mandó (para mostrar si el sonido está saliendo). */
  audioAt?: number; audioMsg?: string }
const running = new Map<string, Running>();

/**
 * Sonido de las salidas propias: la página junta el audio de sus videos (ndiAudio.ts) y lo manda por el preload que
 * ya trae la app instalada (dist/electron/ndiPreload.cjs). Antes estas ventanas no tenían preload: salían mudas por NDI.
 */
let audioHooked = false;
let preloadOk = true;
function preloadPath(e: Electron): string | undefined {
  const p = join(e.app.getAppPath(), 'dist', 'electron', 'ndiPreload.cjs');
  preloadOk = existsSync(p);
  return preloadOk ? p : undefined;
}
function hookAudio(e: Electron) {
  if (audioHooked) return;
  audioHooked = true;
  e.ipcMain.on('avivo:ndiAudio', (ev, data: ArrayBuffer, sampleRate: number, channels: number, frames: number) => {
    const r = [...running.values()].find(x => !x.win.isDestroyed() && x.win.webContents.id === ev.sender.id);
    if (r) sendAudio(r, data, sampleRate, channels, frames); // si no, no es de una salida propia (las fijas tienen su propio receptor)
  });
}

/**
 * Camino que no depende de la app instalada: la página manda el sonido por un WebSocket a este servidor
 * (ws://localhost/ndi-audio?id=<salida>). Los instaladores viejos no traen el preload de sonido y el NDI salía mudo.
 * Primero llega un texto {"sr":48000,"ch":2}; después, bloques Float32 con los canales uno tras otro.
 */
function hookAudioSocket() {
  const wss = new WebSocketServer({ noServer: true });
  registerUpgrade('/ndi-audio', (req, socket, head) => {
    const ip = req.socket.remoteAddress ?? '';
    if (!/^(127\.0\.0\.1|::1|::ffff:127\.0\.0\.1)$/.test(ip)) return socket.destroy(); // solo las ventanas de esta compu
    const id = new URL(req.url ?? '/', 'http://x').searchParams.get('id') ?? '';
    wss.handleUpgrade(req, socket, head, ws => {
      let sr = 48000, ch = 2;
      ws.on('message', (msg: Buffer, isBinary: boolean) => {
        if (!isBinary) { try { const j = JSON.parse(String(msg)); sr = +j.sr || sr; ch = +j.ch || ch; } catch { /* no es JSON */ } return; }
        const r = running.get(id);
        if (!r || r.win.isDestroyed()) return;
        const frames = Math.floor(msg.byteLength / 4 / ch);
        if (frames > 0) sendAudio(r, msg, sr, ch, frames);
      });
    });
  });
}

function sendAudio(r: Running, data: ArrayBuffer | Buffer, sampleRate: number, channels: number, frames: number) {
    if (!lib) return;
    const K = lib as Record<string, number>;
    if (receivers(r.sender) === 0) return; // nadie la mira: no se manda (y no se muestra como "saliendo")
    r.audioAt = Date.now();
    try {
      r.sender.audio({ sampleRate, noChannels: channels, noSamples: frames, channelStrideBytes: frames * 4, fourCC: K.FOURCC_FLTp ?? 1884572742, data: Buffer.isBuffer(data) ? data : Buffer.from(data) })
        .then(() => { r.audioError = false; r.audioMsg = undefined; })
        .catch((err: any) => { r.audioError = true; r.audioMsg = String(err?.message ?? err); });
    } catch (err: any) { r.audioError = true; r.audioMsg = String(err?.message ?? err); }
}

async function stop(id: string) {
  const r = running.get(id);
  if (!r) return;
  running.delete(id);
  if (r.timer) clearInterval(r.timer);
  if (!r.win.isDestroyed()) r.win.destroy();
  try { await r.sender.destroy(); } catch { /* ya cerrado */ }
}

async function start(cfg: NdiOutput, port: number): Promise<void> {
  await stop(cfg.id);
  const e = getElectron(), g = grandiose();
  if (!e || !g) return;
  let sender: any;
  try { sender = await g.send({ name: cfg.name, clockVideo: false }); } catch (err: any) { libError = String(err?.message ?? err); return; }
  const win = new e.BrowserWindow({
    show: false, width: cfg.width, height: cfg.height, useContentSize: true, frame: false, enableLargerThanScreen: true,
    transparent: cfg.alpha, backgroundColor: cfg.alpha ? '#00000000' : '#000000',
    webPreferences: { offscreen: true, backgroundThrottling: false, autoplayPolicy: 'no-user-gesture-required', preload: preloadPath(e) },
  });
  hookAudio(e);
  // Windows achica las ventanas al tamaño de la pantalla: se fuerza la resolución elegida.
  win.setContentSize(cfg.width, cfg.height);
  win.webContents.setFrameRate(cfg.fps);
  win.webContents.setAudioMuted(true);
  const r: Running = { cfg, win, sender, timer: null, last: null, size: { w: cfg.width, h: cfg.height }, sending: false, img: null, dirty: false, sentAt: 0 };
  // Pintar solo guarda la imagen: copiarla (8 MB a 1080p) se hace al enviar, y solo si cambió.
  win.webContents.on('paint', (_ev, _dirty, image) => { r.img = image; r.dirty = true; });
  const K = g as Record<string, number>;
  // Ahorro grande en compus débiles: antes se copiaba, comprimía y mandaba el cuadro a la velocidad elegida
  // (hasta 60 por segundo) aunque la pantalla no cambiara (una letra quieta). Ahora va solo lo nuevo; quieto, se
  // repite el último cada KEEP_MS para que el OBS sepa que la fuente sigue viva. Con video se manda cada cuadro.
  const KEEP_MS = 1000;
  r.timer = setInterval(async () => {
    if (r.sending) return;
    const now = Date.now();
    if (r.dirty && r.img) {
      const sz = r.img.getSize();
      r.size = { w: sz.width, h: sz.height };
      r.last = r.img.toBitmap();
      r.dirty = false;
    } else if (!r.last || now - r.sentAt < KEEP_MS) return;
    r.sending = true;
    r.sentAt = now;
    try {
      await sender.video({
        xres: r.size.w, yres: r.size.h, frameRateN: cfg.fps * 1000, frameRateD: 1000,
        fourCC: cfg.alpha ? K.FOURCC_BGRA : K.FOURCC_BGRX, pictureAspectRatio: r.size.w / r.size.h,
        frameFormatType: K.FORMAT_TYPE_PROGRESSIVE, lineStrideBytes: r.size.w * 4, data: r.last,
      });
      r.error = undefined;
    } catch (err: any) { r.error = String(err?.message ?? err); }
    finally { r.sending = false; }
  }, Math.round(1000 / cfg.fps));
  // Salida armada en el editor: /ndi/<id>. Las viejas (solo un link) siguen mostrando su link.
  win.loadURL(cfg.content === 'link'
    ? `http://localhost:${port}/l/${encodeURIComponent(cfg.slug)}?ndi=1${cfg.alpha ? '&alpha=1' : ''}`
    : `http://localhost:${port}/ndi/${encodeURIComponent(cfg.id)}?ndi=1`);
  running.set(cfg.id, r);
}

function statusOf(o: NdiOutput): NdiOutputStatus {
  const r = running.get(o.id);
  if (!r) return { id: o.id, on: false, connections: 0, ...(o.on && libError ? { error: libError } : {}) };
  let connections = 0, sourceName: string | undefined;
  try { connections = r.sender.connections(); sourceName = r.sender.sourcename(); } catch { /* sin datos */ }
  const audio = !o.sound ? undefined : r.audioError ? 'error' : r.audioAt && Date.now() - r.audioAt < 3000 ? 'ok' : 'idle';
  return { id: o.id, on: true, sourceName, connections, error: r.error, audio, audioError: r.audioMsg };
}

/** Prende las que están encendidas y apaga las demás (o las que cambiaron, se reinician). */
async function apply(list: NdiOutput[], port: number) {
  for (const id of [...running.keys()]) if (!list.some(o => o.id === id && o.on)) await stop(id);
  for (const o of list) {
    if (!o.on) continue;
    const r = running.get(o.id);
    // Tema, fondo, área y filtros los lee la página en vivo: solo esto obliga a recrear la fuente NDI.
    const key = (c: NdiOutput) => JSON.stringify([c.name, c.width, c.height, c.fps, c.alpha, c.content === 'link' ? c.slug : '', c.content === 'link']);
    if (r && key(r.cfg) === key(o)) { r.cfg = o; continue; }
    await start(o, port);
  }
}

const listOf = (store: Store) => parseOutputs(store.app().ndiOutputs);

/**
 * Las 4 salidas NDI fijas (Proyector, Escenario, Texto, Live Stream) viven en el instalador (electron/ndi.ts), que no
 * se actualiza solo, y mandan el último cuadro 30–60 veces por segundo aunque nada cambie: cada envío se comprime en
 * el procesador (y el OBS lo descomprime). Esa parte comparte con esta la misma librería NDI ya cargada, así que aquí
 * se envuelve `send`: si llega OTRA VEZ el mismo cuadro (el mismo Buffer) antes de KEEP_MS, no se manda.
 * Con video o algo que se mueve cada cuadro es nuevo y pasa todo igual que antes.
 */
/** Cuántos receptores tiene una fuente NDI. Si no se puede saber, se asume que hay (se manda como antes). */
export function receivers(sender: { connections?: () => unknown }): number {
  try { const n = Number(sender.connections?.()); return Number.isFinite(n) ? n : 1; } catch { return 1; }
}
/** Al conectarse un receptor, cuánto se espera un cuadro nuevo antes de mandar el que quedó guardado. */
const STALE_MS = 1500;
/** Fuentes NDI vivas por nombre (las fijas del instalador y las propias): para saber si alguien las está mirando. */
const sendersByName = new Map<string, Set<any>>();

/** Nombres de las 4 salidas fijas (los mismos que electron/ndi.ts NDI_DEFAULTS; el usuario puede cambiarlos). */
const FIXED_NAMES: Record<string, string> = { proyector: 'Avivo Proyector', escenario: 'Avivo Escenario', obs: 'Avivo Texto (alfa)', livestream: 'Avivo Live Stream' };
let fixedCfg: { at: number; v: Record<string, { name?: unknown }> } = { at: 0, v: {} };
function fixedName(e: Electron, kind: string): string {
  const now = Date.now();
  if (now - fixedCfg.at > 5000) {
    let v: Record<string, { name?: unknown }> = {};
    try { v = JSON.parse(readFileSync(join(e.app.getPath('userData'), 'ndi.json'), 'utf8')) ?? {}; } catch { /* primera vez */ }
    fixedCfg = { at: now, v };
  }
  const n = fixedCfg.v[kind]?.name;
  return typeof n === 'string' && n ? n : FIXED_NAMES[kind];
}

/** Pintar o no una ventana NDI. Sin pintar, Chromium no copia cada cuadro (8 MB a 1080p) para nadie. */
function setPainting(win: Electron.BrowserWindow, on: boolean) {
  const wc = win.webContents;
  if (win.isDestroyed() || wc.isDestroyed()) return;
  if (on && !wc.isPainting()) { wc.startPainting(); wc.invalidate(); }
  else if (!on && wc.isPainting()) wc.stopPainting();
}

/**
 * NDI encendido pero nadie mirándolo (OBS cerrado, sin fuente NDI): antes la ventana igual dibujaba, copiaba y
 * comprimía 30 cuadros por segundo. Ahora deja de pintar hasta que aparece un receptor (se revisa cada medio segundo).
 * Vale para las salidas propias y para las 4 fijas del instalador (se reconocen por su dirección y su nombre).
 */
let idleWatching = false;
function watchIdleNdi(e: Electron) {
  if (idleWatching) return; // un intento de puerto ocupado vuelve a armar las rutas: un solo revisor alcanza
  idleWatching = true;
  setInterval(() => {
    try {
      for (const r of running.values()) if (!r.win.isDestroyed()) setPainting(r.win, receivers(r.sender) > 0);
      for (const w of e.BrowserWindow.getAllWindows()) {
        if (w.isDestroyed() || !w.webContents.isOffscreen()) continue;
        const m = /\/(proyector|escenario|obs|livestream)\?(?:.*&)?ndi=1(?:&|$)/.exec(w.webContents.getURL());
        if (!m) continue;
        // Ante la duda se pinta (como antes): solo se apaga si hay UNA fuente con ese nombre y nadie la mira.
        const set = sendersByName.get(fixedName(e, m[1]));
        setPainting(w, set?.size === 1 ? receivers([...set][0]) > 0 : true);
      }
    } catch { /* una ventana se cerró en el medio: la próxima vuelta sigue */ }
  }, 500).unref?.();
}

/**
 * Envuelve una fuente NDI (grandiose):
 * - el mismo cuadro (el mismo Buffer) otra vez antes de KEEP_MS no se manda (pantalla quieta);
 * - sin receptores no se manda nada, ni video ni sonido;
 * - al conectarse alguien, durante STALE_MS se descarta el cuadro viejo que quedó guardado y se espera uno nuevo.
 * Con nombre, queda anotada para saber si alguien la mira (watchIdleNdi).
 */
export function wrapNdiSender(sender: any, name?: unknown, clock: () => number = Date.now) {
  const KEEP_MS = 1000;
  const video = sender.video, audio = sender.audio;
  let last: unknown = null, at = 0;
  let stale: unknown = null, wokeAt = -1;
  sender.video = function (frame: { data?: unknown }) {
    const now = clock();
    if (receivers(sender) === 0) { stale = frame?.data ?? null; wokeAt = -1; return Promise.resolve(); }
    if (stale) {
      if (wokeAt < 0) wokeAt = now;
      if (frame?.data === stale && now - wokeAt < STALE_MS) return Promise.resolve();
      stale = null;
    }
    if (frame?.data && frame.data === last && now - at < KEEP_MS) return Promise.resolve();
    last = frame?.data ?? null; at = now;
    return video.call(this, frame);
  };
  if (typeof audio === 'function') sender.audio = function (a: unknown) {
    if (receivers(sender) === 0) return Promise.resolve();
    return audio.call(this, a);
  };
  if (typeof name === 'string') {
    const set = sendersByName.get(name) ?? new Set();
    set.add(sender);
    sendersByName.set(name, set);
    const destroy = sender.destroy;
    if (typeof destroy === 'function') sender.destroy = function (...d: unknown[]) {
      set.delete(sender);
      if (!set.size && sendersByName.get(name) === set) sendersByName.delete(name);
      return destroy.apply(this, d);
    };
  }
  return sender;
}

function patchNdiSenders() {
  const e = getElectron();
  if (!e) return;
  let mod: any;
  try { mod = createRequire(join(e.app.getAppPath(), 'package.json'))('@stagetimerio/grandiose'); } catch { return; }
  if (!mod || typeof mod.send !== 'function' || mod.__avivoDedupe) return;
  const orig = mod.send;
  try {
    mod.send = async (...args: unknown[]) => {
      const sender = await orig.apply(mod, args);
      try { wrapNdiSender(sender, (args[0] as { name?: unknown } | undefined)?.name); } catch { /* objeto nativo sin cambios: queda como estaba */ }
      return sender;
    };
    mod.__avivoDedupe = true;
  } catch { /* exports de solo lectura: nada */ }
}

export const ndiOutputRoutes: RouteModule = (app, { store, opts }) => {
  patchNdiSenders();
  const el = getElectron();
  if (el) { hookAudioSocket(); watchIdleNdi(el); }
  // Este servidor es el que quedó escuchando (si el puerto estaba ocupado se prueba el siguiente): se confirma con una ficha.
  const token = randomUUID();
  app.get('/api/ndi-outputs/ping', (_q, res) => { res.json({ token }); });
  app.get('/api/ndi-outputs', (_q, res) => {
    const list = listOf(store);
    res.json({ desktop: !!getElectron(), available: !!getElectron() && !!grandiose(), error: libError || undefined, list, status: list.map(statusOf) });
  });
  app.put('/api/ndi-outputs', async (q, res) => {
    const list = parseOutputs(q.body?.list);
    store.saveApp({ ndiOutputs: list });
    if (getElectron()) await apply(list, opts.port).catch(() => {});
    res.json({ list, status: list.map(statusOf) });
  });
  if (!getElectron()) return;
  // Al arrancar la app: se prenden las que estaban encendidas (cuando el servidor ya responde en su puerto).
  setTimeout(async () => {
    try {
      const r = await fetch(`http://127.0.0.1:${opts.port}/api/ndi-outputs/ping`).then(x => x.json());
      if (r?.token !== token) return;
      await apply(listOf(store), opts.port);
    } catch { /* este intento de puerto no quedó escuchando */ }
  }, 4000);
  getElectron()?.app.on('before-quit', () => { for (const id of [...running.keys()]) void stop(id); });
};
