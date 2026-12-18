// Motor del Estudio de fondos: dos pasadas WebGL.
//  1) El look (L) se dibuja en una textura (FBO). Si hay paleta, se repinta con una rampa de 4 tonos.
//  2) El acabado (F) lee esa textura con S(uv) y la mezcla con `amount`; luego viñeta y grano.
// Solo se compilan el look y el acabado elegidos. Lo que no se ve no se dibuja (watchShowing), los cuadros por
// segundo siguen a fpsFor (menos en modo liviano) y, si la PC no llega, baja sola la resolución interna del look.

import { fpsFor, isLight } from '../../perf';
import { watchShowing } from '../showing';
import { getAudioLevel } from '../audioLevel';
import { smoothLevel } from '../../../shared/audioReactive';
import { VERT, COMMON, LOOK_HEAD, LOOK_MAIN, FIN_HEAD, FIN_MAIN } from './glsl';
import { findLook, findFinish, findPalette, estValues, type EstValues } from './catalog';
import { acquireCamera } from './camera';

type Vec3 = [number, number, number];
const GREY: Vec3[] = [[0, 0, 0], [0.33, 0.33, 0.33], [0.66, 0.66, 0.66], [1, 1, 1]];
const hex3 = (h: string): Vec3 => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255) as Vec3;

interface Prog { p: WebGLProgram; u: Map<string, WebGLUniformLocation | null>; a: number }

function compile(gl: WebGLRenderingContext, fs: string): Prog | null {
  const sh = (type: number, src: string) => {
    const s = gl.createShader(type)!;
    gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) { console.warn('[estudio]', gl.getShaderInfoLog(s)); gl.deleteShader(s); return null; }
    return s;
  };
  const v = sh(gl.VERTEX_SHADER, VERT), f = sh(gl.FRAGMENT_SHADER, fs);
  if (!v || !f) return null;
  const p = gl.createProgram()!;
  gl.attachShader(p, v); gl.attachShader(p, f); gl.linkProgram(p);
  gl.deleteShader(v); gl.deleteShader(f);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) { console.warn('[estudio]', gl.getProgramInfoLog(p)); gl.deleteProgram(p); return null; }
  return { p, u: new Map(), a: gl.getAttribLocation(p, 'a') };
}
export const lookSource = (body: string) => `${COMMON}${LOOK_HEAD}vec3 L(vec2 p, vec2 uv, float t){\n${body}\n}${LOOK_MAIN}`;
export const finishSource = (body: string) => `${COMMON}${FIN_HEAD}vec3 F(vec2 uv){\n${body}\n}${FIN_MAIN}`;

const U = (gl: WebGLRenderingContext, pr: Prog, n: string) => {
  if (!pr.u.has(n)) pr.u.set(n, gl.getUniformLocation(pr.p, n));
  return pr.u.get(n)!;
};

/** Recursos de un contexto: programas por id, triángulo y la textura intermedia. */
class Ctx {
  progs = new Map<string, Prog | null>();
  buf: WebGLBuffer | null;
  tex: WebGLTexture | null = null;
  /** Textura de la cámara en vivo (unidad 1), solo para los visuales "Câmera". */
  cam: WebGLTexture | null = null;
  fbo: WebGLFramebuffer | null = null;
  fw = 0; fh = 0;
  constructor(public gl: WebGLRenderingContext) {
    this.buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  }
  prog(key: string, src: () => string) {
    if (!this.progs.has(key)) this.progs.set(key, compile(this.gl, src()));
    return this.progs.get(key)!;
  }
  target(w: number, h: number) {
    const gl = this.gl;
    if (this.tex && w === this.fw && h === this.fh) return;
    if (this.tex) gl.deleteTexture(this.tex);
    if (this.fbo) gl.deleteFramebuffer(this.fbo);
    this.fw = w; this.fh = h;
    this.tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, this.tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    this.fbo = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.tex, 0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }
  /** Sube el cuadro actual del <video> de la cámara. false si todavía no hay imagen. */
  camFrame(video: HTMLVideoElement | null | undefined): boolean {
    const gl = this.gl;
    if (!video || video.readyState < 2 || !video.videoWidth) return false;
    if (!this.cam) {
      this.cam = gl.createTexture();
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, this.cam);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    }
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this.cam);
    try { gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, video); } catch { gl.activeTexture(gl.TEXTURE0); return false; }
    gl.activeTexture(gl.TEXTURE0);
    return true;
  }
  draw(pr: Prog) {
    const gl = this.gl;
    gl.useProgram(pr.p);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buf);
    gl.enableVertexAttribArray(pr.a);
    gl.vertexAttribPointer(pr.a, 2, gl.FLOAT, false, 0, 0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  free() {
    const gl = this.gl;
    for (const p of this.progs.values()) if (p) gl.deleteProgram(p.p);
    this.progs.clear();
    if (this.buf) gl.deleteBuffer(this.buf);
    if (this.tex) gl.deleteTexture(this.tex);
    if (this.fbo) gl.deleteFramebuffer(this.fbo);
    if (this.cam) gl.deleteTexture(this.cam);
    this.buf = this.tex = this.fbo = this.cam = null;
  }
}

export interface FrameState { t: number; pal: Vec3[]; pm: number; boost: number; cam?: HTMLVideoElement | null }

/** Dibuja un cuadro completo (look + acabado) en el canvas del contexto, a w×h; el look a w*k × h*k. */
function render(c: Ctx, v: EstValues, s: FrameState, w: number, h: number, k: number): boolean {
  const gl = c.gl;
  const look = findLook(v.look), fin = findFinish(v.fin);
  const pl = c.prog('L:' + look.id, () => lookSource(look.body));
  const pf = c.prog('F:' + fin.id, () => finishSource(fin.body)) ?? c.prog('F:limpio', () => finishSource('return S(uv);'));
  if (!pf) return false;
  const fw = Math.max(2, Math.round(w * k)), fh = Math.max(2, Math.round(h * k));
  c.target(fw, fh);
  gl.bindFramebuffer(gl.FRAMEBUFFER, c.fbo);
  gl.viewport(0, 0, fw, fh);
  if (pl) {
    gl.useProgram(pl.p);
    gl.uniform2f(U(gl, pl, 'uRes'), fw, fh);
    gl.uniform1f(U(gl, pl, 'uTime'), s.t);
    gl.uniform1f(U(gl, pl, 'uS'), v.scale);
    gl.uniform1f(U(gl, pl, 'uW'), v.warp);
    gl.uniform1f(U(gl, pl, 'uK1'), v.k1);
    gl.uniform1f(U(gl, pl, 'uK2'), v.k2);
    gl.uniform1f(U(gl, pl, 'uB'), v.bright * (1 + s.boost));
    gl.uniform1f(U(gl, pl, 'uPM'), s.pm);
    ['c0', 'c1', 'c2', 'c3'].forEach((n, i) => gl.uniform3fv(U(gl, pl, n), s.pal[i]));
    if (look.cam) {
      const on = c.camFrame(s.cam);
      gl.useProgram(pl.p);
      gl.uniform1i(U(gl, pl, 'uCam'), 1);
      gl.uniform1f(U(gl, pl, 'uCamOn'), on ? 1 : 0);
      gl.uniform2f(U(gl, pl, 'uCamRes'), s.cam?.videoWidth || 16, s.cam?.videoHeight || 9);
      gl.uniform1f(U(gl, pl, 'uCamMir'), v.camMirror ? 1 : 0);
    }
    c.draw(pl);
  } else { gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT); }
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  gl.viewport(0, 0, w, h);
  gl.useProgram(pf.p);
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, c.tex);
  gl.uniform1i(U(gl, pf, 'uTex'), 0);
  gl.uniform2f(U(gl, pf, 'uRes'), w, h);
  gl.uniform1f(U(gl, pf, 'uTime'), s.t);
  gl.uniform1f(U(gl, pf, 'uAmt'), v.amount);
  gl.uniform1f(U(gl, pf, 'uGrain'), v.grain);
  gl.uniform1f(U(gl, pf, 'uVig'), v.vignette);
  gl.uniform1f(U(gl, pf, 'uSafe'), v.safe);
  c.draw(pf);
  return true;
}

const palOf = (v: EstValues): { pal: Vec3[]; pm: number } => {
  const p = findPalette(v.pal);
  return p.colors ? { pal: p.colors.map(hex3), pm: 1 } : { pal: GREY, pm: 0 };
};

/** Lo último que mostró cada canvas: al cambiar un ajuste (se reinicia) la animación y la paleta siguen sin saltar. */
const last = new WeakMap<HTMLCanvasElement, { t: number; pal: Vec3[]; pm: number; k: number }>();

/** Pulso del fondo (al cambiar de diapositiva): cada salida lo dispara en SU canvas (la vista previa no hace latir el proyector). */
const PULSE = 'avivo-bg-pulse';
export function pulseCanvas(canvas: HTMLCanvasElement | null, strength = 1) {
  canvas?.dispatchEvent(new CustomEvent(PULSE, { detail: strength }));
}

/** Arranca el fondo del Estudio en `canvas`. Devuelve stop(). */
export function runEstudio(canvas: HTMLCanvasElement, raw: Record<string, number | string>): () => void {
  const v = estValues(raw);
  const attrs: WebGLContextAttributes = { antialias: false, alpha: false, depth: false, stencil: false, powerPreference: 'high-performance', preserveDrawingBuffer: !!raw.capture };
  const gl = (canvas.getContext('webgl', attrs) || canvas.getContext('experimental-webgl', attrs)) as WebGLRenderingContext | null;
  if (!gl) { fallback2D(canvas, v); return () => {}; }
  let ctx: Ctx | null = new Ctx(gl);
  const prev0 = last.get(canvas);
  const target = palOf(v);
  const from = prev0 ? { pal: prev0.pal, pm: prev0.pm } : target;
  // Visual de cámara: engancha la cámara de esta PC (compartida con los otros fondos de esta ventana).
  const camera = findLook(v.look).cam ? acquireCamera(v.cam, v.camLabel) : null;
  // La cámara trae 30 cuadros por segundo: dibujar a 60 solo copiaba dos veces la misma imagen a la placa de video.
  const fps = () => (camera ? Math.min(30, fpsFor(canvas.width)) : fpsFor(canvas.width));
  const s: FrameState = { t: prev0?.t ?? 0, pal: from.pal, pm: from.pm, boost: 0, cam: camera?.video ?? null };
  // Resolución interna del look: 1 normal, 0.5 en modo liviano; baja sola si la PC no llega (y sube si sobra).
  let k = prev0?.k ?? (isLight() ? 0.5 : 1);
  const born = performance.now();
  let raf = 0, wait = 0, alive = true, lost = false, paused = false, drawn = false;
  let prev = performance.now(), level = 0, pulse = 0;
  let slowFor = 0, fastFor = 0;
  const vis = watchShowing(canvas, () => {
    if (!alive || lost || !paused) return;
    paused = false; prev = performance.now();
    raf = requestAnimationFrame(frame);
  });
  const onPulse = (e: Event) => { pulse = Math.min(1.5, pulse + Number((e as CustomEvent).detail ?? 1)); };
  if (v.pulse > 0) canvas.addEventListener(PULSE, onPulse);

  const frame = () => {
    if (!alive || lost || !ctx) return;
    if (drawn && !vis.showing()) { paused = true; return; }
    const now = performance.now();
    const budget = 1000 / fps();
    const left = budget - (now - prev);
    if (left > 2) { wait = window.setTimeout(() => { raf = requestAnimationFrame(frame); }, left - 1); return; }
    const gap = now - prev;
    const dt = Math.min(0.1, gap / 1000);
    prev = now;
    // Calidad adaptable: si durante 2 s los cuadros llegan tarde, el look se dibuja más chico (hasta la mitad).
    if (drawn && v.adaptive) {
      if (gap > budget * 1.35) { slowFor += gap; fastFor = 0; } else { fastFor += gap; slowFor = 0; }
      if (slowFor > 2000 && k > 0.5) { k = Math.max(0.5, k - 0.25); slowFor = 0; }
      if (fastFor > 8000 && k < (isLight() ? 0.5 : 1)) { k = Math.min(1, k + 0.25); fastFor = 0; }
    }
    let speed = v.speed;
    s.boost = 0;
    if (v.music > 0) {
      level = smoothLevel(level, getAudioLevel(), dt);
      speed *= 1 + v.music * level * 1.2;
      s.boost += v.music * level * 0.55;
    }
    if (pulse > 0) { s.boost += pulse * v.pulse * 0.6; pulse = Math.max(0, pulse - dt * 2.2); }
    s.t += dt * speed;
    const e0 = Math.min(1, (now - born) / 700), e = e0 * e0 * (3 - 2 * e0);
    const pal = from.pal.map((c, i) => c.map((x, j) => x + (target.pal[i][j] - x) * e) as Vec3);
    const st = { ...s, pal, pm: from.pm + (target.pm - from.pm) * e };
    if (render(ctx, v, st, canvas.width, canvas.height, k)) drawn = true;
    last.set(canvas, { t: s.t, pal, pm: st.pm, k });
    const ms = 1000 / fps();
    if (ms > 20) wait = window.setTimeout(() => { raf = requestAnimationFrame(frame); }, ms - 8);
    else raf = requestAnimationFrame(frame);
  };
  const onLost = (e: Event) => { e.preventDefault(); lost = true; cancelAnimationFrame(raf); clearTimeout(wait); ctx = null; };
  const onRestored = () => { if (!alive) return; lost = false; paused = false; drawn = false; ctx = new Ctx(gl); prev = performance.now(); raf = requestAnimationFrame(frame); };
  canvas.addEventListener('webglcontextlost', onLost);
  canvas.addEventListener('webglcontextrestored', onRestored);
  raf = requestAnimationFrame(frame);
  return () => {
    alive = false;
    cancelAnimationFrame(raf); clearTimeout(wait);
    vis.stop();
    camera?.release();
    canvas.removeEventListener(PULSE, onPulse);
    canvas.removeEventListener('webglcontextlost', onLost);
    canvas.removeEventListener('webglcontextrestored', onRestored);
    if (!lost) ctx?.free();
    if (!canvas.isConnected) gl.getExtension('WEBGL_lose_context')?.loseContext();
  };
}

/** Sin WebGL: un degradado con la paleta (o azul de Avivo). */
function fallback2D(canvas: HTMLCanvasElement, v: EstValues) {
  const g = canvas.getContext('2d');
  if (!g) return;
  const cs = findPalette(v.pal).colors ?? ['#050a18', '#123a8c', '#3fa2ff', '#e8f4ff'];
  const gr = g.createLinearGradient(0, canvas.height, canvas.width, 0);
  cs.slice(0, 3).forEach((c, i) => gr.addColorStop(i / 2, c));
  g.fillStyle = gr; g.fillRect(0, 0, canvas.width, canvas.height);
}

// ---------------------------------------------------------------- miniaturas y pruebas (contexto compartido)

let shared: { canvas: HTMLCanvasElement; ctx: Ctx } | null = null;
let users = 0;
function getShared() {
  if (shared && !shared.ctx.gl.isContextLost()) return shared;
  const canvas = document.createElement('canvas');
  const gl = canvas.getContext('webgl', { antialias: false, alpha: false, depth: false, stencil: false, preserveDrawingBuffer: true }) as WebGLRenderingContext | null;
  if (!gl) return null;
  shared = { canvas, ctx: new Ctx(gl) };
  return shared;
}
function releaseShared() {
  if (--users > 0 || !shared) return;
  shared.ctx.free();
  shared.ctx.gl.getExtension('WEBGL_lose_context')?.loseContext();
  shared = null;
}

/** Dibuja un cuadro del diseño en un canvas 2D (miniatura). `t` = segundo de la animación. */
export function drawEstudioFrame(out: HTMLCanvasElement, raw: Record<string, number | string>, t = 3): boolean {
  const s = getShared();
  const g = out.getContext('2d');
  if (!g) return false;
  const v = estValues(raw);
  if (!s) { fallback2D(out, v); return false; }
  const w = out.width, h = out.height;
  if (s.canvas.width !== w || s.canvas.height !== h) { s.canvas.width = w; s.canvas.height = h; }
  const p = palOf(v);
  const ok = render(s.ctx, v, { t, pal: p.pal, pm: p.pm, boost: 0 }, w, h, 1);
  g.drawImage(s.canvas, 0, 0);
  return ok;
}

/**
 * Miniatura: un cuadro fijo cuando aparece en pantalla; mientras el mouse está encima se anima (mejora sobre una foto).
 * Todas comparten un solo contexto WebGL.
 */
export function runEstudioThumb(canvas: HTMLCanvasElement, raw: Record<string, number | string>): () => void {
  users++;
  let alive = true, raf = 0, hover = false, t = 3 + (String(raw.look ?? '').length % 4), done = false;
  const still = () => { if (alive && !done) { done = true; drawEstudioFrame(canvas, raw, t); } };
  const io = typeof IntersectionObserver !== 'undefined'
    ? new IntersectionObserver(es => { if (es.some(e => e.isIntersecting)) requestAnimationFrame(still); })
    : null;
  if (io) io.observe(canvas); else requestAnimationFrame(still);
  let prev = 0;
  const tick = (now: number) => {
    if (!alive || !hover) return;
    if (now - prev > 1000 / 24) { t += prev ? (now - prev) / 1000 : 0; prev = now; drawEstudioFrame(canvas, raw, t); }
    raf = requestAnimationFrame(tick);
  };
  const enter = () => { hover = true; prev = 0; raf = requestAnimationFrame(tick); };
  const leave = () => { hover = false; cancelAnimationFrame(raf); };
  const host = canvas.parentElement ?? canvas;
  host.addEventListener('pointerenter', enter);
  host.addEventListener('pointerleave', leave);
  return () => {
    alive = false; cancelAnimationFrame(raf); io?.disconnect();
    host.removeEventListener('pointerenter', enter);
    host.removeEventListener('pointerleave', leave);
    releaseShared();
  };
}

/** Compila todos los looks y acabados; devuelve los que fallan (window.avivoEstudio.probar()). */
export function probarEstudio(looks: { id: string; body: string }[], fins: { id: string; body: string }[]): string[] {
  const c = document.createElement('canvas');
  const gl = c.getContext('webgl') as WebGLRenderingContext | null;
  if (!gl) return ['sin WebGL'];
  const bad: string[] = [];
  for (const l of looks) { const p = compile(gl, lookSource(l.body)); if (!p) bad.push('look ' + l.id); else gl.deleteProgram(p.p); }
  for (const f of fins) { const p = compile(gl, finishSource(f.body)); if (!p) bad.push('acabado ' + f.id); else gl.deleteProgram(p.p); }
  gl.getExtension('WEBGL_lose_context')?.loseContext();
  return bad;
}
