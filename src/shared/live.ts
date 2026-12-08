import type { Command, LiveState, MediaState, StreamState } from './types';
import { idleMedia, mediaEndMs, mediaForItem, reduceMedia } from './media';
import { annPrev, annStart, annTick } from './announce';

export function initialState(): LiveState {
  return {
    item: null,
    index: 0,
    mode: 'normal',
    background: { type: 'generated', value: 'degradado' },
    message: null,
    timer: { mode: 'down', durationMs: 5 * 60_000, startedAt: null, accumulatedMs: 0 },
    announcements: { running: false, items: [], intervalMs: 8000, pos: 0 },
    stageNote: '',
    auto: { running: false, intervalMs: 5000 },
    media: idleMedia(),
    rev: 0,
  };
}

/** Milisegundos transcurridos del temporizador. */
export function timerElapsed(s: LiveState, now: number): number {
  const t = s.timer;
  return t.accumulatedMs + (t.startedAt != null ? now - t.startedAt : 0);
}

/** Milisegundos que muestra el temporizador (regresivo puede ser negativo). */
export function timerDisplayMs(s: LiveState, now: number): number {
  const e = timerElapsed(s, now);
  return s.timer.mode === 'down' ? s.timer.durationMs - e : e;
}

/** ¿Lo que está al aire es el video base (en loop)? */
export function onBase(s: LiveState): boolean {
  const b = s.base, it = s.item;
  return !!b && !!it && it.kind === 'video' && it.mediaUrl === b.item.mediaUrl && s.media?.onEnd === 'loop';
}

/**
 * El video base al volver (Esc): arranca otra vez desde el inicio, con su animación completa (como pidió Camilo).
 * Mientras estaba tapado no corre.
 */
export function resumeBaseMedia(b: { media: MediaState }, now: number, muted: boolean): MediaState {
  const m = b.media;
  return { ...m, playing: true, posMs: m.startMs, anchorAt: now, ended: false, muted };
}

const clamp = (i: number, len: number) => Math.max(0, Math.min(len - 1, Math.trunc(i) || 0));
const norm = (x: string) => x.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/**
 * Índice del slide cuya etiqueta coincide: primero exacta, luego por prefijo ("c" encuentra "coro").
 * Con `from` busca a partir del slide siguiente y da la vuelta (para "ir al próximo Coro"); sin él, desde el principio.
 * Devuelve -1 si no hay.
 */
export function matchLabelIndex(slides: { label: string }[], label: string, from = -1): number {
  const want = norm(label);
  const len = slides.length;
  const order = Array.from({ length: len }, (_, k) => (((from + 1 + k) % len) + len) % len);
  return order.find(i => norm(slides[i].label) === want) ?? order.find(i => norm(slides[i].label).startsWith(want)) ?? -1;
}

/** Comandos que tiene sentido mandar a la transmisión sola (lo que está en pantalla). */
const STREAM_CMDS = new Set<Command['t']>(['show', 'next', 'prev', 'goto', 'gotoLabel', 'mode', 'background', 'end', 'media', 'dropBase']);

const pickStream = (s: LiveState, sync: boolean): StreamState => ({
  sync, item: s.item, index: s.index, mode: s.mode, background: s.background,
  ...(s.media ? { media: s.media } : {}), ...(s.base ? { base: s.base } : {}),
});

/** Lo que muestra la transmisión: el proyector con sync, o su propio ítem/slide/modo/fondo/video. */
export function streamView(s: LiveState): LiveState {
  const st = s.stream;
  if (!st || st.sync) return s;
  const { base: _b, ...rest } = s;
  return { ...rest, item: st.item, index: st.index, mode: st.mode, background: st.background, media: st.media, ...(st.base ? { base: st.base } : {}) };
}

/** Sync encendido (o sin transmisión aparte). */
export const streamSynced = (s: LiveState) => !s.stream || s.stream.sync;

/** Reductor puro: el servidor lo aplica y difunde el estado completo. */
export function reduce(s: LiveState, c: Command, now: number): LiveState {
  const out = reduceOne(s, c, now);
  // Pasar de slide (siguiente, anterior o ir a uno) quita "sin letra", el logo y la pantalla negra: si no, el slide
  // nuevo no se vería. Vale para la compu, el teclado y el celular (todos mandan estos comandos).
  if ((c.t === 'next' || c.t === 'prev' || c.t === 'goto' || c.t === 'gotoLabel') && s.item && out.item && out.mode !== 'normal') out.mode = 'normal';
  // Marca de fondo en la canción: al entrar a un slide con fondo, cambia solo.
  if (c.t === 'show' || c.t === 'next' || c.t === 'prev' || c.t === 'goto' || c.t === 'gotoLabel') {
    const bg = out.item?.slides[out.index]?.bg;
    if (bg && (c.t === 'show' || out.index !== s.index)) out.background = bg;
  }
  return out;
}

function reduceOne(s: LiveState, c: Command, now: number): LiveState {
  const n: LiveState = { ...s, rev: s.rev + 1 };
  const len = s.item?.slides.length ?? 0;
  switch (c.t) {
    case 'stream': {
      if (!c.cmd || !STREAM_CMDS.has(c.cmd.t)) break;
      if (streamSynced(s)) return reduce(s, c.cmd, now);
      const v = reduce(streamView(s), c.cmd, now);
      n.stream = pickStream(v, false);
      break;
    }
    case 'lowerThird':
      n.lowerThird = c.lt ? { ...c.lt, until: c.durationMs ? now + c.durationMs : null } : null;
      break;
    case 'streamSync':
      // Al apagar el sync la transmisión arranca igual al proyector y desde ahí se maneja sola.
      n.stream = c.on ? { ...(s.stream ?? pickStream(s, true)), sync: true } : pickStream(s, false);
      break;
    case 'show':
      n.item = c.item;
      n.index = clamp(c.index ?? 0, c.item.slides.length || 1);
      n.mode = 'normal';
      // Mandar algo al vivo pausa el bucle de anuncios (spec §6).
      if (s.announcements.running) n.announcements = { ...s.announcements, running: false };
      // La cuenta regresiva es independiente: sigue en pantalla (encima del fondo o en una esquina) hasta Parar.
      // Un video arranca solo; cualquier otra cosa apaga el reproductor.
      n.media = c.item.kind === 'video' && c.item.mediaUrl ? mediaForItem(c.item, now, s.media) : { ...idleMedia(), muted: s.media?.muted ?? false };
      // Video base: si lo que estaba al aire era la base, se guarda (al volver arranca desde el inicio);
      // un video nuevo con loop reemplaza la base; sin loop no es base.
      if (onBase(s) && s.item !== c.item) n.base = { item: s.item!, media: s.media! };
      if (c.item.kind === 'video' && c.item.mediaUrl && n.media.onEnd === 'loop') n.base = { item: c.item, media: n.media };
      break;
    case 'media': {
      n.media = reduceMedia(s.media ?? idleMedia(), c.m, now);
      // ■ quita la base; el botón Loop del reproductor la pone o la quita.
      if (onBase(s) && c.m.a === 'stop') delete n.base;
      // ■ sobre un video al aire: se para y sale de la proyección (sin tener que apretar Esc después).
      if (c.m.a === 'stop' && s.item?.kind === 'video') {
        n.item = null;
        n.index = 0;
        n.mode = 'normal';
        n.media = { ...idleMedia(), muted: s.media?.muted ?? false };
      }
      // La duración llega después de mostrar el video: la base (copia guardada para volver) también la recibe.
      if (c.m.a === 'duration' && n.base && n.base.item.mediaUrl === s.item?.mediaUrl && n.media.durationMs != null) {
        n.base = { ...n.base, media: { ...n.base.media, durationMs: n.media.durationMs } };
      }
      if (c.m.a === 'onEnd' && s.item?.kind === 'video' && s.item.mediaUrl) {
        if (c.m.v === 'loop') n.base = { item: s.item, media: n.media };
        else if (onBase(s)) delete n.base;
      }
      break;
    }
    case 'dropBase':
      delete n.base;
      break;
    case 'end':
      if (c.all) delete n.base;
      // Con video base: Esc sobre el propio video no lo saca; sobre otra cosa, vuelve el video.
      if (n.base) {
        const muted = s.media?.muted ?? false;
        if (!onBase(s)) { n.item = n.base.item; n.media = resumeBaseMedia(n.base, now, muted); }
        n.index = 0;
        n.mode = 'normal';
        n.auto = { ...s.auto, running: false };
        if (s.announcements.running) n.announcements = { ...s.announcements, running: false };
        break;
      }
      n.item = null;
      n.index = 0;
      n.mode = 'normal';
      n.media = { ...idleMedia(), muted: s.media?.muted ?? false };
      n.auto = { ...s.auto, running: false };
      if (s.announcements.running) n.announcements = { ...s.announcements, running: false };
      break;
    case 'next':
      // Anuncios en modo manual: → pasa al siguiente anuncio.
      if (s.announcements.running && s.announcements.auto === false) { n.announcements = annTick(s.announcements, now); break; }
      // Como Holyrics: → sobre el slide final vacío termina la presentación.
      if (len && s.index >= len - 1 && s.item?.slides[len - 1]?.role === 'blank') return reduce(s, { t: 'end' }, now);
      if (len) n.index = clamp(s.index + 1, len);
      break;
    case 'prev':
      if (s.announcements.running && s.announcements.auto === false) { n.announcements = annPrev(s.announcements); break; }
      if (len) n.index = clamp(s.index - 1, len);
      break;
    case 'goto':
      if (len) n.index = clamp(c.index, len);
      break;
    case 'gotoLabel': {
      const i = matchLabelIndex(s.item?.slides ?? [], c.label);
      if (i >= 0) n.index = i;
      break;
    }
    case 'mode':
      n.mode = c.mode;
      break;
    case 'background':
      n.background = c.bg;
      break;
    case 'message':
      n.message = c.text ? { text: c.text, until: c.durationMs ? now + c.durationMs : null, ...(c.mode ? { mode: c.mode } : {}), ...(c.targets?.length ? { targets: c.targets } : {}) } : null;
      break;
    case 'timer': {
      const t = { ...s.timer };
      if (c.action === 'start' && t.startedAt == null) t.startedAt = now;
      if (c.action === 'pause' && t.startedAt != null) {
        t.accumulatedMs += now - t.startedAt;
        t.startedAt = null;
      }
      if (c.action === 'reset') { t.accumulatedMs = 0; t.startedAt = null; }
      if (c.action === 'set') {
        if (c.mode) t.mode = c.mode;
        if (c.durationMs != null) t.durationMs = c.durationMs;
        t.accumulatedMs = 0;
        t.startedAt = null;
      }
      n.timer = t;
      break;
    }
    case 'announcements': {
      let a = { ...s.announcements };
      if (c.action === 'start') a = annStart(a, c, now);
      if (c.action === 'stop') a.running = false;
      if (c.action === 'tick') a = annTick(a, now);
      n.announcements = a;
      break;
    }
    case 'stageNote':
      n.stageNote = c.text;
      break;
    case 'timerScreen':
      n.timer = { ...s.timer, onScreen: c.on, ...(c.label !== undefined ? { label: c.label } : {}), ...(c.then !== undefined ? { then: c.then } : {}), ...(c.design !== undefined ? { design: c.design } : {}) };
      break;
    case 'auto':
      n.auto = { running: c.action === 'start', intervalMs: c.intervalMs ?? s.auto.intervalMs };
      break;
  }
  return n;
}
