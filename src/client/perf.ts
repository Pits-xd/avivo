// Rendimiento: modo liviano para computadores débiles y escala de la interfaz (se adapta a la pantalla).
// Las dos cosas son de ESTA computadora (localStorage), no de la congregación: cada máquina tiene su pantalla y su fuerza.

/* ---------- Modo liviano ---------- */

export type PerfMode = 'auto' | 'leve' | 'normal';
const PERF_KEY = 'avivo.perf';

export function getPerfMode(): PerfMode {
  try { const v = localStorage.getItem(PERF_KEY); if (v === 'leve' || v === 'normal') return v; } catch { /* sin almacenamiento */ }
  return 'auto';
}
export function setPerfMode(m: PerfMode) {
  try { localStorage.setItem(PERF_KEY, m); localStorage.removeItem(SLOW_KEY); } catch { /* nada */ }
  light = computeLight();
  window.dispatchEvent(new Event('avivo:perf'));
}

/** ¿Computador débil? Pocos núcleos o poca memoria (lo que el navegador deja saber). */
export function weakMachine(cores = navigator.hardwareConcurrency, mem = (navigator as { deviceMemory?: number }).deviceMemory): boolean {
  return (cores != null && cores <= 4) || (mem != null && mem <= 4);
}
/** Avivo notó que este computador se traba (ver watchSlowness): queda guardado y vale para todas sus ventanas. */
const SLOW_KEY = 'avivo.perfSlow';
export const slowDetected = () => { try { return localStorage.getItem(SLOW_KEY) === '1'; } catch { return false; } };
const computeLight = () => { const m = getPerfMode(); return m === 'leve' || (m === 'auto' && typeof navigator !== 'undefined' && (weakMachine() || slowDetected())); };
let light = typeof window !== 'undefined' ? computeLight() : false;
if (typeof window !== 'undefined') window.addEventListener('storage', e => { if (e.key === PERF_KEY || e.key === SLOW_KEY) { light = computeLight(); window.dispatchEvent(new Event('avivo:perf')); } });

/**
 * En automático: mira de a ratos (10 s cada minuto) si la página se traba. Si en dos ratos seguidos más de un cuarto
 * de los cuadros tardan más de 50 ms, pasa a liviano solo y lo recuerda. No mira todo el tiempo: mirar también gasta.
 */
export function watchSlowness(): () => void {
  if (typeof requestAnimationFrame === 'undefined') return () => {};
  let raf = 0, timer = 0, strikes = 0, stopped = false;
  const sample = () => {
    if (stopped || light || getPerfMode() !== 'auto') return;
    let prev = 0, frames = 0, bad = 0;
    const t0 = performance.now();
    const tick = (now: number) => {
      if (stopped) return;
      if (prev) { frames++; if (now - prev > 50) bad++; }
      prev = now;
      if (now - t0 < 10_000) { raf = requestAnimationFrame(tick); return; }
      const hidden = document.visibilityState !== 'visible';
      strikes = !hidden && frames > 40 && bad / frames > 0.25 ? strikes + 1 : 0;
      if (strikes >= 2) {
        try { localStorage.setItem(SLOW_KEY, '1'); } catch { /* nada */ }
        light = computeLight();
        window.dispatchEvent(new Event('avivo:perf'));
        return;
      }
      timer = window.setTimeout(sample, strikes ? 5_000 : 60_000);
    };
    raf = requestAnimationFrame(tick);
  };
  timer = window.setTimeout(sample, 15_000); // deja pasar el arranque (siempre es más pesado)
  return () => { stopped = true; cancelAnimationFrame(raf); clearTimeout(timer); };
}

/** Modo liviano activo (elegido o automático en un computador débil). */
export const isLight = () => light;

/**
 * Cuadros por segundo de un fondo animado según su tamaño. Los fondos se mueven despacio: 30 cuadros se ven igual
 * de suaves y gastan la mitad. Las vistas previas del operador (chicas) van a menos todavía.
 */
/** Página de una salida NDI: Electron la captura a 30 cuadros, más no sirve (se dibujaría para nadie). */
const ndiPage = typeof location !== 'undefined' && /[?&]ndi=1/.test(location.search);
/** ¿Esta página es una salida NDI? (se dibuja aunque "no se vea": la captura Electron). */
export const isNdiPage = () => ndiPage;
export function fpsFor(width: number): number {
  const preview = width <= 800;
  if (ndiPage) return preview ? 24 : 30;
  if (light) return preview ? 10 : 30;
  // Vistas previas del operador: el fondo se mueve despacio, 15 cuadros se ven igual de suaves en un monitor chico
  // (y son 3 a la vez: vista previa, en vivo y transmisión).
  return preview ? 15 : 60;
}

/** Resolución interna del fondo animado en el proyector (luego se estira a la pantalla; el fondo es suave). */
export const projectorBgRes = () => (light ? 960 : 1280);

/* ---------- Escala de la interfaz ---------- */

const SCALE_KEY = 'avivo.uiScale';
/** Tamaño de pantalla para el que está pensado el operador (en píxeles de la página). */
const BASE_W = 1500, BASE_H = 840;
export const SCALE_MIN = 0.7, SCALE_MAX = 1.3;
const round = (v: number) => Math.round(v * 20) / 20; // de 5 en 5 %

/** Escala automática: más chica en notebooks (todo entra), más grande en monitores grandes (se lee mejor). */
export function autoScale(w: number, h: number): number {
  const s = Math.min(w / BASE_W, h / BASE_H);
  // Hasta Full HD queda al 100 % (como siempre); solo pantallas 2K/4K agrandan, con tope de 120 %.
  const v = s <= 1 ? s : s <= 1.3 ? 1 : Math.min(1.2, 1 + (s - 1.3));
  return round(Math.max(SCALE_MIN, v));
}
/** 'auto' o un número fijo (0.7…1.3). */
export function getUiScale(): 'auto' | number {
  try {
    const v = localStorage.getItem(SCALE_KEY);
    const n = v ? Number(v) : NaN;
    if (Number.isFinite(n) && n >= SCALE_MIN && n <= SCALE_MAX) return n;
  } catch { /* nada */ }
  return 'auto';
}
let zoom = 1;
/** Zoom aplicado ahora a la página del operador. */
export const uiZoom = () => zoom;
/** Coordenada del puntero (píxeles reales de la ventana) → píxeles de la página escalada. */
export const toPage = (v: number) => v / zoom;
/** Ancho y alto de la ventana en píxeles de la página escalada (para no salirse al ubicar menús). */
export const pageW = () => (typeof window === 'undefined' ? 1920 : window.innerWidth / zoom);
export const pageH = () => (typeof window === 'undefined' ? 1080 : window.innerHeight / zoom);

/** Aplica la escala (la elegida o la automática según el tamaño de la ventana). */
export function applyUiScale() {
  const s = getUiScale();
  const next = s === 'auto' ? autoScale(window.innerWidth, window.innerHeight) : s;
  zoom = next;
  document.documentElement.style.zoom = next === 1 ? '' : String(next);
  window.dispatchEvent(new Event('avivo:uiscale'));
}
export function setUiScale(s: 'auto' | number) {
  try { if (s === 'auto') localStorage.removeItem(SCALE_KEY); else localStorage.setItem(SCALE_KEY, String(round(Math.max(SCALE_MIN, Math.min(SCALE_MAX, s))))); } catch { /* nada */ }
  applyUiScale();
}
/** Ctrl + / Ctrl − / Ctrl 0. */
export function stepUiScale(dir: 1 | -1 | 0) {
  if (dir === 0) return setUiScale('auto');
  setUiScale(round(zoom + dir * 0.05));
}
/** Escala del operador: se aplica al abrir y cada vez que cambia el tamaño de la ventana (si está en automático). */
export function startUiScale(): () => void {
  applyUiScale();
  let t = 0;
  const onResize = () => { clearTimeout(t); t = window.setTimeout(() => { if (getUiScale() === 'auto') applyUiScale(); }, 120); };
  window.addEventListener('resize', onResize);
  return () => { window.removeEventListener('resize', onResize); document.documentElement.style.zoom = ''; zoom = 1; };
}
