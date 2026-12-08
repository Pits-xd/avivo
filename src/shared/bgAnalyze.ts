// "Fondo a partir de una imagen o un video": se analiza la referencia (colores, luz, composición y movimiento)
// y se elige el generador de Avivo que más se le parece, con sus colores y parámetros. La imagen no se usa como fondo:
// solo sirve para entender su estilo. Todo es puro (sin canvas): recibe píxeles RGBA ya reducidos (p. ej. 96×54).

export interface Frame { data: Uint8ClampedArray | number[]; w: number; h: number }
export interface Swatch { hex: string; share: number; lum: number; sat: number; hue: number }

export interface BgFeatures {
  palette: Swatch[];          // de más a menos presente
  lum: number;                // brillo medio 0..1
  contrast: number;           // desvío del brillo 0..~0.5
  sat: number;                // saturación media 0..1
  hueSpread: number;          // cuántos tonos distintos (0 = uno, 1 = muchos)
  edges: number;              // cantidad de bordes 0..1
  horiz: number; vert: number; diag: number; // reparto de la orientación de los bordes (suman 1)
  coherence: number;          // qué tan dominante es una orientación 0..1
  centerGlow: number;         // centro más claro que los bordes (−1..1)
  topLight: number;           // arriba más claro que abajo (−1..1)
  lightY: number;             // altura de la zona más clara 0 (arriba) .. 1 (abajo)
  spots: number;              // densidad de puntitos brillantes 0..1
  spotSize: number;           // tamaño medio de esos puntos (px de la imagen reducida)
  bands: number;              // bandas horizontales (filas distintas, columnas parecidas) 0..1
  detail: number;             // textura fina 0..1
  motion: number;             // movimiento entre cuadros 0..1 (0 en una imagen)
  flowX: number; flowY: number; // dirección media del movimiento (px por cuadro, + = derecha / abajo)
  twinkle: number;            // parpadeo de los puntos brillantes 0..1
  isVideo: boolean;
}

const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const hex2 = (n: number) => Math.round(clamp(n, 0, 255)).toString(16).padStart(2, '0');
export const toHex = (r: number, g: number, b: number) => `#${hex2(r)}${hex2(g)}${hex2(b)}`;

function rgbToHsl(r: number, g: number, b: number) {
  r /= 255; g /= 255; b /= 255;
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2;
  if (mx === mn) return { h: 0, s: 0, l };
  const d = mx - mn;
  const s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn);
  const h = mx === r ? ((g - b) / d + (g < b ? 6 : 0)) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return { h: h * 60, s, l };
}
const luma = (r: number, g: number, b: number) => (0.299 * r + 0.587 * g + 0.114 * b) / 255;

/** Paleta por k-means (k colores, arranque determinista: el más presente y luego los más lejanos). */
export function palette(frames: Frame[], k = 5): Swatch[] {
  const px: number[][] = [];
  for (const f of frames) {
    const step = Math.max(1, Math.floor((f.w * f.h) / 2500)); // ~2500 muestras por cuadro
    for (let i = 0; i < f.w * f.h; i += step) px.push([f.data[i * 4], f.data[i * 4 + 1], f.data[i * 4 + 2]]);
  }
  if (!px.length) return [];
  const d2 = (a: number[], b: number[]) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2;
  const mean = [0, 1, 2].map(c => px.reduce((s, p) => s + p[c], 0) / px.length);
  const cents: number[][] = [px.reduce((best, p) => (d2(p, mean) < d2(best, mean) ? p : best), px[0])];
  while (cents.length < k) {
    let far = px[0], fd = -1;
    for (const p of px) { const m = Math.min(...cents.map(c => d2(p, c))); if (m > fd) { fd = m; far = p; } }
    if (fd <= 0) break;
    cents.push([...far]);
  }
  let assign = new Array(px.length).fill(0);
  for (let it = 0; it < 10; it++) {
    assign = px.map(p => { let bi = 0, bd = Infinity; cents.forEach((c, i) => { const d = d2(p, c); if (d < bd) { bd = d; bi = i; } }); return bi; });
    for (let c = 0; c < cents.length; c++) {
      const mine = px.filter((_, i) => assign[i] === c);
      if (mine.length) cents[c] = [0, 1, 2].map(j => mine.reduce((s, p) => s + p[j], 0) / mine.length);
    }
  }
  const counts = cents.map((_, c) => assign.filter(a => a === c).length);
  return cents.map((c, i) => {
    const { h, s } = rgbToHsl(c[0], c[1], c[2]);
    return { hex: toHex(c[0], c[1], c[2]), share: counts[i] / px.length, lum: luma(c[0], c[1], c[2]), sat: s, hue: h };
  }).filter(s => s.share > 0).sort((a, b) => b.share - a.share);
}

/** Brillo de un cuadro como matriz plana 0..1. */
function lumaOf(f: Frame): Float32Array {
  const out = new Float32Array(f.w * f.h);
  for (let i = 0; i < out.length; i++) out[i] = luma(f.data[i * 4], f.data[i * 4 + 1], f.data[i * 4 + 2]);
  return out;
}

/** Desplazamiento global (dx, dy) entre dos cuadros, buscando en ±r píxeles. */
function shift(a: Float32Array, b: Float32Array, w: number, h: number, r = 3): [number, number] {
  let best: [number, number] = [0, 0], bd = Infinity;
  for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
    let s = 0, n = 0;
    for (let y = r; y < h - r; y += 2) for (let x = r; x < w - r; x += 2) { s += Math.abs(a[y * w + x] - b[(y + dy) * w + (x + dx)]); n++; }
    const v = s / n + (Math.abs(dx) + Math.abs(dy)) * 1e-4; // a igualdad, el menor movimiento
    if (v < bd) { bd = v; best = [dx, dy]; }
  }
  return best;
}

export function analyze(frames: Frame[]): BgFeatures {
  const f0 = frames[0];
  const { w, h } = f0;
  const L = lumaOf(f0);
  const n = w * h;
  let sum = 0, sum2 = 0, satSum = 0;
  for (let i = 0; i < n; i++) {
    sum += L[i]; sum2 += L[i] * L[i];
    satSum += rgbToHsl(f0.data[i * 4], f0.data[i * 4 + 1], f0.data[i * 4 + 2]).s;
  }
  const lum = sum / n, contrast = Math.sqrt(Math.max(0, sum2 / n - lum * lum)), sat = satSum / n;

  // Bordes (Sobel) y su orientación.
  let eSum = 0, hz = 0, vt = 0, dg = 0, hf = 0;
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    const p = (yy: number, xx: number) => L[yy * w + xx];
    const gx = p(y - 1, x + 1) + 2 * p(y, x + 1) + p(y + 1, x + 1) - p(y - 1, x - 1) - 2 * p(y, x - 1) - p(y + 1, x - 1);
    const gy = p(y + 1, x - 1) + 2 * p(y + 1, x) + p(y + 1, x + 1) - p(y - 1, x - 1) - 2 * p(y - 1, x) - p(y - 1, x + 1);
    const m = Math.hypot(gx, gy);
    eSum += m;
    if (m > 0.08) {
      const a = Math.abs(Math.atan2(gy, gx)) * 180 / Math.PI; // 0 = borde vertical, 90 = borde horizontal
      if (a < 22.5 || a > 157.5) vt += m; else if (a > 67.5 && a < 112.5) hz += m; else dg += m;
    }
    const blur = (p(y - 1, x) + p(y + 1, x) + p(y, x - 1) + p(y, x + 1)) / 4;
    hf += Math.abs(p(y, x) - blur);
  }
  const inner = (w - 2) * (h - 2);
  const edges = clamp(eSum / inner / 1.2);
  const ot = hz + vt + dg || 1;
  const horiz = hz / ot, vert = vt / ot, diag = dg / ot;
  const coherence = clamp((Math.max(horiz, vert, diag) - 1 / 3) * 1.5);
  const detail = clamp(hf / inner * 12);

  // Luz: centro vs bordes, arriba vs abajo, y altura de lo más claro.
  let cS = 0, cN = 0, bS = 0, bN = 0, top = 0, bot = 0, tN = 0;
  const rowMean = new Float32Array(h), colMean = new Float32Array(w);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const v = L[y * w + x];
    const dx = (x / (w - 1) - 0.5) * 2, dy = (y / (h - 1) - 0.5) * 2;
    const r = Math.hypot(dx, dy);
    if (r < 0.5) { cS += v; cN++; } else if (r > 0.95) { bS += v; bN++; }
    if (y < h / 3) { top += v; tN++; } else if (y >= (2 * h) / 3) bot += v;
    rowMean[y] += v / w; colMean[x] += v / h;
  }
  const centerGlow = clamp((cS / (cN || 1) - bS / (bN || 1)) * 2, -1, 1);
  const topLight = clamp((top / (tN || 1) - bot / (tN || 1)) * 2, -1, 1);
  let lightRow = 0;
  for (let y = 0; y < h; y++) if (rowMean[y] > rowMean[lightRow]) lightRow = y;
  const lightY = lightRow / (h - 1);
  const varOf = (a: Float32Array) => { const m = a.reduce((s, v) => s + v, 0) / a.length; return a.reduce((s, v) => s + (v - m) ** 2, 0) / a.length; };
  const rv = varOf(rowMean), cv = varOf(colMean);
  const bands = clamp((rv - cv) / (rv + cv + 1e-4)) * clamp(Math.sqrt(rv) * 6);

  // Puntitos brillantes (estrellas, bokeh, chispas).
  const spotsOf = (LL: Float32Array) => {
    let count = 0, bright = 0;
    const thr = Math.max(0.45, lum + 2 * contrast);
    for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
      const v = LL[y * w + x];
      if (v < thr) continue;
      bright++;
      let max = true;
      for (let yy = -1; yy <= 1 && max; yy++) for (let xx = -1; xx <= 1; xx++) if ((yy || xx) && LL[(y + yy) * w + x + xx] >= v) { max = false; break; }
      if (max) count++;
    }
    return { count, bright };
  };
  const sp = spotsOf(L);
  const spots = clamp((sp.count / inner) * 40);
  const spotSize = sp.count ? sp.bright / sp.count : 0;

  // Movimiento (video): diferencia entre cuadros, dirección y parpadeo.
  let motion = 0, fx = 0, fy = 0, twinkle = 0;
  const isVideo = frames.length > 1;
  if (isVideo) {
    const Ls = frames.map(lumaOf);
    let diff = 0;
    const counts: number[] = [];
    for (let i = 1; i < Ls.length; i++) {
      let d = 0;
      for (let j = 0; j < n; j++) d += Math.abs(Ls[i][j] - Ls[i - 1][j]);
      diff += d / n;
      const [dx, dy] = shift(Ls[i - 1], Ls[i], w, h);
      fx += dx; fy += dy;
    }
    for (const LL of Ls) counts.push(spotsOf(LL).count);
    const k = Ls.length - 1;
    motion = clamp((diff / k) * 9);
    fx /= k; fy /= k;
    const cm = counts.reduce((s, v) => s + v, 0) / counts.length;
    twinkle = cm > 2 ? clamp(Math.sqrt(counts.reduce((s, v) => s + (v - cm) ** 2, 0) / counts.length) / cm * 3) : 0;
  }

  const pal = palette(frames);
  const vivid = pal.filter(s => s.sat > 0.25 && s.share > 0.04);
  let spread = 0;
  for (let i = 0; i < vivid.length; i++) for (let j = i + 1; j < vivid.length; j++) {
    const d = Math.abs(vivid[i].hue - vivid[j].hue);
    spread = Math.max(spread, Math.min(d, 360 - d) / 180);
  }
  return { palette: pal, lum, contrast, sat, hueSpread: spread, edges, horiz, vert, diag, coherence, centerGlow, topLight, lightY,
    spots, spotSize, bands, detail, motion, flowX: fx, flowY: fy, twinkle, isVideo };
}

/* ---------- Elegir el generador ---------- */

export interface GenInfo { id: string; colors: string[]; params: { key: string; min: number; max: number; step: number; default: number }[]; optionalColor3?: string }
export interface Suggestion { gen: string; values: Record<string, number | string>; score: number; why: string[] }

type Why = [string, string]; // [pt, es]
/** Puntaje de cada generador nativo según lo que se vio (cuanto más alto, más se parece). */
function scores(f: BgFeatures): Record<string, { s: number; why: Why[] }> {
  const smooth = 1 - f.edges, dark = 1 - f.lum;
  const why = (pt: string, es: string): Why => [pt, es];
  const W: Record<string, { s: number; why: Why[] }> = {
    'estrellas-paralaje': { s: f.spots * 2.2 * dark * (f.spotSize < 4 ? 1 : 0.5) * (1 - f.coherence) + f.twinkle * 0.5, why: [why('pontinhos de luz pequenos no escuro', 'puntitos de luz pequeños en lo oscuro')] },
    'bokeh-suave': { s: f.spots * 1.6 * (f.spotSize >= 3 ? 1.2 : 0.6) * (0.5 + smooth) * (1 - f.coherence), why: [why('luzes redondas e desfocadas', 'luces redondas y desenfocadas')] },
    'lluvia-luz': { s: f.vert * 1.4 * f.coherence * dark + (f.isVideo && f.flowY > 0.4 ? 0.6 : 0), why: [why('riscos de luz verticais', 'trazos de luz verticales')] },
    'rayos': { s: clamp(f.topLight) * 1.2 + f.diag * 0.5 * f.coherence + clamp(f.centerGlow) * 0.2, why: [why('luz forte vindo de cima, em raios', 'luz fuerte desde arriba, en rayos')] },
    'luz-serena': { s: clamp(f.topLight) * 0.9 * smooth + 0.1, why: [why('luz suave e difusa de cima', 'luz suave y difusa desde arriba')] },
    'respiracion': { s: clamp(f.centerGlow) * 1.5 * smooth, why: [why('brilho no centro e bordas escuras', 'brillo en el centro y bordes oscuros')] },
    'aurora': { s: f.bands * 1.6 * dark * (0.4 + f.sat), why: [why('faixas de cor horizontais no escuro', 'franjas de color horizontales en lo oscuro')] },
    'ondas-suaves': { s: f.bands * 1.3 * smooth * (0.3 + f.lum), why: [why('faixas suaves e ondulantes', 'franjas suaves y ondulantes')] },
    'lineas-ondas': { s: f.horiz * f.coherence * 1.6 * (0.3 + f.edges), why: [why('linhas horizontais marcadas', 'líneas horizontales marcadas')] },
    'perspectiva': { s: f.diag * f.coherence * 1.5 * (0.3 + f.edges), why: [why('linhas em diagonal, com profundidade', 'líneas en diagonal, con profundidad')] },
    'grilla': { s: Math.min(f.horiz, f.vert) * 2.4 * (1 - f.diag) * (0.3 + f.edges), why: [why('linhas que se cruzam (grade)', 'líneas que se cruzan (cuadrícula)')] },
    'contorno': { s: f.edges * (1 - f.coherence) * 1.1 * (0.5 + f.detail) * clamp(f.diag * 2.5), why: [why('muitas curvas e contornos', 'muchas curvas y contornos')] },
    'mesh': { s: smooth * 0.8 * (0.3 + f.hueSpread) * (0.3 + f.sat), why: [why('manchas de cor suaves que se misturam', 'manchas de color suaves que se mezclan')] },
    'nubes': { s: (0.4 + f.detail) * 0.7 * (1 - f.sat) * (0.5 + smooth), why: [why('textura de névoa ou nuvens, pouca cor', 'textura de niebla o nubes, poco color')] },
    'fluido': { s: f.detail * 0.9 * (0.4 + f.sat) * (1 - f.coherence), why: [why('formas orgânicas que escorrem', 'formas orgánicas que fluyen')] },
    'plasma': { s: f.sat * f.contrast * 3 * (0.4 + f.detail), why: [why('cores vivas e contraste alto', 'colores vivos y contraste alto')] },
    'degradado': { s: smooth * 0.5 * (1 - f.detail) * (1 - f.spots), why: [why('degradê simples', 'degradado simple')] },
  };
  return W;
}

const norm01 = (p: GenInfo['params'][number], t: number) => {
  const v = p.min + (p.max - p.min) * clamp(t);
  return Number((Math.round(v / p.step) * p.step).toFixed(4));
};

/** Colores para el generador: el más oscuro de la referencia va donde el generador tiene su "Fondo"; el resto, del más vivo al menos. */
export function assignColors(g: GenInfo, pal: Swatch[]): Record<string, string> {
  const out: Record<string, string> = {};
  if (!pal.length) return out;
  const lumHex = (h: string) => { const n = parseInt(h.slice(1, 7), 16); return luma((n >> 16) & 255, (n >> 8) & 255, n & 255); };
  const slots = g.colors.length + (g.optionalColor3 && g.colors.length === 2 ? 1 : 0);
  const bi = g.colors.reduce((b, c, i) => (lumHex(c) < lumHex(g.colors[b]) ? i : b), 0);
  const byDark = [...pal].sort((a, b) => a.lum - b.lum);
  // Fondo: oscuro y presente; si la referencia es muy clara, se oscurece para que el texto se lea.
  const bgSw = byDark.find(s => s.share > 0.08) ?? byDark[0];
  out[`c${bi + 1}`] = darken(bgSw.hex, bgSw.lum > 0.35 ? 0.35 / bgSw.lum : 1);
  const rest = pal.filter(s => s !== bgSw).sort((a, b) => (b.sat * 0.7 + b.share) - (a.sat * 0.7 + a.share));
  let k = 0;
  for (let i = 0; i < slots; i++) {
    if (i === bi) continue;
    const sw = rest[k++] ?? rest[rest.length - 1] ?? bgSw;
    out[`c${i + 1}`] = sw.lum < 0.25 ? lighten(sw.hex, 0.35) : sw.hex;
  }
  return out;
}
function darken(hex: string, f: number) { const n = parseInt(hex.slice(1, 7), 16); return toHex(((n >> 16) & 255) * f, ((n >> 8) & 255) * f, (n & 255) * f); }
function lighten(hex: string, t: number) { const n = parseInt(hex.slice(1, 7), 16); const m = (c: number) => c + (255 - c) * t; return toHex(m((n >> 16) & 255), m((n >> 8) & 255), m(n & 255)); }

/** Parámetros del generador según el movimiento, la luz y la composición. Solo se tocan los que existen. */
export function tuneParams(g: GenInfo, f: BgFeatures): Record<string, number> {
  const out: Record<string, number> = {};
  const has = (k: string) => g.params.find(p => p.key === k);
  const set = (k: string, t: number) => { const p = has(k); if (p) out[k] = norm01(p, t); };
  // Velocidad: una imagen da algo tranquilo; un video, según cuánto se mueve.
  set('speed', f.isVideo ? 0.12 + f.motion * 0.6 : 0.22);
  set('intensity', 0.35 + f.sat * 0.35 + f.contrast * 0.5);
  set('scale', 0.55 - (f.detail - 0.4) * 0.5);
  // Oscurecer: lo justo para que el texto se lea sobre lo más claro.
  set('dim', clamp((f.lum - 0.22) * 1.4, 0, 0.55) / ((has('dim')?.max ?? 0.9) || 0.9));
  const amount = clamp(f.spots * 1.5 + f.edges * 0.6);
  for (const k of ['density', 'count', 'columns', 'lines', 'blobs', 'ribbons', 'levels', 'rays', 'segments', 'bands', 'cells']) set(k, 0.3 + amount * 0.5);
  for (const k of ['softness', 'feather', 'blur', 'haze']) set(k, 0.35 + (1 - f.edges) * 0.5);
  set('twinkle', 0.2 + f.twinkle * 0.8);
  set('glow', 0.3 + clamp(f.centerGlow) * 0.6);
  set('halo', 0.3 + clamp(f.centerGlow) * 0.6);
  set('originY', f.lightY);
  set('height', 1 - f.lightY);
  if (f.isVideo && (Math.abs(f.flowX) > 0.2 || Math.abs(f.flowY) > 0.2)) {
    set('driftX', 0.5 + clamp(f.flowX / 3, -0.5, 0.5));
    set('driftY', 0.5 + clamp(f.flowY / 3, -0.5, 0.5));
    set('drift', 0.3 + clamp(Math.hypot(f.flowX, f.flowY) / 3) * 0.6);
    set('slant', 0.5 + clamp(f.flowX / Math.max(0.5, Math.abs(f.flowY)) / 4, -0.5, 0.5));
  }
  return out;
}

/** Las mejores sugerencias (la primera es la recomendada). */
export function suggest(f: BgFeatures, gens: GenInfo[], n = 4): Suggestion[] {
  const sc = scores(f);
  return gens.filter(g => sc[g.id])
    .map(g => ({ g, s: sc[g.id].s, why: sc[g.id].why }))
    .sort((a, b) => b.s - a.s)
    .slice(0, n)
    .map(({ g, s, why }) => ({ gen: g.id, score: Number(s.toFixed(3)), why: why.map(([pt, es]) => `${pt}|${es}`), values: { ...tuneParams(g, f), ...assignColors(g, f.palette) } }));
}
