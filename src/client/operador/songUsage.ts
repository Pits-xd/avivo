import type { Song } from '../../shared/types';

/**
 * Uso de cada canción en ESTE computador (localStorage): cuántas veces salió al aire y cuándo fue la última.
 * Sirve para que la búsqueda suba las que la iglesia canta de verdad.
 */
const KEY = 'avivo.songUse';
type Use = Record<string, [count: number, last: number]>;

let cache: Use | null = null;
function load(): Use {
  if (cache) return cache;
  try { cache = JSON.parse(localStorage.getItem(KEY) || '{}') as Use; } catch { cache = {}; }
  return cache!;
}

let lastId = '';
/** Marca que la canción salió al aire (una vez por entrada: cambiar de slide no suma). */
export function markSongLive(id: string | undefined) {
  if (!id || id === lastId) { if (!id) lastId = ''; return; }
  lastId = id;
  const u = load();
  const [n] = u[id] ?? [0, 0];
  u[id] = [n + 1, Date.now()];
  try { localStorage.setItem(KEY, JSON.stringify(u)); } catch { /* lleno: no importa */ }
}

const DAY = 86_400_000;
/**
 * Empujón para la búsqueda (0–200):
 * en el culto de hoy +110 · proyectada hace poco (hasta +50, baja en 60 días) · veces usada (hasta +40) · favorita +30.
 */
export function songBoost(inCulto: Set<string>, now = Date.now()) {
  const u = load();
  return (s: Song) => {
    let b = inCulto.has(s.id) ? 110 : 0;
    const r = u[s.id];
    if (r) {
      const days = (now - r[1]) / DAY;
      b += Math.max(0, 50 - days * (50 / 60));
      b += Math.min(40, Math.log2(1 + r[0]) * 10);
    }
    if (s.favorite) b += 30;
    return b;
  };
}
