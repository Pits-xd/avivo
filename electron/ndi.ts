// Salidas NDI (como Holyrics): Proyector, Escenario y OBS (texto con transparencia) como fuentes NDI en la red.
// Cada salida es una ventana invisible que dibuja la pantalla a 1920×1080 (o la resolución elegida);
// sus cuadros (BGRA) se mandan por NDI con @stagetimerio/grandiose. Si NDI no está disponible, no rompe nada.
import { BrowserWindow, ipcMain, type NativeImage } from 'electron';
import { join } from 'node:path';

export type NdiKind = 'proyector' | 'escenario' | 'obs' | 'livestream';
export interface NdiConfig { on: boolean; name: string; width: number; height: number; fps: number; alpha: boolean }
export interface NdiStatus { kind: NdiKind; on: boolean; name: string; sourceName?: string; connections: number; error?: string }

export const NDI_DEFAULTS: Record<NdiKind, NdiConfig> = {
  proyector: { on: false, name: 'Avivo Proyector', width: 1920, height: 1080, fps: 30, alpha: false },
  escenario: { on: false, name: 'Avivo Escenario', width: 1920, height: 1080, fps: 30, alpha: false },
  obs: { on: false, name: 'Avivo Texto (alfa)', width: 1920, height: 1080, fps: 30, alpha: true },
  livestream: { on: false, name: 'Avivo Live Stream', width: 1920, height: 1080, fps: 30, alpha: false },
};

type Grandiose = typeof import('@stagetimerio/grandiose');
let lib: Grandiose | null | undefined;
let libError = '';
async function ndi(): Promise<Grandiose | null> {
  if (lib !== undefined) return lib;
  // Es CommonJS: al importarlo desde el bundle, las funciones quedan en .default.
  try { const m: any = await import('@stagetimerio/grandiose'); lib = (m.send ? m : m.default) as Grandiose; }
  catch (e: any) { lib = null; libError = `NDI no disponible en esta computadora: ${e?.message ?? e}`; }
  return lib;
}

interface Running { cfg: NdiConfig; win: BrowserWindow; sender: any; timer: NodeJS.Timeout; last: Buffer | null; size: { w: number; h: number }; sending: boolean; error?: string; audioError?: boolean }
const running = new Map<NdiKind, Running>();

/** Sonido que manda la página de una ventana NDI: sale por esa misma fuente NDI. */
let audioHooked = false;
function hookAudio(log: (...a: unknown[]) => void) {
  if (audioHooked) return;
  audioHooked = true;
  ipcMain.on('avivo:ndiAudio', (e, data: ArrayBuffer, sampleRate: number, channels: number, frames: number) => {
    const r = [...running.values()].find(x => !x.win.isDestroyed() && x.win.webContents.id === e.sender.id);
    if (!r || !lib) return;
    const K = lib as unknown as Record<string, number>;
    r.sender.audio({ sampleRate, noChannels: channels, noSamples: frames, channelStrideBytes: frames * 4, fourCC: K.FOURCC_FLTp ?? 1884572742, data: Buffer.from(data) })
      .catch((err: unknown) => { if (!r.audioError) { r.audioError = true; log('ndi audio', err); } });
  });
}

/** Arranca (o reinicia con la configuración nueva) una salida NDI. */
export async function startNdi(kind: NdiKind, cfg: NdiConfig, port: number, log: (...a: unknown[]) => void): Promise<NdiStatus> {
  await stopNdi(kind);
  const g = await ndi();
  if (!g) return { kind, on: false, name: cfg.name, connections: 0, error: libError };
  hookAudio(log);
  let sender: any;
  try { sender = await g.send({ name: cfg.name, clockVideo: false }); }
  catch (e: any) { return { kind, on: false, name: cfg.name, connections: 0, error: `No se pudo crear la fuente NDI: ${e?.message ?? e}` }; }

  const win = new BrowserWindow({
    show: false, width: cfg.width, height: cfg.height, useContentSize: true, frame: false,
    transparent: cfg.alpha, backgroundColor: cfg.alpha ? '#00000000' : '#000000',
    webPreferences: { offscreen: true, backgroundThrottling: false, autoplayPolicy: 'no-user-gesture-required', preload: join(__dirname, 'ndiPreload.cjs') },
  });
  win.webContents.setFrameRate(cfg.fps);
  // No suena en los parlantes de la compu: el sonido de los videos sale solo por NDI (ver src/client/outputs/ndiAudio.ts).
  win.webContents.setAudioMuted(true);
  const r: Running = { cfg, win, sender, timer: setInterval(() => {}, 1e9), last: null, size: { w: cfg.width, h: cfg.height }, sending: false };
  clearInterval(r.timer);

  // Cada vez que la pantalla cambia, Chromium entrega el cuadro dibujado. Se guarda tal cual; se pasa a bytes
  // (8 MB por cuadro en 1080p) solo al momento de mandarlo, y solo si es nuevo.
  let fresh: NativeImage | null = null;
  win.webContents.on('paint', (_e, _dirty, image: NativeImage) => { fresh = image; });
  // NDI quiere un flujo constante: se reenvía el último cuadro a la velocidad elegida aunque nada cambie.
  // Las constantes existen en tiempo de ejecución (FOURCC_*, FORMAT_TYPE_*); los tipos las declaran como const enum.
  const K = g as unknown as Record<string, number>;
  r.timer = setInterval(async () => {
    if (r.sending) return;
    if (fresh) {
      const s = fresh.getSize();
      r.size = { w: s.width, h: s.height };
      r.last = fresh.toBitmap(); // BGRA en macOS y Windows
      fresh = null;
    }
    if (!r.last) return;
    r.sending = true;
    try {
      await sender.video({
        xres: r.size.w, yres: r.size.h, frameRateN: cfg.fps * 1000, frameRateD: 1000,
        fourCC: cfg.alpha ? K.FOURCC_BGRA : K.FOURCC_BGRX, pictureAspectRatio: r.size.w / r.size.h,
        frameFormatType: K.FORMAT_TYPE_PROGRESSIVE, lineStrideBytes: r.size.w * 4, data: r.last,
      });
      r.error = undefined;
    } catch (e: any) { if (!r.error) log('ndi', kind, e); r.error = String(e?.message ?? e); }
    finally { r.sending = false; }
  }, Math.round(1000 / cfg.fps));

  // ndi=1: la página sabe que es NDI (no avisa la forma de la pantalla y manda el sonido).
  const q = kind === 'obs' ? `?bg=transparent&layout=${cfg.alpha ? 'lower' : 'center'}&ndi=1` : '?ndi=1';
  win.loadURL(`http://localhost:${port}/${kind}${q}`);
  running.set(kind, r);
  log('ndi', kind, 'iniciado', cfg.name);
  return status(kind);
}

export async function stopNdi(kind: NdiKind) {
  const r = running.get(kind);
  if (!r) return;
  running.delete(kind);
  clearInterval(r.timer);
  if (!r.win.isDestroyed()) r.win.destroy();
  try { await r.sender.destroy(); } catch { /* ya cerrado */ }
}

export async function stopAllNdi() { for (const k of [...running.keys()]) await stopNdi(k); }

export function status(kind: NdiKind): NdiStatus {
  const r = running.get(kind);
  if (!r) return { kind, on: false, name: NDI_DEFAULTS[kind].name, connections: 0, ...(libError ? { error: libError } : {}) };
  let connections = 0, sourceName: string | undefined;
  try { connections = r.sender.connections(); sourceName = r.sender.sourcename(); } catch { /* sin datos */ }
  return { kind, on: true, name: r.cfg.name, sourceName, connections, error: r.error };
}

export function allStatus(): NdiStatus[] { return (['proyector', 'escenario', 'obs', 'livestream'] as NdiKind[]).map(status); }

/** ¿Se puede usar NDI aquí? (carga la librería una vez). */
export async function ndiAvailable(): Promise<{ ok: boolean; error?: string }> {
  const g = await ndi();
  return g ? { ok: true } : { ok: false, error: libError };
}
