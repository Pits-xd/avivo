// Saca los colores dominantes (no blancos/grises) del logo INJ.
import { PNG } from 'pngjs';
import { readFileSync } from 'node:fs';

const png = PNG.sync.read(readFileSync(process.argv[2] ?? 'public/logo-inj.png'));
const buckets = new Map<string, { n: number; r: number; g: number; b: number }>();
for (let i = 0; i < png.data.length; i += 4 * 7) {
  const [r, g, b, a] = png.data.subarray(i, i + 4);
  if (a < 200) continue;
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  if (max - min < 60) continue; // gris/blanco/negro
  const key = `${r >> 5}-${g >> 5}-${b >> 5}`;
  const e = buckets.get(key) ?? { n: 0, r: 0, g: 0, b: 0 };
  e.n++; e.r += r; e.g += g; e.b += b;
  buckets.set(key, e);
}
const hex = (v: number) => Math.round(v).toString(16).padStart(2, '0');
[...buckets.values()].sort((a, b) => b.n - a.n).slice(0, 8)
  .forEach(e => console.log(`#${hex(e.r / e.n)}${hex(e.g / e.n)}${hex(e.b / e.n)}`, e.n));
