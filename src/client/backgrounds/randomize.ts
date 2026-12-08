// Botón 🎲 de los generadores de fondo: valores al azar que se vean bien (sin extremos feos) y colores que combinen.
import type { Generator, GenValues } from './generators';

const pick = (min: number, max: number, step: number, lo = 0.12, hi = 0.88) => {
  // Se evita lo extremo de cada lado (demasiado lento, demasiado oscuro…).
  const v = min + (max - min) * (lo + Math.random() * (hi - lo));
  const snapped = Math.round(v / step) * step;
  return Number(Math.min(max, Math.max(min, snapped)).toFixed(4));
};

function hsl(h: number, s: number, l: number): string {
  s /= 100; l /= 100;
  const k = (n: number) => (n + h / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = (n: number) => l - a * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1));
  return '#' + [f(0), f(8), f(4)].map(x => Math.round(x * 255).toString(16).padStart(2, '0')).join('');
}

/** Paleta al azar: fondo oscuro, un color vivo y un acento (análogo o complementario). */
export function randomPalette(n: number): string[] {
  const h = Math.random() * 360;
  const accent = (h + (Math.random() < 0.5 ? 30 + Math.random() * 30 : 150 + Math.random() * 60)) % 360;
  const base = [hsl(h, 55 + Math.random() * 25, 6 + Math.random() * 8), hsl(h, 70 + Math.random() * 25, 52 + Math.random() * 16), hsl(accent, 70 + Math.random() * 25, 55 + Math.random() * 15)];
  return base.slice(0, Math.max(1, n));
}

/** Movimiento (velocidad, escala, intensidad, cantidad…) y/o colores al azar. Lo del audio no se toca. */
export function randomizeGen(g: Generator, vals: GenValues, what: 'all' | 'motion' | 'colors' = 'all'): GenValues {
  const out: GenValues = { ...vals };
  if (what !== 'colors') {
    for (const p of g.params) {
      // El oscurecido, como mucho a la mitad: si no, sale casi negro.
      out[p.key] = p.key === 'dim' ? pick(p.min, p.max, p.step, 0, 0.5) : pick(p.min, p.max, p.step);
    }
  }
  if (what !== 'motion') {
    const pal = randomPalette(g.colors.length + (vals.c3 !== undefined && g.colors.length === 2 ? 1 : 0));
    pal.forEach((c, i) => { out[`c${i + 1}`] = c; });
  }
  return out;
}
