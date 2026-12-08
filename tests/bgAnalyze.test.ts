import { describe, it, expect } from 'vitest';
import { analyze, suggest, assignColors, type Frame, type GenInfo } from '../src/shared/bgAnalyze';

const W = 96, H = 54;
function img(fn: (x: number, y: number) => [number, number, number]): Frame {
  const data = new Uint8ClampedArray(W * H * 4);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const [r, g, b] = fn(x, y); const i = (y * W + x) * 4; data[i] = r; data[i + 1] = g; data[i + 2] = b; data[i + 3] = 255; }
  return { data, w: W, h: H };
}
const P = (key: string) => ({ key, min: 0, max: 3, step: 0.01, default: 1 });
const G = (id: string, colors = ['#05070f', '#3a6cf0', '#f0c040']): GenInfo => ({ id, colors, params: ['speed', 'scale', 'intensity', 'density', 'dim', 'originY'].map(P) });
const GENS = ['estrellas-paralaje', 'bokeh-suave', 'lluvia-luz', 'rayos', 'luz-serena', 'respiracion', 'aurora', 'ondas-suaves', 'lineas-ondas', 'perspectiva', 'grilla', 'contorno', 'mesh', 'nubes', 'fluido', 'plasma', 'degradado'].map(id => G(id));
const top = (f: Frame[]) => suggest(analyze(f), GENS, 3).map(s => s.gen);

// generador pseudoaleatorio fijo
let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

describe('fondo desde imagen/video', () => {
  it('cielo de estrellas → estrellas', () => {
    seed = 7;
    const stars = new Set<number>(); for (let i = 0; i < 90; i++) stars.add(Math.floor(rnd() * W * H));
    const f = img((x, y) => (stars.has(y * W + x) ? [255, 255, 240] : [6, 8, 20]));
    expect(top([f])[0]).toBe('estrellas-paralaje');
  });
  it('franjas horizontales de color en lo oscuro → aurora u ondas', () => {
    const f = img((_x, y) => { const v = Math.max(0, Math.sin(y / 5)); return [20, 40 + v * 200, 60 + v * 120]; });
    expect(['aurora', 'ondas-suaves', 'lineas-ondas']).toContain(top([f])[0]);
  });
  it('luz desde arriba → rayos o luz serena', () => {
    const f = img((_x, y) => { const v = Math.max(0, 1 - y / H * 1.6); return [30 + v * 220, 25 + v * 200, 20 + v * 150]; });
    expect(['rayos', 'luz-serena']).toContain(top([f])[0]);
  });
  it('brillo en el centro → respiración', () => {
    const f = img((x, y) => { const r = Math.hypot((x - W / 2) / (W / 2), (y - H / 2) / (H / 2)); const v = Math.max(0, 1 - r); return [20 + v * 120, 30 + v * 160, 60 + v * 200]; });
    expect(top([f])).toContain('respiracion');
  });
  it('cuadrícula → grilla', () => {
    const f = img((x, y) => (x % 12 === 0 || y % 9 === 0 ? [80, 200, 255] : [5, 10, 25]));
    expect(top([f])[0]).toBe('grilla');
  });
  it('video: trazos que bajan → lluvia de luz, con movimiento', () => {
    seed = 3;
    const cols = Array.from({ length: 14 }, () => Math.floor(rnd() * W));
    const frames = [0, 1, 2, 3].map(t => img((x, y) => (cols.includes(x) && ((y + 54 - t * 2) % 18) < 9 ? [200, 220, 255] : [4, 6, 14])));
    const f = analyze(frames);
    expect(f.isVideo).toBe(true);
    expect(f.motion).toBeGreaterThan(0);
    expect(f.flowY).toBeGreaterThan(0);
    expect(top(frames)).toContain('lluvia-luz');
  });
  it('colores: el más oscuro va al Fondo y se oscurece si la referencia es clara', () => {
    const f = analyze([img(x => (x < W / 2 ? [240, 200, 120] : [200, 60, 40]))]);
    const c = assignColors(G('x', ['#3a6cf0', '#05070f']), f.palette);
    const lum = (h: string) => parseInt(h.slice(1, 3), 16) * 0.299 + parseInt(h.slice(3, 5), 16) * 0.587 + parseInt(h.slice(5, 7), 16) * 0.114;
    expect(lum(c.c2)).toBeLessThan(255 * 0.36); // c2 es el fondo (el más oscuro de fábrica)
    expect(c.c1).toMatch(/^#[0-9a-f]{6}$/);
  });
  it('imagen quieta = velocidad tranquila; los valores quedan dentro del rango', () => {
    const s = suggest(analyze([img(() => [30, 30, 60])]), GENS, 1)[0];
    for (const [k, v] of Object.entries(s.values)) if (typeof v === 'number') { expect(v, k).toBeGreaterThanOrEqual(0); expect(v, k).toBeLessThanOrEqual(3); }
    expect(s.values.speed).toBeLessThan(1);
  });
});
