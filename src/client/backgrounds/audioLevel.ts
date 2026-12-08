// Nivel de audio para los generadores áudio-reativos.
//
// - Fuentes locales: elementos <audio>/<video> que suenan en ESTA ventana (audio del operador, video del proyector).
//   Solo se miden mientras alguien lo pide (acquireAudioDemand): hasta entonces no se toca el ruteo del audio.
// - Fuentes remotas: el nivel medido en otra ventana llega por el WebSocket ({type:'audioLevel'}) y se guarda con su hora.
// - getAudioLevel() devuelve el mayor de los dos (y 0 si pasó mucho sin noticias).
//
// Ojo con createMediaElementSource: desvía el audio del elemento por el AudioContext. Por eso se conecta
// fuente -> analizador -> destination (sigue sonando) y solo se hace si el contexto está "running"
// (si estuviera suspendido por la política de autoplay, el elemento quedaría mudo).
import { rmsToLevel, smoothLevel } from '../../shared/audioReactive';

const STALE_MS = 600;
const POLL_MS = 60; // ~16 Hz

let local = 0;
let remote = 0, remoteAt = 0;
let sender: ((v: number) => void) | null = null;
let demand = 0;
let timer: number | undefined;
let ctx: AudioContext | null = null;
let last = 0, lastSent = -1, lastSentAt = 0;

const sources = new Set<HTMLMediaElement>();
const taps = new WeakMap<HTMLMediaElement, { an: AnalyserNode; buf: Float32Array<ArrayBuffer> }>();

/** ws.ts registra cómo mandar el nivel al servidor. */
export function setAudioSender(fn: ((v: number) => void) | null) { sender = fn; }
/** Nivel medido en otra ventana. */
export function setRemoteLevel(v: number) { remote = v; remoteAt = Date.now(); }
/** Nivel actual 0..1 (el mayor entre lo local y lo remoto reciente). */
export function getAudioLevel(): number {
  const r = Date.now() - remoteAt < STALE_MS ? remote : 0;
  return Math.max(local, r);
}

/** Registra un elemento que suena en esta ventana. Devuelve la función para quitarlo. */
export function registerAudioSource(el: HTMLMediaElement): () => void {
  sources.add(el);
  return () => { sources.delete(el); };
}

function tap(el: HTMLMediaElement) {
  let t = taps.get(el);
  if (t) return t;
  try {
    if (!ctx) ctx = new AudioContext();
    if (ctx.state !== 'running') { ctx.resume().catch(() => {}); return null; } // se reintenta en el próximo ciclo
    const src = ctx.createMediaElementSource(el);
    const an = ctx.createAnalyser();
    an.fftSize = 1024;
    src.connect(an);
    an.connect(ctx.destination); // sigue sonando
    t = { an, buf: new Float32Array(an.fftSize) };
    taps.set(el, t);
    return t;
  } catch { return null; } // p. ej. el elemento ya tenía una fuente: se ignora
}

function measure(): number {
  let best = 0;
  for (const el of sources) {
    if (el.paused || el.muted) continue;
    const t = tap(el);
    if (!t) continue;
    t.an.getFloatTimeDomainData(t.buf);
    let s = 0;
    for (let i = 0; i < t.buf.length; i++) s += t.buf[i] * t.buf[i];
    best = Math.max(best, rmsToLevel(Math.sqrt(s / t.buf.length)));
  }
  return best;
}

function poll() {
  const now = performance.now();
  const dt = last ? (now - last) / 1000 : POLL_MS / 1000;
  last = now;
  local = smoothLevel(local, measure(), dt);
  if (local < 0.005) local = 0;
  // Se avisa a las demás pantallas solo si cambió algo (y como mucho ~16 veces por segundo).
  const v = Math.round(local * 100) / 100;
  const sinceSent = now - lastSentAt;
  if (sender && sources.size && (v !== lastSent && sinceSent >= POLL_MS - 5 || (v > 0 && sinceSent > 500))) {
    sender(v); lastSent = v; lastSentAt = now;
  }
}

/** Alguien necesita el nivel (un generador áudio-reativo a la vista). Devuelve la función para soltarlo. */
export function acquireAudioDemand(): () => void {
  demand++;
  if (demand === 1) { last = 0; timer = window.setInterval(poll, POLL_MS); }
  let done = false;
  return () => {
    if (done) return;
    done = true;
    demand--;
    if (demand === 0) { window.clearInterval(timer); timer = undefined; local = 0; if (sender && lastSent > 0) sender(0); lastSent = -1; }
  };
}
