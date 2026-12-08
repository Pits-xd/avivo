// Motor WebGL pequeño para los generadores de fondo (fragment shaders propios, GLSL ES 1.0).
// - Un triángulo de pantalla completa y un fragment shader con un prelude común (uniforms + helpers).
// - Renderiza a canvas.width x canvas.height (no depende del devicePixelRatio): quien lo usa elige la resolución.
// - Maneja la pérdida de contexto y libera los recursos de la GPU en stop().
// - Sin WebGL: dibuja un degradado simple c1 -> c2 con Canvas 2D.
// - Miniaturas (canvas chicos): un solo contexto WebGL compartido; solo ~6 animan a la vez (los visibles), el resto queda con un cuadro fijo.

import { audioMod, smoothLevel, type OwnRange } from '../../shared/audioReactive';
import { getAudioLevel } from './audioLevel';
import { fpsFor } from '../perf';
import { watchShowing } from './showing';

type Values = Record<string, number | string>;

/** Parámetros comunes: ya están declarados en el prelude, no se repiten como uniform propio. */
const COMMON_KEYS = ['speed', 'scale', 'intensity', 'dim'];

export interface ShaderDef {
  id: string;
  /** Cuerpo del shader: debe definir `vec3 effect(vec2 uv, vec2 p)`. */
  frag: string;
  /** Claves de los parámetros propios (cada una pasa a ser `uniform float u_<clave>`). */
  keys: string[];
  /** Colores por defecto c1..c3 (hex). */
  colors: string[];
  /** Rango de los parámetros propios (en orden): destinos "1º/2º parâmetro" del áudio-reativo. */
  own?: OwnRange[];
}

// ---------------------------------------------------------------- GLSL

const VERT = `attribute vec2 a_pos;
void main(){ gl_Position = vec4(a_pos, 0.0, 1.0); }`;

/**
 * Prelude común. Convenciones para `effect`:
 *  - uv: 0..1 (y hacia arriba).  p: centrado, y en -1..1, x en -ASP..ASP.
 *  - u_time ya incluye la velocidad (se acumula tiempo*speed en JS).
 *  - u_scale: más grande = más detalle. u_intensity: cuánta luz emite el efecto.
 *  - u_c1 = fondo profundo, u_c2 = color medio, u_c3 = brillo / acento.
 */
const PRELUDE = `#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
uniform float u_time;
uniform vec2 u_res;
uniform float u_speed;
uniform float u_scale;
uniform float u_intensity;
uniform float u_dim;
uniform vec3 u_c1;
uniform vec3 u_c2;
uniform vec3 u_c3;
uniform float u_hasC3; // 1 si hay 3er color (solo lo usan los generadores clásicos)
#define ASP (u_res.x / u_res.y)
#define TAU 6.28318530718
#define PI 3.14159265359

float hash11(float x){ x = fract(x * 0.1031); x *= x + 33.33; x *= x + x; return fract(x); }
float hash21(vec2 q){
  vec3 h = fract(vec3(q.xyx) * 0.1031);
  h += dot(h, h.yzx + 33.33);
  return fract((h.x + h.y) * h.z);
}
vec2 hash22(vec2 q){ float a = hash21(q); return vec2(a, hash21(q + a + 17.17)); }
float vnoise(vec2 q){
  vec2 i = floor(q), f = fract(q);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash21(i), hash21(i + vec2(1.0, 0.0)), f.x),
             mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), f.x), f.y);
}
const mat2 FBM_M = mat2(1.6, 1.2, -1.2, 1.6);
float fbm3(vec2 q){
  float s = 0.0, a = 0.5;
  for (int i = 0; i < 3; i++){ s += a * vnoise(q); q = FBM_M * q; a *= 0.5; }
  return s / 0.875;
}
float fbm4(vec2 q){
  float s = 0.0, a = 0.5;
  for (int i = 0; i < 4; i++){ s += a * vnoise(q); q = FBM_M * q; a *= 0.5; }
  return s / 0.9375;
}
float fbm5(vec2 q){
  float s = 0.0, a = 0.5;
  for (int i = 0; i < 5; i++){ s += a * vnoise(q); q = FBM_M * q; a *= 0.5; }
  return s / 0.96875;
}
mat2 rot(float a){ float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }
/** Rampa c1 -> c2 -> c3 con t en 0..1. */
vec3 ramp(float t){
  t = clamp(t, 0.0, 1.0);
  return t < 0.5 ? mix(u_c1, u_c2, t * 2.0) : mix(u_c2, u_c3, t * 2.0 - 1.0);
}
`;

const MAIN = `
void main(){
  vec2 uv = gl_FragCoord.xy / u_res;
  vec2 p = (gl_FragCoord.xy * 2.0 - u_res) / u_res.y;
  vec3 c = effect(uv, p);
  c *= 1.0 - u_dim;
  // Ruido mínimo para evitar bandas en los degradados oscuros.
  c += (hash21(gl_FragCoord.xy + fract(u_time) * 61.0) - 0.5) / 255.0;
  gl_FragColor = vec4(clamp(c, 0.0, 1.0), 1.0);
}
`;

/** Shader de respaldo: degradado vertical c1 -> c2 (por si un shader no compila). */
const FALLBACK = `vec3 effect(vec2 uv, vec2 p){ return mix(u_c2 * 0.6, u_c1, smoothstep(0.0, 1.0, uv.y)); }`;

export function buildFragment(body: string, keys: string[]): string {
  const own = keys.filter(k => !COMMON_KEYS.includes(k)).map(k => `uniform float u_${k};`).join('\n');
  return `${PRELUDE}${own}\n${body}\n${MAIN}`;
}

// ---------------------------------------------------------------- utilidades

export function hexToVec3(hex: string): [number, number, number] {
  const h = String(hex).replace('#', '');
  const n = parseInt(h.length === 3 ? h.split('').map(c => c + c).join('') : h, 16);
  if (!Number.isFinite(n)) return [0, 0, 0];
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}
const numv = (v: Values, k: string, d: number) => {
  const x = v[k];
  const n = typeof x === 'number' ? x : Number(x);
  return Number.isFinite(n) && x !== undefined && x !== '' ? n : d;
};

interface Prog {
  program: WebGLProgram;
  loc: Record<string, WebGLUniformLocation | null>;
  attr: number;
}

function compile(gl: WebGLRenderingContext, type: number, src: string): WebGLShader | null {
  const s = gl.createShader(type);
  if (!s) return null;
  gl.shaderSource(s, src);
  gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
    console.warn('[shader] error de compilación:', gl.getShaderInfoLog(s));
    gl.deleteShader(s);
    return null;
  }
  return s;
}

function link(gl: WebGLRenderingContext, fragBody: string, keys: string[]): Prog | null {
  const vs = compile(gl, gl.VERTEX_SHADER, VERT);
  const fs = compile(gl, gl.FRAGMENT_SHADER, buildFragment(fragBody, keys));
  if (!vs || !fs) { if (vs) gl.deleteShader(vs); if (fs) gl.deleteShader(fs); return null; }
  const program = gl.createProgram();
  if (!program) return null;
  gl.attachShader(program, vs); gl.attachShader(program, fs);
  gl.linkProgram(program);
  gl.deleteShader(vs); gl.deleteShader(fs); // quedan vivos mientras el programa exista
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    console.warn('[shader] error de enlace:', gl.getProgramInfoLog(program));
    gl.deleteProgram(program);
    return null;
  }
  const loc: Record<string, WebGLUniformLocation | null> = {};
  for (const k of ['u_time', 'u_res', 'u_speed', 'u_scale', 'u_intensity', 'u_dim', 'u_c1', 'u_c2', 'u_c3', 'u_hasC3', ...keys.filter(x => !COMMON_KEYS.includes(x)).map(x => `u_${x}`)]) {
    loc[k] = gl.getUniformLocation(program, k);
  }
  return { program, loc, attr: gl.getAttribLocation(program, 'a_pos') };
}

/** Compila el shader del generador; si falla, el degradado de respaldo. */
function linkOrFallback(gl: WebGLRenderingContext, def: ShaderDef): Prog | null {
  return link(gl, def.frag, def.keys) ?? link(gl, FALLBACK, []);
}

function makeTriangle(gl: WebGLRenderingContext): WebGLBuffer | null {
  const buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  return buf;
}

function setUniforms(gl: WebGLRenderingContext, pr: Prog, def: ShaderDef, v: Values, t: number, w: number, h: number) {
  gl.useProgram(pr.program); // los uniform van al programa activo
  const L = pr.loc;
  const set1 = (k: string, x: number) => { if (L[k]) gl.uniform1f(L[k], x); };
  set1('u_time', t);
  if (L.u_res) gl.uniform2f(L.u_res, w, h);
  set1('u_speed', numv(v, 'speed', 1));
  set1('u_scale', numv(v, 'scale', 1));
  set1('u_intensity', numv(v, 'intensity', 1));
  set1('u_dim', numv(v, 'dim', 0.25));
  set1('u_hasC3', v.c3 !== undefined || def.colors.length >= 3 ? 1 : 0);
  for (let i = 0; i < 3; i++) {
    const c = hexToVec3(String(v[`c${i + 1}`] ?? def.colors[i] ?? '#000000'));
    const l = L[`u_c${i + 1}`];
    if (l) gl.uniform3f(l, c[0], c[1], c[2]);
  }
  for (const k of def.keys) if (!COMMON_KEYS.includes(k)) set1(`u_${k}`, numv(v, k, 0));
}

function drawTriangle(gl: WebGLRenderingContext, pr: Prog, buf: WebGLBuffer | null) {
  gl.useProgram(pr.program);
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.enableVertexAttribArray(pr.attr);
  gl.vertexAttribPointer(pr.attr, 2, gl.FLOAT, false, 0, 0);
  gl.drawArrays(gl.TRIANGLES, 0, 3);
}

/** Degradado c1 -> c2 con Canvas 2D (cuando no hay WebGL). */
function drawGradient2D(canvas: HTMLCanvasElement, def: ShaderDef, v: Values) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const w = canvas.width, h = canvas.height;
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, String(v.c2 ?? def.colors[1] ?? '#000'));
  g.addColorStop(1, String(v.c1 ?? def.colors[0] ?? '#000'));
  ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  const dim = numv(v, 'dim', 0.25);
  if (dim > 0) { ctx.fillStyle = `rgba(0,0,0,${dim})`; ctx.fillRect(0, 0, w, h); }
}

// ---------------------------------------------------------------- motor a pantalla completa

/** Último tiempo por canvas: si cambian los parámetros (y se reinicia), la animación sigue sin saltar. */
const lastTime = new WeakMap<HTMLCanvasElement, number>();

/** Arranca el shader en `canvas`. Devuelve stop(): detiene el ciclo y libera los recursos de la GPU. */
export function runShader(canvas: HTMLCanvasElement, def: ShaderDef, v: Values): () => void {
  const attrs: WebGLContextAttributes = { antialias: false, alpha: false, depth: false, stencil: false, powerPreference: 'high-performance' };
  const gl = (canvas.getContext('webgl', attrs) || canvas.getContext('experimental-webgl', attrs)) as WebGLRenderingContext | null;
  if (!gl) { drawGradient2D(canvas, def, v); return () => {}; }

  let prog: Prog | null = null;
  let buf: WebGLBuffer | null = null;
  let raf = 0, wait = 0, alive = true, lost = false;
  let t = lastTime.get(canvas) ?? 0;
  let level = 0;
  let prev = performance.now();
  // Lo que no se ve no se dibuja: pestaña oculta o canvas fuera de la vista (panel escondido, lista desplazada).
  // Siempre se dibuja el primer cuadro (si se muestra de golpe no aparece negro); las salidas NDI nunca paran.
  let paused = false, drawn = false;
  const vis = watchShowing(canvas, () => {
    if (!alive || lost || !paused) return;
    paused = false;
    prev = performance.now(); // sigue donde quedó, sin saltar
    raf = requestAnimationFrame(frame);
  });

  const setup = () => {
    prog = linkOrFallback(gl, def);
    buf = makeTriangle(gl);
  };
  const free = () => {
    if (prog) { gl.deleteProgram(prog.program); prog = null; }
    if (buf) { gl.deleteBuffer(buf); buf = null; }
  };
  setup();

  /** Próximo cuadro: a 60 se pide al refresco de pantalla; a menos, se duerme hasta un poco antes (un solo despertar por cuadro). */
  const next = () => {
    const ms = 1000 / fpsFor(canvas.width);
    if (ms > 20) wait = window.setTimeout(() => { raf = requestAnimationFrame(frame); }, ms - 8);
    else raf = requestAnimationFrame(frame);
  };
  const frame = () => {
    if (!alive || lost) return;
    if (drawn && !vis.showing()) { paused = true; return; }
    const now = performance.now();
    // Tope de cuadros por segundo (60 en el proyector, 24 en las vistas previas; menos en modo liviano).
    const left = 1000 / fpsFor(canvas.width) - (now - prev);
    // Falta para el próximo cuadro: se espera dormido (no se despierta en cada refresco de la pantalla).
    if (left > 2) { wait = window.setTimeout(() => { raf = requestAnimationFrame(frame); }, left - 1); return; }
    const dt = Math.min(0.1, (now - prev) / 1000); // tope: si la pestaña estuvo pausada no salta
    prev = now;
    let eff = v;
    if (numv(v, 'audioTarget', 0) > 0) { // áudio-reativo: el parámetro elegido sigue el nivel de sonido
      level = smoothLevel(level, getAudioLevel(), dt);
      eff = audioMod(v, def.own ?? [], level);
    }
    t += dt * numv(eff, 'speed', 1);
    if (prog) {
      gl.viewport(0, 0, canvas.width, canvas.height);
      setUniforms(gl, prog, def, eff, t, canvas.width, canvas.height);
      drawTriangle(gl, prog, buf);
      drawn = true;
    }
    next();
  };
  const onLost = (e: Event) => { e.preventDefault(); lost = true; cancelAnimationFrame(raf); clearTimeout(wait); prog = null; buf = null; };
  const onRestored = () => { if (!alive) return; lost = false; paused = false; drawn = false; setup(); prev = performance.now(); raf = requestAnimationFrame(frame); };
  canvas.addEventListener('webglcontextlost', onLost);
  canvas.addEventListener('webglcontextrestored', onRestored);
  raf = requestAnimationFrame(frame);

  return () => {
    alive = false;
    cancelAnimationFrame(raf);
    clearTimeout(wait);
    vis.stop();
    lastTime.set(canvas, t);
    canvas.removeEventListener('webglcontextlost', onLost);
    canvas.removeEventListener('webglcontextrestored', onRestored);
    if (!lost) free();
    // Si el canvas ya salió del documento, se suelta el contexto de inmediato (el navegador limita ~16 a la vez).
    if (!canvas.isConnected) gl.getExtension('WEBGL_lose_context')?.loseContext();
  };
}

// ---------------------------------------------------------------- miniaturas (contexto compartido)


interface Thumb {
  canvas: HTMLCanvasElement;
  def: ShaderDef;
  v: Values;
  visible: boolean;
  fixed: boolean; // ya tiene su cuadro fijo
  t: number;
  io?: IntersectionObserver;
}
const thumbs = new Set<Thumb>();
let shared: { canvas: HTMLCanvasElement; gl: WebGLRenderingContext; buf: WebGLBuffer | null; progs: Map<string, Prog | null> } | null = null;
let sharedFailed = false;
let thumbRaf = 0;

function getShared() {
  if (shared && !shared.gl.isContextLost()) return shared;
  shared = null;
  if (sharedFailed) return null;
  const c = document.createElement('canvas');
  const gl = (c.getContext('webgl', { antialias: false, alpha: false, depth: false, stencil: false }) || c.getContext('experimental-webgl')) as WebGLRenderingContext | null;
  if (!gl) { sharedFailed = true; return null; }
  shared = { canvas: c, gl, buf: makeTriangle(gl), progs: new Map() };
  return shared;
}

function drawThumb(th: Thumb) {
  const s = getShared();
  const ctx = th.canvas.getContext('2d');
  if (!ctx) return;
  const w = th.canvas.width, h = th.canvas.height;
  if (!s) { drawGradient2D(th.canvas, th.def, th.v); return; }
  if (s.canvas.width !== w || s.canvas.height !== h) { s.canvas.width = w; s.canvas.height = h; }
  let pr = s.progs.get(th.def.id);
  if (pr === undefined) { pr = linkOrFallback(s.gl, th.def); s.progs.set(th.def.id, pr); }
  if (!pr) { drawGradient2D(th.canvas, th.def, th.v); return; }
  s.gl.viewport(0, 0, w, h);
  setUniforms(s.gl, pr, th.def, th.v, th.t, w, h);
  drawTriangle(s.gl, pr, s.buf);
  ctx.drawImage(s.canvas, 0, 0); // en el mismo ciclo del render: el buffer sigue válido
}

/**
 * Cuadros ya dibujados (por generador + parámetros + tamaño): al volver a abrir una lista o un diálogo la miniatura
 * sale de aquí, sin compilar el shader otra vez.
 */
const stills = new Map<string, HTMLCanvasElement>();
const STILLS_MAX = 240;
const stillKey = (th: Thumb) => `${th.def.id}|${th.canvas.width}x${th.canvas.height}|${JSON.stringify(th.v)}`;

/** Una sola vez por miniatura: un cuadro fijo, como una foto (las miniaturas no se animan: gastaban mucho). */
function thumbTick() {
  thumbRaf = 0;
  for (const th of thumbs) {
    if (!th.visible || th.fixed) continue;
    th.fixed = true;
    const key = stillKey(th);
    const ctx = th.canvas.getContext('2d');
    const hit = stills.get(key);
    if (hit && ctx) { ctx.drawImage(hit, 0, 0); continue; }
    th.t = 3 + (th.def.id.length % 5);
    drawThumb(th);
    const copy = document.createElement('canvas');
    copy.width = th.canvas.width; copy.height = th.canvas.height;
    copy.getContext('2d')?.drawImage(th.canvas, 0, 0);
    if (stills.size >= STILLS_MAX) stills.delete(stills.keys().next().value!);
    stills.set(key, copy);
  }
}
const scheduleThumbs = () => { if (!thumbRaf) thumbRaf = requestAnimationFrame(thumbTick); };

/** Miniatura: un cuadro fijo dibujado desde un contexto WebGL compartido (solo cuando se ve en pantalla). */
export function runThumb(canvas: HTMLCanvasElement, def: ShaderDef, v: Values): () => void {
  const th: Thumb = { canvas, def, v, visible: typeof IntersectionObserver === 'undefined', fixed: false, t: 3 };
  if (typeof IntersectionObserver !== 'undefined') {
    th.io = new IntersectionObserver(es => {
      for (const e of es) th.visible = e.isIntersecting;
      if (th.visible && !th.fixed) scheduleThumbs();
      if (th.fixed) th.io?.disconnect(); // ya tiene su foto: no hace falta seguir mirando
    });
    th.io.observe(canvas);
  }
  thumbs.add(th);
  scheduleThumbs();
  return () => {
    th.io?.disconnect();
    thumbs.delete(th);
    if (!thumbs.size) {
      cancelAnimationFrame(thumbRaf); thumbRaf = 0;
      // Sin miniaturas vivas: se libera la GPU del contexto compartido.
      if (shared) {
        for (const p of shared.progs.values()) if (p) shared.gl.deleteProgram(p.program);
        if (shared.buf) shared.gl.deleteBuffer(shared.buf);
        shared.gl.getExtension('WEBGL_lose_context')?.loseContext();
        shared = null;
      }
    }
  };
}
