import type { LiveState } from './types';

type Ann = LiveState['announcements'];

/** Generador pseudoaleatorio con semilla (mulberry32): el reductor sigue siendo puro y repetible. */
function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Copia mezclada (Fisher-Yates) con semilla. Si se pasa `notFirst`, evita que ese elemento quede primero. */
export function shuffled<T>(arr: T[], seed: number, notFirst?: T): T[] {
  const r = rng(seed);
  const out = [...arr];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  // Al dar la vuelta no se repite justo el último que se vio.
  if (out.length > 1 && notFirst !== undefined && out[0] === notFirst) [out[0], out[1]] = [out[1], out[0]];
  return out;
}

/** Empieza (o reinicia) el bucle de anuncios. Sin `items` se reanuda con los que ya había. */
export function annStart(a: Ann, c: { items?: Ann['items']; intervalMs?: number; repeat?: boolean; random?: boolean; auto?: boolean }, now: number): Ann {
  const random = c.random ?? a.random ?? false;
  const n: Ann = { ...a, running: true, repeat: c.repeat ?? a.repeat ?? true, random, auto: c.auto ?? a.auto ?? true };
  if (c.items) { n.items = random ? shuffled(c.items, now) : c.items; n.pos = 0; }
  if (c.intervalMs) n.intervalMs = c.intervalMs;
  return n;
}

/** Pasa al siguiente anuncio. Al final: repite (mezclando de nuevo si es aleatorio) o se detiene. */
export function annTick(a: Ann, now: number): Ann {
  if (!a.items.length) return a;
  if (a.pos + 1 < a.items.length) return { ...a, pos: a.pos + 1 };
  if (a.repeat === false) return { ...a, running: false, pos: 0 };
  const last = a.items[a.pos];
  return { ...a, pos: 0, items: a.random ? shuffled(a.items, now, last) : a.items };
}

/** Anuncio anterior (modo manual). Al inicio: vuelve al último si repite; si no, se queda. */
export function annPrev(a: Ann): Ann {
  if (!a.items.length) return a;
  if (a.pos > 0) return { ...a, pos: a.pos - 1 };
  return a.repeat === false ? a : { ...a, pos: a.items.length - 1 };
}
