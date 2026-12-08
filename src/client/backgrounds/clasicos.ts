// Generadores de fondo clásicos (ids sp-*), con permiso de su autor.
// Los shaders originales son HLSL (DirectX); aquí están portados a GLSL ES 1.0 para el motor de shader.ts.
//
// Cómo encaja el original:
//  - cbuffer GenCB: uHead = (tipo, tiempo, aspecto, escala), uMod.x = intensidad, uColorA/B/C = rampa de color (C solo si está activo),
//    uBg = fondo (transparente por defecto), uP0/uP1 = 8 parámetros genéricos. Cada generador da otro significado a esas ranuras.
//  - Cada familia tiene su GENPSMain que despacha por `kind`. Aquí se genera un shader por generador con KIND constante.
//  - uP0/uP1 se arman con macros a partir de los parámetros con nombre (tabla SPECS): el código HLSL portado los lee tal cual.
//
// Qué se reconstruyó (no estaba en los bloques extraídos o no se puede portar literal):
//  - GenHash usa enteros (bit mixer, uint): GLSL ES 1.0 no tiene enteros de 32 bits, así que se usa un hash en coma flotante
//    sin correlación en rejilla (mismo propósito, otros valores: los campos de partículas no son idénticos píxel a píxel).
//  - El mapa nombre de parámetro -> ranura uP0/uP1 se dedujo leyendo el HLSL (los comentarios de cada ranura) y los nombres del json.
//  - Rotación/ángulo de "Chuva" (el json lo lista, GENPSMain del campo no lo usa): se aplica como rotación del campo.
//  - Valores por defecto, rangos y colores: deducidos de las miniaturas del catálogo.
//  - Fondo: negro opaco (en el original los generadores de partículas/líneas son transparentes sobre la capa de abajo).
//  - "Borda" solo dibuja el marco de toda la pantalla (sin slices de Saída Avançada: uRects/uRectN = 0).
import { tr } from '../i18n';
import i18n from './clasicos-i18n.json';
import type { GenParam, GenCategory } from './generators';
import type { ShaderGenDef } from './shaders';

// ---------------------------------------------------------------- GLSL común (prelúdio: 13-gen-cbuffer, 14-gen-field)

const COMMON = `
#define float2 vec2
#define float3 vec3
#define float4 vec4
#define lerp mix
#define frac fract
#define atan2 atan
#define saturate(x) clamp(x, 0.0, 1.0)
const float kPI = 3.14159265;
#define uHead vec4(KIND, u_time, ASP, max(u_scale, 0.0001))
#define uMod vec4(u_intensity, 0.0, 0.0, 0.0)
#define uBg vec4(0.0, 0.0, 0.0, 1.0)

float2 GenField(float2 uv) {
  return (uv - 0.5) * float2(uHead.z, 1.0) * max(uHead.w, 0.0001);
}
float3 GenRamp(float t) {
  t = saturate(t);
  if (u_hasC3 > 0.5) {
    return t < 0.5 ? lerp(u_c1, u_c2, t * 2.0)
                   : lerp(u_c2, u_c3, t * 2.0 - 1.0);
  }
  return lerp(u_c1, u_c2, t);
}
// Fondo negro opaco: sin partícula/línea queda el fondo.
float4 GenOut(float3 rgb, float cov) {
  float a = saturate(cov);
  return float4(rgb * a, a) + uBg * (1.0 - a);
}

// Hash en coma flotante (el original usa un mezclador de bits entero; ver nota arriba).
float GenHash(float2 p) {
  float3 h = fract(float3(floor(p).xyx) * 0.1031);
  h += dot(h, h.yzx + 33.33);
  return fract((h.x + h.y) * h.z);
}
// Ruido de valor con interpolación quíntica: base del fBm.
float GenValueNoise(float2 p) {
  float2 i = floor(p), f = frac(p);
  float2 w = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  float a = GenHash(i), b = GenHash(i + float2(1.0, 0.0));
  float c = GenHash(i + float2(0.0, 1.0)), d = GenHash(i + float2(1.0, 1.0));
  return lerp(lerp(a, b, w.x), lerp(c, d, w.x), w.y);
}
// fBm con octavas/lacunaridad/ganancia variables (tope 6 octavas, igual que el original).
float GenFbm(float2 p, float oct, float lac, float gain) {
  float sum = 0.0, amp = 0.5, norm = 0.0;
  float n = clamp(floor(oct), 1.0, 6.0);
  for (int i = 0; i < 6; i++) {
    if (float(i) >= n) break;
    sum += amp * GenValueNoise(p);
    norm += amp;
    p *= lac; amp *= gain;
  }
  return norm > 0.0 ? sum / norm : 0.0;
}
`;

// ---------------------------------------------------------------- familias (15-gen-main, 16-geo, 17-gradient, 18-lines, 19-organic)

const ORGANIC = `
float OrgPlasma(float2 p, float t, float warp) {
  if (warp > 0.001) {
    float2 w = float2(GenFbm(p * 0.5 + t * 0.05, 3.0, 2.0, 0.5),
                      GenFbm(p * 0.5 - t * 0.04 + 7.3, 3.0, 2.0, 0.5));
    p += (w - 0.5) * warp * 4.0;
  }
  float v = sin(p.x + t);
  v += sin((p.y + t) * 0.7);
  v += sin((p.x + p.y + t) * 0.5);
  float2 c = p + 0.6 * float2(sin(t * 0.33), cos(t * 0.41));
  v += sin(length(c) * 2.0 + t);
  return v * 0.25;
}
float OrgClouds(float2 p, float t, float4 o) {
  float n = GenFbm(p * 0.6 + float2(t * 0.06, t * 0.02),
                   max(o.x, 1.0), max(o.y, 1.2), clamp(o.z, 0.1, 0.9));
  return n * 2.0 - 1.0;
}
float OrgAurora(float2 p, float t) {
  float n = GenFbm(float2(p.x * 0.8 + t * 0.15, t * 0.1), 3.0, 2.0, 0.5);
  float d = p.y - (n - 0.5) * 1.2;
  float band = exp(-d * d * 6.0);
  band *= 0.55 + 0.45 * GenFbm(float2(p.x * 4.0, t * 0.3), 2.0, 2.0, 0.5);
  return band * 2.0 - 1.0;
}
float OrgFluid(float2 p, float t, float4 o) {
  float2 q = float2(GenFbm(p + t * 0.10, 3.0, 2.0, 0.5),
                    GenFbm(p + 5.2 - t * 0.08, 3.0, 2.0, 0.5));
  float2 r = float2(GenFbm(p + 4.0 * q + 1.7, 3.0, 2.0, 0.5),
                    GenFbm(p + 4.0 * q + 9.2, 3.0, 2.0, 0.5));
  return GenFbm(p + 4.0 * r, max(o.x, 1.0), max(o.y, 1.2), clamp(o.z, 0.1, 0.9)) * 2.0 - 1.0;
}
float OrgMetaballs(float2 p, float t, float4 a, float4 b) {
  float sum = 0.0;
  float n = clamp(a.x, 2.0, 8.0);
  float rad = max(a.y, 0.05);
  for (int k = 0; k < 8; k++) {
    float fk = float(k);
    if (fk >= float(int(n))) break;
    float2 c = 0.7 * float2(sin(t * (0.30 + fk * 0.07) + fk * 2.1),
                            cos(t * (0.25 + fk * 0.05) + fk * 1.3));
    float2 d = p - c;
    sum += rad * rad / max(dot(d, d), 0.0001);
  }
  return saturate(sum - max(b.w, 0.0)) * 2.0 - 1.0;
}
float4 spMain(float2 uv) {
  float2 p = GenField(uv) + uP1.xy * uHead.y;
  float t = uHead.y;
  float k = uHead.x;
  float v;
  if (k < 0.5)      v = OrgPlasma(p, t, uP0.w);
  else if (k < 1.5) v = OrgClouds(p, t, uP0);
  else if (k < 2.5) v = OrgAurora(p, t);
  else if (k < 3.5) v = OrgFluid(p, t, uP0);
  else              v = OrgMetaballs(p, t, uP0, uP1);
  v = clamp(v * (1.0 + max(uP1.z, 0.0)), -1.0, 1.0);
  float field = saturate(0.5 + 0.5 * v * uMod.x);
  return GenOut(GenRamp(field), 1.0);
}
`;

const GEO = `
float GeoTunnel(float2 p, float t, float4 a, float4 b) {
  float r = max(length(p), 0.0001);
  float ang = atan2(p.y, p.x) / (2.0 * kPI);
  float depth = 1.0 / r + t;
  float v = frac(depth * max(a.y, 0.5) * 0.5 + ang * a.z);
  float band = abs(v * 2.0 - 1.0);
  float fog = saturate(r * 1.2);
  return pow(band, max(a.w, 0.05)) * fog;
}
float GeoKaleido(float2 p, float t, float4 a) {
  float seg = max(a.x, 2.0);
  float r = length(p);
  float ang = atan2(p.y, p.x);
  float stepA = 6.2831853 / seg;
  ang = abs(frac(ang / stepA + 0.5) - 0.5) * stepA;
  float2 q = float2(cos(ang), sin(ang)) * r;
  float f = max(a.y, 0.5) * 3.0;
  return saturate(0.5 + 0.5 * sin(q.x * f + t) * sin(q.y * f - t));
}
float GeoGrid(float2 p, float t, float4 a, float4 b) {
  float cells = max(a.y, 1.0);
  float2 g = frac(p * cells) - 0.5;
  float th = max(a.w, 0.01) * 0.08;
  float dist = min(abs(g.x), abs(g.y));
  float on = 1.0 - smoothstep(th, th + max(b.w, 0.004), dist);
  return saturate(on * (0.55 + 0.45 * sin(t * 2.0 - length(p) * 2.0)));
}
float GeoRays(float2 p, float t, float4 a) {
  float ang = atan2(p.y, p.x);
  float v = 0.5 + 0.5 * sin(ang * max(a.x, 1.0) + t);
  return pow(v, max(a.w, 0.05) * 4.0) * saturate(length(p) * 1.5);
}
float2 GeoBorderRect(float2 q, float4 rc, float th, float inset, float radius,
                     float dash, float corner, float feather, float t) {
  float asp = uHead.z;
  float2 c = float2((rc.x + rc.z * 0.5) * asp, rc.y + rc.w * 0.5);
  float2 hf = max(float2(rc.z * 0.5 * asp, rc.w * 0.5) - inset, float2(0.0, 0.0));
  float r = min(max(radius, 0.0), min(hf.x, hf.y));
  float2 d = abs(q - c) - (hf - r);
  float sd = length(max(d, float2(0.0, 0.0))) + min(max(d.x, d.y), 0.0) - r;
  float lc = 1.0 - smoothstep(th - feather, th + feather, abs(sd));
  float fc = 1.0 - smoothstep(-feather, feather, sd);
  float2 e = hf - abs(q - c);
  if (corner > 0.0) {
    lc *= (1.0 - smoothstep(corner, corner + feather * 2.0, e.x))
        * (1.0 - smoothstep(corner, corner + feather * 2.0, e.y));
  }
  if (dash > 0.0) {
    float along = e.x < e.y ? q.y : q.x;
    float w = clamp(feather / dash, 0.002, 0.25);
    float ph = frac(along / dash + t);
    lc *= smoothstep(0.0, w, ph) * (1.0 - smoothstep(0.5 - w, 0.5, ph));
  }
  return float2(lc, fc);
}
float4 GeoBorder(float2 uv) {
  float2 q = uv * float2(uHead.z, 1.0);
  float th = max(uP0.w, 0.0) * 0.005;
  float inset = uP0.x * 0.01;
  float radius = uP0.y * 0.01;
  float dash = max(uP0.z, 0.0) * 0.01;
  float corner = max(uP1.x, 0.0) * 0.01;
  float fillA = saturate(uP1.y);
  float feather = max(uP1.w, 0.0) * 0.01;
  float2 acc = GeoBorderRect(q, float4(0.0, 0.0, 1.0, 1.0), th, inset, radius, dash, corner, feather, uHead.y);
  float lw = saturate(acc.x * uMod.x);
  float fw = saturate(acc.y) * fillA * uMod.x * (1.0 - lw);
  float cov = lw + fw;
  float3 rgb = (GenRamp(1.0) * lw + GenRamp(0.0) * fw) / max(cov, 0.0001);
  return GenOut(rgb, cov);
}
float4 spMain(float2 uv) {
  float t = uHead.y, k = uHead.x;
  if (k > 3.5) return GeoBorder(uv);
  float2 p = GenField(uv) + uP1.xy;
  float s = sin(uP1.z), c = cos(uP1.z);
  p = float2(p.x * c - p.y * s, p.x * s + p.y * c);
  float v;
  if (k < 0.5)      v = GeoTunnel(p, t, uP0, uP1);
  else if (k < 1.5) v = GeoKaleido(p, t, uP0);
  else if (k < 2.5) v = GeoGrid(p, t, uP0, uP1);
  else              v = GeoRays(p, t, uP0);
  float field = saturate(v * uMod.x);
  return GenOut(GenRamp(field), 1.0);
}
`;

const FIELD = `
float4 spMain(float2 uv) {
  float t = uHead.y;
  float2 p = GenField(uv);
  // (reconstruido) ángulo del campo: inclina la lluvia
  float sa = sin(uP1.z), ca = cos(uP1.z);
  p = float2(p.x * ca - p.y * sa, p.x * sa + p.y * ca);
  float density = max(uP0.x, 1.0);
  float2 q = p * density + uP1.xy * t;
  float2 cell = floor(q);
  float2 f = q - cell;
  float kind = uHead.x;
  float acc = 0.0;
  for (int y = -1; y <= 1; y++) {
    for (int x = -1; x <= 1; x++) {
      float2 c = cell + float2(float(x), float(y));
      float2 pos = float2(GenHash(c), GenHash(c + 37.0));
      float tw = 0.55 + 0.45 * sin(t * (1.0 + pos.x * 3.0) + pos.y * 6.2831);
      float sz = max(uP0.y, 0.001) * (0.5 + max(uP0.z, 0.0) * pos.x);
      float2 d2 = f - float2(float(x), float(y)) - pos;
      if (kind < 0.5) {
        float q2 = saturate(1.0 - length(d2) / sz);
        acc += tw * q2 * q2;
      } else if (kind < 1.5) {
        float soft = clamp(max(uP0.w, 0.0), 0.02, 1.0);
        acc += 1.0 - smoothstep(sz * (1.0 - soft), sz, length(d2));
      } else {
        float2 e = float2(d2.x, frac(d2.y + t * (0.6 + pos.x)) - 0.5);
        e.y /= max(uP1.w, 0.05);
        float q2 = saturate(1.0 - length(e) / sz);
        acc += q2 * q2;
      }
    }
  }
  float cov = saturate(acc * uMod.x);
  return GenOut(GenRamp(cov), cov);
}
`;

const GRADIENT = `
float GradMesh(float2 p, float t, float4 a, float4 b) {
  float2 c0 = 0.6 * float2(sin(t * 0.31), cos(t * 0.27));
  float2 c1 = 0.6 * float2(cos(t * 0.23 + 1.7), sin(t * 0.19 + 0.5));
  float soft = max(b.x, 0.05);
  float2 d0 = p - c0, d1 = p - c1;
  float v = exp(-dot(d0, d0) / soft) * 0.6 + exp(-dot(d1, d1) / soft) * 0.4;
  return v + a.z * sin(p.y * max(a.w, 0.1) + t + b.z);
}
float GradWaves(float2 p, float t, float4 a, float4 b) {
  float phase = sin(p.x * 0.7 + t * 0.6) * max(a.z, 0.0) * 4.0;
  float v = sin(p.y * max(a.w, 0.1) + t + phase + b.z);
  float bands = max(b.y, 1.0);
  v = 0.5 + 0.5 * v;
  return bands > 1.5 ? floor(v * bands) / max(bands - 1.0, 1.0) : v;
}
float GradBreathe(float2 p, float t, float4 a, float4 b) {
  float2 dir = float2(cos(a.y), sin(a.y));
  float v = dot(p, dir) * 0.5 + 0.5;
  return v + (sin(t + b.z) * 0.5) * 0.4;
}
float4 spMain(float2 uv) {
  float2 p = GenField(uv);
  float t = uHead.y, k = uHead.x;
  float v;
  if (k < 0.5)      v = GradMesh(p, t, uP0, uP1);
  else if (k < 1.5) v = GradWaves(p, t, uP0, uP1);
  else              v = GradBreathe(p, t, uP0, uP1);
  float field = saturate(v * uMod.x);
  return GenOut(GenRamp(field), 1.0);
}
`;

const LINES = `
float LinStack(float y, float count, float thick, float feather) {
  float sp = 2.0 / max(count, 1.0);
  float d = abs(frac(y / sp + 0.5) - 0.5) * sp;
  float th = max(thick, 0.001) * sp * 0.5;
  return 1.0 - smoothstep(th, th + max(feather, 0.0005), d);
}
float LinWave(float2 p, float t, float4 a, float4 b) {
  float disp = a.z * sin(p.x * max(a.w, 0.05) + t + p.y * b.y);
  return LinStack(p.y - disp, a.x, a.y, b.w);
}
float LinStraight(float2 p, float t, float4 a, float4 b) {
  return LinStack(p.y + t * 0.2, a.x, a.y, b.w);
}
float LinPerspective(float2 p, float t, float4 a, float4 b) {
  float y = p.y;
  if (y <= 0.002) return 0.0;
  float z = 1.0 / y;
  float x = p.x * z;
  float th = max(a.y, 0.001) * 0.06;
  float fw = max(b.w, 0.0008);
  float lx = abs(frac(x * max(a.x, 1.0) * 0.25) - 0.5);
  float lz = abs(frac(z * max(b.z, 0.1) - t) - 0.5);
  float g = max(1.0 - smoothstep(th, th + fw, lx),
                1.0 - smoothstep(th, th + fw, lz));
  return g * saturate(y * 4.0);
}
float LinContour(float2 p, float t, float4 a, float4 b) {
  float n = GenFbm(p * 0.8 + float2(t * 0.05, t * 0.02), 4.0, 2.0, 0.5);
  float v = abs(frac(n * max(a.x, 1.0)) - 0.5);
  float th = max(a.y, 0.001) * 0.05;
  return 1.0 - smoothstep(th, th + max(b.w, 0.0008), v);
}
float4 spMain(float2 uv) {
  float2 p = GenField(uv);
  float t = uHead.y, k = uHead.x;
  if (k < 1.5 || k > 2.5) {
    float s = sin(uP1.x), c = cos(uP1.x);
    p = float2(p.x * c - p.y * s, p.x * s + p.y * c);
  }
  float cov;
  if (k < 0.5)      cov = LinWave(p, t, uP0, uP1);
  else if (k < 1.5) cov = LinStraight(p, t, uP0, uP1);
  else if (k < 2.5) cov = LinPerspective(p, t, uP0, uP1);
  else              cov = LinContour(p, t, uP0, uP1);
  cov = saturate(cov * uMod.x);
  return GenOut(GenRamp(cov), cov);
}
`;

const FAMILY_SRC = { organic: ORGANIC, geo: GEO, field: FIELD, gradient: GRADIENT, lines: LINES } as const;
type Family = keyof typeof FAMILY_SRC;
const FAMILY_CAT: Record<Family, GenCategory> = { organic: 'organicos', geo: 'geometricos', field: 'particulas', gradient: 'gradientes', lines: 'lineas' };

// ---------------------------------------------------------------- tabla de generadores

/** [clave, min, max, paso, valor por defecto] */
type Own = [string, number, number, number, number];
interface Spec {
  family: Family; key: string; kind: number;
  /** velocidad e intensidad de fábrica (la intensidad es 1 si falta) */
  speed: number; intensity?: number;
  /** escala por defecto (null = el generador no la usa) */
  scale: number | null;
  own: Own[];
  /** expresión GLSL de cada componente (x,y,z,w) de uP0 y uP1 */
  p0: [string, string, string, string];
  p1: [string, string, string, string];
  colors: string[];
  /** valor del 3er color opcional */
  extra?: string;
}
const Z = '0.0';
const ROT = 'radians(u_rotate)';
const FEATHER = '(u_scale * 0.0025)'; // suavidad fija de los bordes cuando el generador no la expone
const rotate: Own = ['rotate', -180, 180, 1, 0];
const contrast: Own = ['contrast', 0, 3, 0.05, 0];
const fbmOwn: Own[] = [['octaves', 1, 6, 1, 4], ['lacunarity', 1.2, 3, 0.05, 2], ['gain', 0.1, 0.9, 0.05, 0.5], contrast];

const SPECS: Spec[] = [
  { family: 'organic', key: 'plasma', kind: 0, speed: 1, scale: 3, colors: ['#0b1b3a', '#3f7fd6'], extra: '#9fd0ff',
    own: [['warp', 0, 2, 0.05, 0.25], contrast, ['driftX', -1, 1, 0.01, 0], ['driftY', -1, 1, 0.01, 0]],
    p0: [Z, Z, Z, 'u_warp'], p1: ['u_driftX', 'u_driftY', 'u_contrast', Z] },
  { family: 'organic', key: 'clouds', kind: 1, speed: 1, scale: 4, colors: ['#101826', '#8fb7e8'], extra: '#ffffff',
    own: [['octaves', 1, 6, 1, 4], ['lacunarity', 1, 3.3, 0.05, 2], ['gain', 0, 1, 0.05, 0.5], ['contrast', 0, 2, 0.05, 0.2]],
    p0: ['u_octaves', 'u_lacunarity', 'u_gain', Z], p1: [Z, Z, 'u_contrast', Z] },
  { family: 'organic', key: 'aurora', kind: 2, speed: 0.8, scale: 2.2, intensity: 1.2, colors: ['#04070f', '#2fd6a0', '#5f4fd8'],
    own: [['contrast', 0, 2, 0.05, 0.4], ['driftX', -1, 1, 0.01, 0]],
    p0: [Z, Z, Z, Z], p1: ['u_driftX', Z, 'u_contrast', Z] },
  { family: 'organic', key: 'fluid', kind: 3, speed: 0.7, scale: 2.5, colors: ['#0a0a12', '#c9a227', '#7a2e2e'],
    own: [['octaves', 1, 6, 1, 4], ['lacunarity', 1, 3.3, 0.05, 2], ['gain', 0, 1, 0.05, 0.5], ['contrast', 0, 2, 0.05, 0.3]],
    p0: ['u_octaves', 'u_lacunarity', 'u_gain', Z], p1: [Z, Z, 'u_contrast', Z] },
  { family: 'organic', key: 'metaballs', kind: 4, speed: 0.8, scale: 1.6, colors: ['#07020f', '#ff5ea8'], extra: '#ffd0e4',
    own: [['count', 2, 8, 1, 5], ['radius', 0.05, 0.6, 0.01, 0.22], ['threshold', 0, 2, 0.05, 0.6]],
    p0: ['u_count', 'u_radius', Z, Z], p1: [Z, Z, Z, 'u_threshold'] },

  { family: 'geo', key: 'tunnel', kind: 0, speed: 0.6, scale: 1.4, colors: ['#05060f', '#7b5cff'], extra: '#ffffff',
    own: [['repeat', 1, 7, 0.1, 3], ['twist', -1, 1, 0.05, 0], ['thickness', 0, 4, 0.05, 1], rotate],
    p0: [Z, 'u_repeat', 'u_twist', '(1.0 / max(u_thickness, 0.05))'], p1: [Z, Z, ROT, Z] },
  { family: 'geo', key: 'kaleido', kind: 1, speed: 0.7, scale: 2, colors: ['#0a0512', '#41d6ff', '#ff7ad5'],
    own: [['sides', 2, 16, 1, 6], ['repeat', 0, 8, 0.1, 1.5], rotate],
    p0: ['u_sides', 'u_repeat', Z, Z], p1: [Z, Z, ROT, Z] },
  { family: 'geo', key: 'grid', kind: 2, speed: 1, scale: 3, colors: ['#05070d', '#4de0c0'], extra: '#ffffff',
    own: [['cells', 1, 6, 1, 2], ['thickness', 0, 3, 0.05, 0.6], ['feather', 0, 0.05, 0.001, 0.008], rotate],
    p0: [Z, 'u_cells', Z, 'u_thickness'], p1: [Z, Z, ROT, 'u_feather'] },
  { family: 'geo', key: 'rays', kind: 3, speed: 0.5, scale: 1.6, colors: ['#070510', '#ffd98a'], extra: '#ffffff',
    own: [['count', 2, 32, 1, 10], ['sharpness', 0, 3, 0.05, 1], rotate],
    p0: ['u_count', Z, Z, 'u_sharpness'], p1: [Z, Z, ROT, Z] },
  // Borda: colores no leídos, se dejaron los de Avivo.
  { family: 'geo', key: 'border', kind: 4, speed: 1, scale: null, colors: ['#0b1b3a', '#fdb913'],
    own: [['thickness', 0, 5, 0.05, 0.6], ['inset', 0, 30, 0.5, 0], ['corner', 0, 50, 1, 0], ['dash', 0, 50, 1, 0],
      ['radius', 0, 30, 0.5, 0], ['fill', 0, 1, 0.05, 0], ['feather', 0, 2, 0.05, 0.15]],
    p0: ['u_inset', 'u_radius', 'u_dash', 'u_thickness'], p1: ['u_corner', 'u_fill', Z, 'u_feather'] },

  { family: 'field', key: 'starfield', kind: 0, speed: 1, scale: 2, colors: ['#1b2a4a', '#ffffff'], extra: '#ffe9c0',
    own: [['density', 1, 20, 1, 6], ['size', 0, 0.5, 0.01, 0.15], ['sizeVar', 0, 2, 0.05, 1], ['driftX', -1, 1, 0.01, 0.1], ['driftY', -1, 1, 0.01, 0]],
    p0: ['u_density', 'u_size', 'u_sizeVar', Z], p1: ['u_driftX', 'u_driftY', Z, Z] },
  { family: 'field', key: 'bokeh', kind: 1, speed: 0.4, scale: 2, colors: ['#0b0a1a', '#ffd6a5'], extra: '#ffffff',
    own: [['density', 1, 12, 1, 3], ['size', 0.05, 0.6, 0.01, 0.3], ['sizeVar', 0, 2, 0.05, 1], ['blur', 0, 1, 0.02, 0.6], ['driftX', -1, 1, 0.01, 0.05]],
    p0: ['u_density', 'u_size', 'u_sizeVar', 'u_blur'], p1: ['u_driftX', Z, Z, Z] },
  { family: 'field', key: 'rain', kind: 2, speed: 1.4, scale: 3, colors: ['#0a1420', '#bfe8ff'], extra: '#ffffff',
    own: [['density', 2, 24, 1, 10], ['size', 0, 0.3, 0.01, 0.06], ['trail', 1, 12, 0.1, 4], ['angle', -45, 45, 1, 0]],
    p0: ['u_density', 'u_size', Z, Z], p1: [Z, Z, 'radians(u_angle)', 'u_trail'] },

  { family: 'gradient', key: 'mesh', kind: 0, speed: 0.5, scale: 1.2, colors: ['#111a2e', '#e0763c', '#8f2f6b'],
    own: [['softness', 0.05, 1.5, 0.05, 0.5], ['waveAmp', 0, 1, 0.05, 0], ['waveFreq', 0.1, 10, 0.1, 3]],
    p0: [Z, Z, 'u_waveAmp', 'u_waveFreq'], p1: ['u_softness', Z, Z, Z] },
  { family: 'gradient', key: 'waves', kind: 1, speed: 0.8, scale: 2.5, colors: ['#0d1b2a', '#6fb3d2'], extra: '#ffffff',
    own: [['waveAmp', 0, 1, 0.05, 0.3], ['waveFreq', 0, 10, 0.1, 2.5], ['bands', 1, 12, 1, 1], ['phase', 0, 6.28, 0.05, 0]],
    p0: [Z, Z, 'u_waveAmp', 'u_waveFreq'], p1: [Z, 'u_bands', 'u_phase', Z] },
  // Respiração: en la app de origen estaba modificado (valores de fábrica no leídos): se dejaron los de Avivo.
  { family: 'gradient', key: 'breathe', kind: 2, speed: 1, scale: 2, colors: ['#1d1a38', '#6a5fbd'], extra: '#c9c0ff',
    own: [['angle', -180, 180, 1, 90], ['phase', 0, 6.28, 0.05, 0]],
    p0: [Z, 'radians(u_angle)', Z, Z], p1: [Z, Z, 'u_phase', Z] },

  // Ondas (linhas): colores no leídos, se dejaron los de Avivo.
  { family: 'lines', key: 'wave', kind: 0, speed: 1, scale: 1.2, colors: ['#0b1b3a', '#7fd0ff'], extra: '#ffffff',
    own: [['count', 2, 120, 1, 24], ['thickness', 0, 1, 0.01, 0.15], ['amplitude', 0, 0.75, 0.01, 0.12], ['frequency', 0, 8, 0.1, 1.5], ['spread', 0, 2.4, 0.05, 1.5], ['angle', -90, 90, 1, 0]],
    p0: ['u_count', 'u_thickness', 'u_amplitude', 'u_frequency'], p1: ['radians(u_angle)', 'u_spread', Z, FEATHER] },
  { family: 'lines', key: 'straight', kind: 1, speed: 0.6, scale: 1.2, colors: ['#101010', '#f2f2f2'], extra: '#7fd0ff',
    own: [['count', 2, 160, 1, 30], ['thickness', 0, 1, 0.01, 0.35], ['angle', -90, 90, 1, 0]],
    p0: ['u_count', 'u_thickness', Z, Z], p1: ['radians(u_angle)', Z, Z, FEATHER] },
  { family: 'lines', key: 'perspective', kind: 2, speed: 0.8, scale: 1, colors: ['#0b0220', '#ff3ea5'], extra: '#ffd0ec',
    own: [['count', 2, 34, 1, 8], ['thickness', 0, 2, 0.05, 0.5], ['depth', 0.1, 3, 0.05, 0.6], ['feather', 0, 0.025, 0.0005, 0.003]],
    p0: ['u_count', 'u_thickness', Z, Z], p1: [Z, Z, 'u_depth', 'u_feather'] },
  { family: 'lines', key: 'contour', kind: 3, speed: 0.6, scale: 2.5, colors: ['#0d1512', '#9df5c2'], extra: '#ffffff',
    own: [['count', 2, 36, 1, 10], ['thickness', 0, 1, 0.01, 0.25], ['feather', 0, 0.02, 0.0005, 0.004]],
    p0: ['u_count', 'u_thickness', Z, Z], p1: [Z, Z, Z, 'u_feather'] },
];

/** Presets de fábrica: ajustes guardados sobre un generador base. */
interface Preset { id: string; name: [string, string]; base: string; speed: number; scale: number; intensity: number; vals: Record<string, number>; colors: string[] }
const PRESETS: Preset[] = [
  { id: 'plasma1', name: ['Plasma 1', 'Plasma 1'], base: 'plasma', speed: 1, scale: 1.5, intensity: 2, vals: { warp: 0.25, contrast: 0, driftX: 0, driftY: 0 }, colors: ['#0b1b3a', '#3f7fd6'] },
  { id: 'aurora', name: ['Aurora 2', 'Aurora 2'], base: 'aurora', speed: 0.56, scale: 0.44, intensity: 0.36, vals: { contrast: 0.6, driftX: -0.2 }, colors: ['#04070f', '#22002b', '#ff005f'] },
  { id: 'fluido1', name: ['Fluido 1', 'Fluido 1'], base: 'fluid', speed: 0.2, scale: 0.2, intensity: 1, vals: { octaves: 4, lacunarity: 2, gain: 0.5, contrast: 0.3 }, colors: ['#0a0a12', '#c92626', '#ff8800'] },
  { id: 'fluido2', name: ['Fluido 2', 'Fluido 2'], base: 'fluid', speed: 0.2, scale: 0.2, intensity: 1, vals: { octaves: 4, lacunarity: 2, gain: 0.5, contrast: 0.3 }, colors: ['#0a0a12', '#0000ff', '#00ffff'] },
  { id: 'fluido3', name: ['Fluido 3', 'Fluido 3'], base: 'fluid', speed: 0.16, scale: 0.91, intensity: 0.86, vals: { octaves: 4, lacunarity: 1.24, gain: 0.8, contrast: 0.34 }, colors: ['#3f0000', '#ff7600', '#5b0000'] },
  { id: 'estrelas', name: ['Estrelas 2', 'Estrellas 2'], base: 'starfield', speed: 0.2, scale: 0.2, intensity: 1.42, vals: { density: 4.8, size: 0.5, sizeVar: 2, driftX: 0.1, driftY: 0.74 }, colors: ['#1b2a4a', '#00ff00'] },
  { id: 'mesh', name: ['Degradê mesh 2', 'Degradado mesh 2'], base: 'mesh', speed: 1.64, scale: 1.2, intensity: 0.9, vals: { softness: 0.82, waveAmp: 0, waveFreq: 0.1 }, colors: ['#160000', '#ff8800', '#ffe1bd'] },
  { id: 'metaballs', name: ['Metaballs 2', 'Metaballs 2'], base: 'metaballs', speed: 0.44, scale: 0.32, intensity: 0.88, vals: { count: 8, radius: 0.11, threshold: 0 }, colors: ['#000000', '#00ff88', '#00ff88'] },
];

// ---------------------------------------------------------------- armado

type Item = { label: string; hint: string; params: Record<string, string> };
type Lang = { families: Record<string, string>; items: Record<string, Record<string, Item>> };
const PT = i18n.pt as Lang;
const ES = i18n.es as Lang;

const AT = i18n as unknown as Record<'pt' | 'es', { audioTargets: Record<string, string> }>;
/** Textos del selector Áudio-reativo (0 Desligado, 1 Velocidade, 2 Escala, 3 Intensidade, 4 "1º parâmetro", 5 "2º parâmetro"). */
export const AUDIO_TARGET_LABELS: string[] = [0, 1, 2, 3, 4, 5].map(n => tr(AT.pt.audioTargets[n], AT.es.audioTargets[n]));

export const SP_FAMILY_LABEL: Record<GenCategory, string> = {
  organicos: tr(PT.families.organic, ES.families.organic), geometricos: tr(PT.families.geo, ES.families.geo),
  particulas: tr(PT.families.field, ES.families.field), gradientes: tr(PT.families.gradient, ES.families.gradient),
  lineas: tr(PT.families.lines, ES.families.lines),
};

// Rangos del original: velocidad 0-4, escala 0-12 (mín. 0.1 para no colapsar el campo), intensidad 0-200 %.
const speedP = (d: number): GenParam => ({ key: 'speed', label: tr('Velocidade', 'Velocidad'), min: 0, max: 4, step: 0.05, default: d });
const intensityP = (d: number): GenParam => ({ key: 'intensity', label: tr('Intensidade', 'Intensidad'), min: 0, max: 2, step: 0.05, default: d });
const common = {
  dim: { key: 'dim', label: tr('Escurecer', 'Oscurecer'), min: 0, max: 0.9, step: 0.05, default: 0.15 } as GenParam,
};

function buildFrag(s: Spec): string {
  return `${COMMON.replace('#define uHead', `const float KIND = ${s.kind}.0;\n#define uHead`)}
#define uP0 vec4(${s.p0.join(', ')})
#define uP1 vec4(${s.p1.join(', ')})
${FAMILY_SRC[s.family]}
vec3 effect(vec2 uv, vec2 p) {
  // el original tiene uv.y hacia abajo (D3D); gl_FragCoord tiene y hacia arriba
  return spMain(vec2(uv.x, 1.0 - uv.y)).rgb;
}`;
}

function toDef(s: Spec): ShaderGenDef {
  const it = PT.items[s.family][s.key], ie = ES.items[s.family][s.key];
  const own: GenParam[] = s.own.map(([key, min, max, step, def]) => ({
    key, min, max, step, default: def, label: tr(it.params[key] ?? key, ie.params[key] ?? it.params[key] ?? key),
  }));
  const scale: GenParam[] = s.scale === null ? [] : [{ key: 'scale', label: tr('Escala', 'Escala'), min: 0.1, max: 12, step: 0.05, default: s.scale }];
  return {
    id: `sp-${s.key}`, origin: 'sp', category: FAMILY_CAT[s.family],
    name: s.key === 'waves' ? tr('Ondas largas', 'Ondas largas') : s.key === 'wave' ? tr('Linha ondulada', 'Línea ondulada') : tr(it.label, ie.label), description: tr(it.hint, ie.hint),
    params: [speedP(s.speed), ...scale, intensityP(s.intensity ?? 1), ...own, common.dim],
    colors: s.colors, optionalColor3: s.colors.length === 2 ? s.extra : undefined,
    frag: buildFrag(s),
  };
}

const BASES = SPECS.map(toDef);

/** Un preset es el mismo shader con otros valores de fábrica (y otros colores). */
function presetDef(p: Preset): ShaderGenDef {
  const base = BASES.find(d => d.id === `sp-${p.base}`)!;
  const val: Record<string, number> = { speed: p.speed, scale: p.scale, intensity: p.intensity, ...p.vals };
  return {
    ...base, id: `sp-preset-${p.id}`, name: tr(p.name[0], p.name[1]), preset: true,
    description: tr(`Preset · base: ${base.name}`, `Preset · base: ${base.name}`),
    params: base.params.map(q => (q.key in val ? { ...q, default: val[q.key] } : q)),
    colors: p.colors, optionalColor3: p.colors.length === 2 ? base.optionalColor3 : undefined,
  };
}

export const SP_DEFS: ShaderGenDef[] = [...BASES, ...PRESETS.map(presetDef)];
