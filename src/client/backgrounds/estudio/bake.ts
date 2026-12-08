// Grabar un diseño del Estudio como video en bucle (WebM), para PCs que no aguantan el fondo animado en vivo.
// El bucle no salta: cada cuadro mezcla el tiempo t con t − T (al final del video queda igual que el comienzo).
import { drawEstudioFrame } from './engine';

export interface BakeOpts { seconds?: number; width?: number; height?: number; fps?: number; onProgress?: (k: number) => void; signal?: AbortSignal }

export function canBake(): boolean {
  return typeof MediaRecorder !== 'undefined' && typeof HTMLCanvasElement.prototype.captureStream === 'function';
}

const pickType = () => ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'].find(t => MediaRecorder.isTypeSupported(t)) ?? 'video/webm';

/** Graba `seconds` segundos (por defecto 12) a 1280×720 y 30 cuadros/s. Devuelve el video. */
export async function bakeLoop(vals: Record<string, number | string>, o: BakeOpts = {}): Promise<Blob> {
  const T = o.seconds ?? 12, fps = o.fps ?? 30, w = o.width ?? 1280, h = o.height ?? 720;
  const speed = Number(vals.speed ?? 1) || 0;
  const flat = { ...vals, music: 0, pulse: 0, grain: 0 }; // el grano se nota repetido en un bucle: va sin grano
  const out = document.createElement('canvas'); out.width = w; out.height = h;
  const a = document.createElement('canvas'); a.width = w; a.height = h;
  const b = document.createElement('canvas'); b.width = w; b.height = h;
  const g = out.getContext('2d')!;
  const stream = out.captureStream(0);
  const track = stream.getVideoTracks()[0] as MediaStreamTrack & { requestFrame?: () => void };
  const rec = new MediaRecorder(stream, { mimeType: pickType(), videoBitsPerSecond: 6_000_000 });
  const chunks: Blob[] = [];
  rec.ondataavailable = e => { if (e.data.size) chunks.push(e.data); };
  const done = new Promise<Blob>(res => { rec.onstop = () => res(new Blob(chunks, { type: 'video/webm' })); });
  rec.start(1000);
  const frames = Math.round(T * fps);
  const t0 = 5; // empieza ya en movimiento
  const start = performance.now();
  for (let i = 0; i < frames; i++) {
    if (o.signal?.aborted) break;
    const k = i / frames;
    const t = t0 + k * T * speed;
    drawEstudioFrame(a, flat, t);
    drawEstudioFrame(b, flat, t - T * speed);
    g.globalAlpha = 1; g.drawImage(a, 0, 0);
    g.globalAlpha = k; g.drawImage(b, 0, 0);
    track.requestFrame?.();
    o.onProgress?.(k);
    // Tiempo real: el grabador toma los cuadros cuando llegan (si la PC tarda más, el video dura un poco más).
    const wait = start + ((i + 1) * 1000) / fps - performance.now();
    await new Promise(r => setTimeout(r, Math.max(0, wait)));
  }
  rec.stop();
  return done;
}
