import type { LiveItem, MediaAction, MediaState } from './types';

/** Reproductor apagado (nada sonando). */
export function idleMedia(): MediaState {
  return { playing: false, posMs: 0, anchorAt: null, durationMs: null, volume: 1, muted: false, startMs: 0, endMs: null, onEnd: 'stop', ended: false };
}

/** Al mandar un video al vivo: arranca solo desde su inicio, con los ajustes del ítem. */
export function mediaForItem(item: LiveItem, now: number, prev?: MediaState): MediaState {
  const o = item.media ?? {};
  const startMs = Math.max(0, o.startMs ?? 0);
  return {
    ...idleMedia(),
    playing: true,
    posMs: startMs,
    anchorAt: now,
    startMs,
    endMs: o.endMs != null && o.endMs > startMs ? o.endMs : null,
    volume: o.volume ?? 1,
    // El silencio es de la sala, no del video: se mantiene al cambiar de video.
    muted: prev?.muted ?? false,
    onEnd: o.onEnd ?? 'stop',
  };
}

/** Dónde termina de verdad: el fin elegido o la duración del archivo. */
export function mediaEndMs(m: MediaState): number | null {
  if (m.endMs != null) return m.durationMs != null ? Math.min(m.endMs, m.durationMs) : m.endMs;
  return m.durationMs;
}

/** Posición actual en milisegundos (avanza con el reloj mientras suena; nunca pasa del fin). */
export function mediaPosMs(m: MediaState, now: number): number {
  const raw = m.playing && m.anchorAt != null ? m.posMs + (now - m.anchorAt) : m.posMs;
  const end = mediaEndMs(m);
  return Math.max(m.startMs, end != null ? Math.min(raw, end) : raw);
}

/** El reloj del servidor/worker lo revisa cada 250 ms para terminar, repetir o pasar al siguiente. */
export function mediaShouldEnd(m: MediaState | undefined, now: number): boolean {
  if (!m?.playing || m.anchorAt == null) return false;
  const end = mediaEndMs(m);
  return end != null && m.posMs + (now - m.anchorAt) >= end;
}

const clampVol =(v: number) => Math.max(0, Math.min(1, v));

/** Reductor del reproductor. `now` = reloj del servidor. */
export function reduceMedia(m: MediaState, a: MediaAction, now: number): MediaState {
  const pos = mediaPosMs(m, now);
  const end = mediaEndMs(m);
  const at = (ms: number, playing = m.playing): MediaState => {
    const p = Math.max(m.startMs, end != null ? Math.min(ms, end) : ms);
    return { ...m, posMs: p, anchorAt: playing ? now : null, playing, ended: false };
  };
  switch (a.a) {
    case 'play': {
      // Si ya terminó, play vuelve a empezar (como VLC).
      const from = m.ended || (end != null && pos >= end) ? m.startMs : pos;
      return at(from, true);
    }
    case 'pause': return at(pos, false);
    case 'toggle': return reduceMedia(m, { a: m.playing ? 'pause' : 'play' }, now);
    case 'stop': return { ...at(m.startMs, false) };
    case 'seek': return at(a.ms);
    case 'skip': return at(pos + a.ms);
    case 'volume': return { ...m, volume: clampVol(a.v) };
    case 'mute': return { ...m, muted: a.on ?? !m.muted };
    case 'onEnd': return { ...m, onEnd: a.v };
    case 'duration': {
      if (!(a.ms > 0) || m.durationMs === a.ms) return m;
      // Se fija la posición con el reloj viejo antes de cambiar el fin.
      return { ...m, posMs: pos, anchorAt: m.playing ? now : null, durationMs: a.ms };
    }
    case 'ended': {
      if (!m.playing && m.ended) return m;
      if (m.onEnd === 'loop') return at(m.startMs, true);
      return { ...m, playing: false, anchorAt: null, posMs: end ?? pos, ended: true };
    }
  }
}

/** "1:05" o "1:02:05". */
export function fmtClock(ms: number): string {
  const t = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(t / 3600), mi = Math.floor((t % 3600) / 60), s = t % 60;
  const ss = String(s).padStart(2, '0');
  return h ? `${h}:${String(mi).padStart(2, '0')}:${ss}` : `${mi}:${ss}`;
}
