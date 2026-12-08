// "Código Avivo": un texto corto que lleva un diseño del Estudio (para pasarlo por WhatsApp a otra iglesia u operador).
// Formato: AV1-<visual>.<acabado>.<paleta>[.<letra><número>...]; "-" en acabado o paleta = el de fábrica.
// Ej.: AV1-rayos-dorados.vitral.dorado.xlogo.s0.5.g0.6  (los ids solo usan a-z, 0-9 y "-"; xlogo = capa del logo).
import { EST_DEFAULTS, EST_SLIDERS, LOOKS, FINISHES, PALETTES, isImgPal, type EstNumbers } from './catalog';

const PREFIX = 'AV1-';
type Vals = Record<string, number | string>;
const SHORT: Record<keyof EstNumbers, string> = { speed: 's', scale: 'z', warp: 'w', bright: 'b', amount: 'a', grain: 'g', vignette: 'v', safe: 'q', music: 'm', pulse: 'p', layerA: 'o', k1: 'k', k2: 'j' };
const LONG = Object.fromEntries(Object.entries(SHORT).map(([k, s]) => [s, k])) as Record<string, keyof EstNumbers>;

export function encodeDesign(v: Vals): string {
  const parts = [
    String(v.look),
    v.fin && v.fin !== EST_DEFAULTS.fin ? String(v.fin) : '-',
    v.pal && v.pal !== EST_DEFAULTS.pal ? String(v.pal) : '-',
  ];
  if (v.layer === 'logo') parts.push('xlogo');
  for (const s of EST_SLIDERS) {
    const x = Number(v[s.key]);
    if (Number.isFinite(x) && Math.abs(x - s.def) > 1e-6) parts.push(SHORT[s.key] + String(Math.round(x * 100) / 100));
  }
  return PREFIX + parts.join('.');
}

/** Devuelve los valores del diseño, o null si el texto no es un código válido. Ignora lo que no reconoce. */
export function decodeDesign(code: string): Vals | null {
  const c = code.trim();
  if (!c.startsWith(PREFIX)) return null;
  // Los números llevan punto decimal: se separa por "." solo delante de una letra o de un id.
  const tokens = c.slice(PREFIX.length).split(/\.(?=[a-z-])/);
  const [look, fin, pal, ...rest] = tokens;
  if (!LOOKS.some(l => l.id === look)) return null;
  const out: Vals = { ...EST_DEFAULTS, look };
  if (FINISHES.some(f => f.id === fin)) out.fin = fin;
  if (PALETTES.some(p => p.id === pal) || isImgPal(pal)) out.pal = pal;
  for (const tk of rest) {
    if (tk === 'xlogo') { out.layer = 'logo'; continue; }
    if (tk[0] === 'x') continue; // capas que ya no existen
    const key = LONG[tk[0]];
    const s = EST_SLIDERS.find(x => x.key === key);
    const x = Number(tk.slice(1));
    if (s && tk.length > 1 && Number.isFinite(x)) out[s.key] = Math.min(s.max, Math.max(s.min, x));
  }
  return out;
}
