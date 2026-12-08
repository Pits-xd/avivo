// Fondos animados generados en la app (sin descargar videos).
// Los 6 generadores originales usan Canvas 2D; los nuevos son shaders WebGL (shaders.ts + shader.ts).
import { COLORS } from '../../shared/brand';
import { tr } from '../i18n';
import { runShader, runThumb } from './shader';
import { SHADER_DEFS, type ShaderGenDef } from './shaders';
import { SP_DEFS } from './clasicos';
import { fpsFor } from '../perf';
import { watchShowing } from './showing';
import { isEstudio, findLook, nameOf, EST_SLIDERS, EST_DEFAULTS, estId, LOOKS, lookKnobs } from './estudio/catalog';
import { runEstudio, runEstudioThumb } from './estudio/engine';

export interface GenParam { key: string; label: string; min: number; max: number; step: number; default: number }
export type GenValues = Record<string, number | string>;
export type GenCategory = 'organicos' | 'geometricos' | 'particulas' | 'gradientes' | 'lineas';
/** Categorías en el orden en que se muestran (filtros del panel de medios). */
export const GEN_CATEGORIES: { id: GenCategory; label: string }[] = [
  { id: 'organicos', label: tr('Orgânicos', 'Orgánicos') },
  { id: 'geometricos', label: tr('Geométricos', 'Geométricos') },
  { id: 'particulas', label: tr('Partículas', 'Partículas') },
  { id: 'gradientes', label: tr('Gradientes', 'Gradientes') },
  { id: 'lineas', label: tr('Linhas', 'Líneas') },
];
export interface Generator {
  id: string;
  name: string;
  category?: GenCategory;
  description?: string;
  /** 'sp' = generador clásico (clasicos.ts); si falta, es de Avivo. */
  origin?: 'sp';
  /** Preset de fábrica. */
  preset?: boolean;
  /** Es un shader WebGL (admite áudio-reativo). */
  shader?: boolean;
  /** Si existe, el 3er color es opcional y este es su valor al activarlo. */
  optionalColor3?: string;
  /** Fondo del Estudio (looks + acabados + paletas): se edita en el Estudio de fondos. */
  estudio?: boolean;
  /** Valores por defecto que no son números (acabado, paleta). */
  extra?: GenValues;
  params: GenParam[];
  colors: string[]; // colores por defecto c1..c3
  start(canvas: HTMLCanvasElement, v: GenValues): () => void;
}

const P = {
  speed: { key: 'speed', label: tr('Velocidade', 'Velocidad'), min: 0.1, max: 3, step: 0.1, default: 1 },
  density: { key: 'density', label: tr('Quantidade', 'Cantidad'), min: 0.2, max: 3, step: 0.1, default: 1 },
  dim: { key: 'dim', label: tr('Escurecer', 'Oscurecer'), min: 0, max: 0.9, step: 0.05, default: 0.35 },
};

const num = (v: GenValues, k: string, d: number) => (typeof v[k] === 'number' ? (v[k] as number) : Number(v[k] ?? d) || d);
const col = (v: GenValues, i: number, def: string[]) => String(v[`c${i + 1}`] ?? def[i] ?? '#000');
function rgba(hex: string, a: number) {
  const h = hex.replace('#', '');
  const n = parseInt(h.length === 3 ? h.split('').map(c => c + c).join('') : h, 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}
/** Ciclo de animación común: ajusta tamaño, llama draw(t) y aplica el oscurecido. */
function loop(canvas: HTMLCanvasElement, v: GenValues, draw: (ctx: CanvasRenderingContext2D, w: number, h: number, t: number) => void) {
  const ctx = canvas.getContext('2d')!;
  let raf = 0, wait = 0, alive = true;
  let t0 = performance.now();
  let last = 0;
  const paint = (t: number) => {
    const w = canvas.width, h = canvas.height;
    draw(ctx, w, h, t);
    const dim = num(v, 'dim', 0.35);
    if (dim > 0) { ctx.fillStyle = `rgba(0,0,0,${dim})`; ctx.fillRect(0, 0, w, h); }
  };
  // Miniatura: un solo cuadro fijo, como una foto (no se anima).
  if (canvas.width <= THUMB_MAX_W) {
    raf = requestAnimationFrame(() => { if (alive) paint(3 * num(v, 'speed', 1)); });
    return () => { alive = false; cancelAnimationFrame(raf); };
  }
  /** Próximo cuadro: a 60 se pide al refresco de pantalla; a menos, se duerme hasta un poco antes (un solo despertar por cuadro). */
  const next = () => {
    const ms = 1000 / fpsFor(canvas.width);
    if (ms > 20) wait = window.setTimeout(() => { raf = requestAnimationFrame(frame); }, ms - 8);
    else raf = requestAnimationFrame(frame);
  };
  // Lo que no se ve no se dibuja (ver showing.ts); el primer cuadro siempre, para que no aparezca negro.
  let paused = false, drawn = false, pausedAt = 0;
  const vis = watchShowing(canvas, () => {
    if (!alive || !paused) return;
    paused = false;
    t0 += performance.now() - pausedAt; // sigue donde quedó, sin saltar
    raf = requestAnimationFrame(frame);
  });
  const frame = () => {
    if (!alive) return;
    if (drawn && !vis.showing()) { paused = true; pausedAt = performance.now(); return; }
    const now = performance.now();
    const left = 1000 / fpsFor(canvas.width) - (now - last);
    if (left > 2) { wait = window.setTimeout(() => { raf = requestAnimationFrame(frame); }, left - 1); return; }
    last = now;
    paint(((now - t0) / 1000) * num(v, 'speed', 1));
    drawn = true;
    next();
  };
  raf = requestAnimationFrame(frame);
  return () => { alive = false; cancelAnimationFrame(raf); clearTimeout(wait); vis.stop(); };
}
function seeded(n: number, seed = 7) {
  let s = seed;
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  return Array.from({ length: n }, () => ({ x: rnd(), y: rnd(), r: rnd(), p: rnd() * Math.PI * 2, s: 0.3 + rnd() }));
}

/** Hasta este ancho el canvas es una miniatura: se dibuja un cuadro fijo y no se anima. */
const THUMB_MAX_W = 320;

const INJ = [COLORS.blue, COLORS.blueLight, COLORS.gold];

export const GENERATORS: Generator[] = [
  {
    id: 'degradado', category: 'gradientes', description: tr('Degradê com cores que se movem devagar.', 'Degradado con colores que se mueven despacio.'), name: tr('Degradê vivo', 'Degradado vivo'), params: [P.speed, P.dim], colors: [COLORS.blue, '#0a1a3a', COLORS.blueLight],
    start(c, v) {
      const cs = [0, 1, 2].map(i => col(v, i, this.colors));
      return loop(c, v, (ctx, w, h, t) => {
        ctx.fillStyle = cs[1]; ctx.fillRect(0, 0, w, h);
        const blobs = [[0.3, 0.4, 0], [0.7, 0.6, 2], [0.5, 0.2, 4]];
        blobs.forEach(([bx, by, ph], i) => {
          const x = (bx + 0.18 * Math.sin(t * 0.3 + ph)) * w, y = (by + 0.15 * Math.cos(t * 0.25 + ph)) * h;
          const g = ctx.createRadialGradient(x, y, 0, x, y, Math.max(w, h) * 0.6);
          g.addColorStop(0, rgba(i === 1 ? cs[2] : cs[0], 0.85)); g.addColorStop(1, rgba(cs[1], 0));
          ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
        });
      });
    },
  },
  {
    id: 'particulas', category: 'particulas', description: tr('Partículas de luz que sobem sobre fundo escuro.', 'Partículas de luz que suben sobre fondo oscuro.'), name: tr('Partículas', 'Partículas'), params: [P.speed, P.density, P.dim], colors: ['#050b1a', COLORS.gold, COLORS.blueLight],
    start(c, v) {
      const cs = [0, 1, 2].map(i => col(v, i, this.colors));
      const pts = seeded(Math.round(140 * num(v, 'density', 1)));
      return loop(c, v, (ctx, w, h, t) => {
        const g = ctx.createLinearGradient(0, 0, 0, h);
        g.addColorStop(0, cs[0]); g.addColorStop(1, rgba(cs[2], 0.35));
        ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
        for (const p of pts) {
          const y = (1 - ((p.y + t * 0.04 * p.s) % 1)) * h;
          const x = (p.x + 0.02 * Math.sin(t * 0.5 + p.p)) * w;
          const r = (1 + p.r * 2.5) * (w / 960);
          ctx.fillStyle = rgba(p.r > 0.5 ? cs[1] : cs[2], 0.35 + 0.5 * Math.abs(Math.sin(t + p.p)));
          ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
        }
      });
    },
  },
  {
    id: 'bokeh', category: 'particulas', description: tr('Círculos de luz desfocados.', 'Círculos de luz desenfocados.'), name: tr('Luzes desfocadas', 'Luces desenfocadas'), params: [P.speed, P.density, P.dim], colors: ['#0b1020', COLORS.gold, COLORS.blueLight],
    start(c, v) {
      const cs = [0, 1, 2].map(i => col(v, i, this.colors));
      const pts = seeded(Math.round(26 * num(v, 'density', 1)), 11);
      return loop(c, v, (ctx, w, h, t) => {
        ctx.fillStyle = cs[0]; ctx.fillRect(0, 0, w, h);
        ctx.globalCompositeOperation = 'lighter';
        for (const p of pts) {
          const x = ((p.x + t * 0.01 * p.s) % 1.2 - 0.1) * w, y = (p.y + 0.05 * Math.sin(t * 0.3 + p.p)) * h;
          const r = (40 + p.r * 110) * (w / 960);
          const g = ctx.createRadialGradient(x, y, 0, x, y, r);
          const cc = p.r > 0.55 ? cs[1] : cs[2];
          g.addColorStop(0, rgba(cc, 0.28)); g.addColorStop(0.7, rgba(cc, 0.12)); g.addColorStop(1, rgba(cc, 0));
          ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
        }
        ctx.globalCompositeOperation = 'source-over';
      });
    },
  },
  {
    id: 'luz', category: 'geometricos', description: tr('Raios de luz descendo do alto.', 'Rayos de luz bajando desde arriba.'), name: tr('Raios de luz', 'Rayos de luz'), params: [P.speed, P.density, P.dim], colors: ['#06101f', '#fff4d6', COLORS.blue],
    start(c, v) {
      const cs = [0, 1, 2].map(i => col(v, i, this.colors));
      const rays = Math.round(14 * num(v, 'density', 1));
      return loop(c, v, (ctx, w, h, t) => {
        const g = ctx.createLinearGradient(0, 0, 0, h);
        g.addColorStop(0, rgba(cs[2], 1)); g.addColorStop(1, cs[0]);
        ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
        const ox = w / 2, oy = -h * 0.15;
        ctx.globalCompositeOperation = 'lighter';
        for (let i = 0; i < rays; i++) {
          const a = Math.PI / 2 + (i / rays - 0.5) * 1.6 + 0.06 * Math.sin(t * 0.4 + i);
          const spread = 0.035 + 0.02 * Math.sin(t * 0.7 + i * 1.3);
          const L = h * 1.6;
          const grad = ctx.createLinearGradient(ox, oy, ox + Math.cos(a) * L, oy + Math.sin(a) * L);
          grad.addColorStop(0, rgba(cs[1], 0.22)); grad.addColorStop(1, rgba(cs[1], 0));
          ctx.fillStyle = grad;
          ctx.beginPath(); ctx.moveTo(ox, oy);
          ctx.lineTo(ox + Math.cos(a - spread) * L, oy + Math.sin(a - spread) * L);
          ctx.lineTo(ox + Math.cos(a + spread) * L, oy + Math.sin(a + spread) * L);
          ctx.closePath(); ctx.fill();
        }
        ctx.globalCompositeOperation = 'source-over';
      });
    },
  },
  {
    id: 'ondas', category: 'lineas', description: tr('Ondas em camadas, o clássico movimento contínuo.', 'Ondas en capas, el clásico movimiento continuo.'), name: tr('Ondas de cor', 'Ondas de color'), params: [P.speed, P.density, P.dim], colors: ['#071226', COLORS.blueLight, COLORS.gold],
    start(c, v) {
      const cs = [0, 1, 2].map(i => col(v, i, this.colors));
      const layers = Math.max(2, Math.round(5 * num(v, 'density', 1)));
      return loop(c, v, (ctx, w, h, t) => {
        ctx.fillStyle = cs[0]; ctx.fillRect(0, 0, w, h);
        for (let l = 0; l < layers; l++) {
          const base = h * (0.45 + l * (0.5 / layers));
          ctx.beginPath(); ctx.moveTo(0, h);
          for (let x = 0; x <= w; x += 8) {
            const y = base + Math.sin(x / w * 6 + t * (0.4 + l * 0.15) + l) * h * 0.05 + Math.sin(x / w * 13 - t * 0.3) * h * 0.015;
            ctx.lineTo(x, y);
          }
          ctx.lineTo(w, h); ctx.closePath();
          ctx.fillStyle = rgba(l % 2 ? cs[2] : cs[1], 0.08 + 0.05 * (layers - l) / layers);
          ctx.fill();
        }
      });
    },
  },
  {
    id: 'estrellas', category: 'particulas', description: tr('Céu noturno com estrelas que brilham.', 'Cielo nocturno con estrellas que brillan.'), name: tr('Céu estrelado', 'Cielo estrellado'), params: [P.speed, P.density, P.dim], colors: ['#02040d', '#ffffff', COLORS.blue],
    start(c, v) {
      const cs = [0, 1, 2].map(i => col(v, i, this.colors));
      const pts = seeded(Math.round(260 * num(v, 'density', 1)), 3);
      return loop(c, v, (ctx, w, h, t) => {
        const g = ctx.createRadialGradient(w / 2, h * 1.2, 0, w / 2, h * 1.2, h * 1.4);
        g.addColorStop(0, rgba(cs[2], 0.7)); g.addColorStop(1, cs[0]);
        ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
        for (const p of pts) {
          const a = 0.25 + 0.75 * Math.abs(Math.sin(t * (0.5 + p.s) + p.p));
          ctx.fillStyle = rgba(cs[1], a * (0.4 + p.r * 0.6));
          const r = (0.4 + p.r * 1.3) * (w / 960);
          ctx.beginPath(); ctx.arc(((p.x + t * 0.002) % 1) * w, p.y * h, r, 0, Math.PI * 2); ctx.fill();
        }
      });
    },
  },
];

/** Convierte la definición de un shader en un Generator. Miniaturas (canvas ≤ 320 px de ancho) usan el contexto compartido. */
function fromShader(d: ShaderGenDef): Generator {
  const keys = d.params.map(p => p.key);
  const own = d.params.filter(p => !['speed', 'scale', 'intensity', 'dim'].includes(p.key)).map(p => ({ key: p.key, min: p.min, max: p.max }));
  const def = { id: d.id, frag: d.frag, keys, colors: d.colors, own };
  return {
    id: d.id, name: d.name, category: d.category, description: d.description, origin: d.origin, preset: d.preset, shader: true, optionalColor3: d.optionalColor3, params: d.params, colors: d.colors,
    start: (c, v) => (c.width <= THUMB_MAX_W ? runThumb(c, def, v) : runShader(c, def, v)),
  };
}
GENERATORS.push(...SP_DEFS.map(fromShader), ...SHADER_DEFS.map(fromShader));

/** Looks del Estudio: un Generator por look, armado la primera vez que se pide (no van en la galería vieja). */
const estCache = new Map<string, Generator>();
const EST_PARAMS: GenParam[] = EST_SLIDERS.filter(s => s.key !== 'k1' && s.key !== 'k2').map(s => ({ key: s.key, label: s.label, min: s.min, max: s.max, step: s.step, default: s.def }));
function estGenerator(id: string): Generator {
  const look = findLook(id);
  const key = estId(look.id);
  let g = estCache.get(key);
  if (!g) {
    g = {
      id: key, name: nameOf(look), estudio: true, params: [...lookKnobs(look.id).map(k => ({ key: k.key, label: k.label, min: 0, max: 1, step: 0.05, default: 0.5 })), ...EST_PARAMS], colors: [], extra: { fin: String(EST_DEFAULTS.fin), pal: String(EST_DEFAULTS.pal) },
      start: (c, v) => (c.width <= THUMB_MAX_W ? runEstudioThumb(c, { ...v, look: look.id }) : runEstudio(c, { ...v, look: look.id })),
    };
    estCache.set(key, g);
  }
  return g;
}
export const ESTUDIO_COUNT = LOOKS.length;

export const findGenerator = (id: string) => (isEstudio(id) ? estGenerator(id) : GENERATORS.find(g => g.id === id) ?? GENERATORS[0]);
export const defaultsFor = (g: Generator): GenValues => ({
  ...(g.extra ?? {}),
  ...Object.fromEntries(g.params.map(p => [p.key, p.default])),
  ...Object.fromEntries(g.colors.map((c, i) => [`c${i + 1}`, c])),
});
export { INJ };
