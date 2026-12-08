// Motor de los estilos animados de la letra: un solo reloj (requestAnimationFrame, ~30 cuadros/s) para todos los textos
// y paredes en pantalla. Pone las variables CSS (--fx-t tiempo, --fx-m música), calcula las sombras que cambian y pinta las paredes.
import { useEffect, useLayoutEffect, useRef, type RefObject } from 'react';
import type { Slide } from '../../../shared/types';
import type { ThemeFx, ThemeText } from '../../../shared/theme';
import { acquireAudioDemand, getAudioLevel } from '../../backgrounds/audioLevel';
import { findTextFx, type ShadowFn, type TextFxDef } from './catalog';
import { WALLS, type WallCtx } from './walls';
import './textfx.css';

// ---------------------------------------------------------------- sombras

function rgb(hex: string): [number, number, number] {
  const h = hex.replace('#', '');
  const f = h.length === 3 ? h.split('').map(x => x + x).join('') : h.padEnd(6, '0');
  return [parseInt(f.slice(0, 2), 16) || 0, parseInt(f.slice(2, 4), 16) || 0, parseInt(f.slice(4, 6), 16) || 0];
}
const rgba = (hex: string, a: number) => { const [r, g, b] = rgb(hex); return `rgba(${r},${g},${b},${Math.max(0, Math.min(1, a)).toFixed(3)})`; };
const hash = (n: number) => { const s = Math.sin(n * 91.345) * 47453.5453; return s - Math.floor(s); };
const px = (n: number) => `${n.toFixed(1)}px`;

/** Rayos: muchas sombras escalonadas en una dirección, cada vez más tenues. */
function rays(dx: number, dy: number, n: number, color: (i: number) => string) {
  const out: string[] = [];
  for (let i = 1; i <= n; i++) out.push(`${px(dx * i * 3)} ${px(dy * i * 3)} ${px(i * 0.6)} ${color(i)}`);
  return out.join(', ');
}

export const SHADOWS: Record<string, ShadowFn> = {
  tubo: (t, m, a, c) => {
    const f = 0.82 + 0.18 * hash(Math.floor(t * 18)) + m * 0.3;
    return `0 0 ${px(3 + 5 * a)} ${rgba(c, f)}, 0 0 ${px(16 * a + 4)} ${rgba(c, 0.8 * f)}, 0 0 ${px(42 * a)} ${rgba(c, 0.5 * f)}`;
  },
  vela: (t, m, a) => {
    const n = 0.72 + 0.28 * (Math.sin(t * 7.3) * 0.5 + Math.sin(t * 13.1) * 0.3 + Math.sin(t * 3.7) * 0.2) + m * 0.3;
    return `0 0 ${px(4 + 10 * n * a)} rgba(255,214,130,${(0.9 * n).toFixed(2)}), 0 0 ${px(28 * n * a + 6)} rgba(255,150,60,${(0.7 * n).toFixed(2)}), 0 ${px(-6 * n)} ${px(60 * n * a)} rgba(255,110,30,0.45)`;
  },
  neon: (t, m, a, c) => {
    const f = t < 1.3 ? (hash(Math.floor(t * 14)) > 0.45 ? 1 : 0.15) : 0.92 + 0.08 * Math.sin(t * 40) + m * 0.2;
    return `0 0 2px rgba(255,255,255,${f.toFixed(2)}), 0 0 ${px(7 * a + 3)} ${rgba(c, f)}, 0 0 ${px(18 * a + 4)} ${rgba(c, f)}, 0 0 ${px(42 * a)} ${rgba(c, 0.9 * f)}, 0 0 ${px(80 * a)} ${rgba(c, 0.6 * f)}`;
  },
  respirar: (t, m, a, c) => {
    const b = Math.min(1.4, 0.5 + 0.5 * Math.sin(t * 1.5) + m);
    return `0 0 ${px((6 + 34 * b) * a + 2)} ${rgba(c, 0.45 + 0.4 * b)}, 0 0 ${px((20 + 60 * b) * a)} ${rgba(c, 0.3 * b)}`;
  },
  contraluz: (t, m, a, c) => {
    const x = Math.cos(t * 0.9) * 5, y = Math.sin(t * 0.9) * 3;
    return `${px(x)} ${px(y)} 1px ${rgba(c, 1)}, ${px(-x)} ${px(-y)} 1px ${rgba(c, 0.8)}, 0 0 ${px(10 * a + 3)} ${rgba(c, 0.9)}, 0 0 ${px(34 * a + m * 30)} ${rgba(c, 0.7)}`;
  },
  espectro: (t, m, a) => {
    const d = (2 + 9 * a) * (0.6 + 0.4 * Math.sin(t * 2.2)) + m * 14;
    return `${px(-d)} 0 0 rgba(255,40,90,0.85), ${px(d)} 0 0 rgba(30,220,255,0.85), 0 ${px(d * 0.4)} 0 rgba(255,230,40,0.35)`;
  },
  'raios-baixo': (t, m, a, c) => { const n = Math.round(8 + 22 * a); return rays(0, 1, n, i => rgba(c, (1 - i / n) * (0.5 + m * 0.4))); },
  'raios-giro': (t, m, a, c) => { const n = Math.round(8 + 20 * a); const k = t * 0.8; return rays(Math.cos(k), Math.sin(k), n, i => rgba(c, (1 - i / n) * (0.5 + m * 0.4))); },
  'raios-cores': (t, m, a) => {
    const n = Math.round(10 + 22 * a);
    const k = 0.9 + Math.sin(t * 0.6) * 0.5;
    return rays(Math.cos(k), Math.sin(k), n, i => `hsla(${Math.round((t * 70 + i * 13) % 360)},90%,62%,${((1 - i / n) * (0.55 + m * 0.4)).toFixed(3)})`);
  },
};

// ---------------------------------------------------------------- reloj compartido

interface TextEntry { kind: 'text'; el: HTMLElement; def: TextFxDef; fx: ThemeFx; t0: number }
interface WallEntry { kind: 'wall'; el: HTMLCanvasElement; def: TextFxDef; fx: ThemeFx; t0: number; W: number; H: number; words: string[]; phrase: string; font: (px: number) => string; color: string }
type Entry = TextEntry | WallEntry;

const entries = new Set<Entry>();
let raf = 0, lastFrame = 0, level = 0;
let audioRelease: (() => void) | null = null;

function syncAudio() {
  const want = [...entries].some(e => e.fx.music > 0);
  if (want && !audioRelease) audioRelease = acquireAudioDemand();
  if (!want && audioRelease) { audioRelease(); audioRelease = null; }
}

function frame(now: number) {
  raf = entries.size ? requestAnimationFrame(frame) : 0;
  if (now - lastFrame < 31) return; // ~30 cuadros/s alcanza y cuida las PCs débiles
  lastFrame = now;
  level += (getAudioLevel() - level) * 0.35;
  for (const e of entries) {
    const t = ((now - e.t0) / 1000) * (e.fx.speed || 1);
    const m = e.fx.music > 0 ? Math.min(1, level * e.fx.music * 1.6) : 0;
    if (e.kind === 'text') paintText(e, t, m); else paintWall(e, t, m);
  }
}

function add(e: Entry) {
  entries.add(e); syncAudio();
  if (!raf) raf = requestAnimationFrame(frame);
  return () => { entries.delete(e); syncAudio(); };
}

function paintText(e: TextEntry, t: number, m: number) {
  const s = e.el.style;
  s.setProperty('--fx-t', t.toFixed(3));
  s.setProperty('--fx-m', m.toFixed(3));
  const fn = e.def.shadow ? SHADOWS[e.def.shadow] : undefined;
  if (fn) s.setProperty('text-shadow', fn(t, m, e.fx.amount, e.fx.color), 'important');
  if (e.def.shake) {
    const k = (m > 0 ? m : 0.25 + 0.25 * Math.max(0, Math.sin(t * 6.3))) * (4 + 14 * e.fx.amount);
    s.transform = `translate(${((hash(t * 37) - 0.5) * k).toFixed(1)}px, ${((hash(t * 53 + 1) - 0.5) * k).toFixed(1)}px)`;
  }
}

function paintWall(e: WallEntry, t: number, m: number) {
  const c = e.el;
  const r = c.getBoundingClientRect();
  if (!r.width || !r.height) return;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const w = Math.min(1920, Math.round(r.width * dpr)), h = Math.round(w * (e.H / e.W));
  if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
  const g = c.getContext('2d');
  if (!g) return;
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.clearRect(0, 0, w, h);
  g.setTransform(w / e.W, 0, 0, h / e.H, 0, 0);
  const painter = e.def.wall ? WALLS[e.def.wall] : undefined;
  if (!painter) return;
  const ctx: WallCtx = { g, W: e.W, H: e.H, t, m, words: e.words, phrase: e.phrase, font: e.font, color: e.color, alpha: 0.06 + 0.4 * e.fx.amount };
  g.save(); painter(ctx); g.restore();
}

// ---------------------------------------------------------------- uso desde React

/** Engancha el texto de una diapositiva al reloj (clase, variables y sombra de su estilo). */
export function useTextFx(ref: RefObject<HTMLElement | null>, fx: ThemeFx | undefined) {
  const def = findTextFx(fx?.id);
  const key = fx ? `${fx.id}|${fx.amount}|${fx.speed}|${fx.music}|${fx.color}` : '';
  useEffect(() => {
    const el = ref.current;
    if (!el || !def || !fx || def.family === 'pared') return;
    el.style.setProperty('--fx-a', String(fx.amount));
    el.style.setProperty('--fx-c', fx.color);
    el.style.setProperty('--fx-k', String(1 / Math.max(0.2, fx.speed || 1)));
    const off = add({ kind: 'text', el, def, fx, t0: performance.now() });
    return () => { off(); el.style.removeProperty('text-shadow'); el.style.transform = ''; };
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  return def && def.family !== 'pared' ? def : undefined;
}

/** Palabras de la diapositiva (sin puntuación suelta) para las paredes. */
export function wallWords(slide: Slide, upper: boolean): string[] {
  const w = slide.lines.join(' ').split(/\s+/).map(x => x.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '')).filter(x => x.length > 0);
  const out = (w.length ? w : ['Avivo']).map(x => (upper ? x.toUpperCase() : x));
  return out;
}

/** Pared de palabras detrás de la letra (ocupa todo el escenario W×H). */
export function WordWall({ slide, text, W, H }: { slide: Slide; text: ThemeText; W: number; H: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const fx = text.fx;
  const def = findTextFx(fx?.id);
  const words = wallWords(slide, text.uppercase);
  const key = `${fx?.id}|${fx?.amount}|${fx?.speed}|${fx?.music}|${fx?.color}|${words.join(' ')}|${W}x${H}|${text.font}|${text.weight}`;
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || !def?.wall || !fx) return;
    const font = (p: number) => `${text.italic ? 'italic ' : ''}${text.weight} ${Math.max(4, p).toFixed(1)}px ${text.font}, Montserrat, sans-serif`;
    return add({ kind: 'wall', el, def, fx, t0: performance.now() - 4000, W, H, words, phrase: words.join(' '), font, color: fx.color });
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!def?.wall) return null;
  return <canvas ref={ref} className="tfx-wall" style={{ position: 'absolute', left: 0, top: 0, width: W, height: H, pointerEvents: 'none' }} />;
}

/** Prueba en consola: cuántos estilos hay y si cada uno tiene con qué dibujarse. */
export function probarEstilos() {
  return import('./catalog').then(({ TEXT_FX }) => TEXT_FX.filter(d => (d.wall && !WALLS[d.wall]) || (d.shadow && !SHADOWS[d.shadow])).map(d => d.id));
}

if (typeof window !== 'undefined') (window as unknown as { avivoLetra?: object }).avivoLetra = { probar: probarEstilos };
