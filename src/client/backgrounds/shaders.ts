// Generadores de fondo con shaders propios (GLSL ES 1.0). Todo el código GLSL de aquí es original de Avivo.
// El prelude (uniforms comunes + helpers: hash, vnoise, fbm3/4/5, rot, ramp) vive en shader.ts.
// Convenciones: c1 = fondo profundo, c2 = color medio, c3 = acento / brillo. Todos usan u_time (ya con la velocidad),
// u_scale (más grande = más detalle), u_intensity (cuánta luz emite el efecto) y u_dim (oscurecer, lo aplica el motor).
import { tr } from '../i18n';
import type { GenParam, GenCategory } from './generators';

export interface ShaderGenDef {
  id: string;
  name: string;
  category: GenCategory;
  description: string;
  params: GenParam[];
  colors: string[];
  frag: string;
  /** 'sp' = generador clásico (clasicos.ts); si falta, es un generador propio de Avivo. */
  origin?: 'sp';
  /** Preset de fábrica sobre un generador base. */
  preset?: boolean;
  /** Si existe, el 3er color es opcional (botón "+ 3ª cor") y este es su valor al activarlo. */
  optionalColor3?: string;
}

// Parámetros comunes a todos los shaders.
const speed: GenParam = { key: 'speed', label: tr('Velocidade', 'Velocidad'), min: 0.1, max: 3, step: 0.05, default: 1 };
const scale: GenParam = { key: 'scale', label: tr('Escala', 'Escala'), min: 0.4, max: 2.5, step: 0.05, default: 1 };
const intensity: GenParam = { key: 'intensity', label: tr('Intensidade', 'Intensidad'), min: 0.2, max: 1.8, step: 0.05, default: 1 };
const dim: GenParam = { key: 'dim', label: tr('Escurecer', 'Oscurecer'), min: 0, max: 0.9, step: 0.05, default: 0.25 };

const own = (key: string, pt: string, es: string, min: number, max: number, step: number, def: number): GenParam =>
  ({ key, label: tr(pt, es), min, max, step, default: def });
/** speed, scale, intensity + propios + oscurecer (al final). */
const P = (...mine: GenParam[]): GenParam[] => [speed, scale, intensity, ...mine, dim];

export const SHADER_DEFS: ShaderGenDef[] = [
  // ======================================================== ORGÁNICOS
  {
    id: 'plasma', category: 'organicos',
    name: tr('Plasma suave', 'Plasma suave'),
    description: tr('Plasma líquido de cores profundas que se fundem devagar.', 'Plasma líquido de colores profundos que se funden despacio.'),
    params: P(own('distortion', 'Distorção', 'Distorsión', 0.2, 2.5, 0.05, 1), own('contrast', 'Contraste', 'Contraste', 0.5, 2.5, 0.05, 1.2),
      own('driftX', 'Deriva X', 'Deriva X', -1, 1, 0.05, 0.2), own('driftY', 'Deriva Y', 'Deriva Y', -1, 1, 0.05, 0.1)),
    colors: ['#0a0528', '#5a2a8a', '#f0b878'],
    frag: `
vec3 effect(vec2 uv, vec2 p){
  float t = u_time * 0.45;
  vec2 q = p * 1.5 * u_scale + vec2(u_driftX, u_driftY) * u_time * 0.6;
  float d = u_distortion;
  float v = sin(q.x * 1.3 + t);
  v += sin(q.y * 1.1 - t * 1.1 + d * sin(q.x * 0.6 + t * 0.5));
  v += sin((q.x + q.y) * 0.8 + t * 0.7 + d * sin(q.y * 0.9 - t));
  v += sin(length(q + vec2(sin(t * 0.6), cos(t * 0.5)) * 1.6) * 1.5 - t + d * 0.6 * sin(q.x * 0.4));
  v = v * 0.125 + 0.5;
  v = clamp((v - 0.5) * u_contrast + 0.5, 0.0, 1.0);
  v = v * v * (3.0 - 2.0 * v);
  return u_c1 * 0.5 + ramp(v) * u_intensity * 0.9;
}`,
  },
  {
    id: 'nubes', category: 'organicos',
    name: tr('Nuvens lentas', 'Nubes lentas'),
    description: tr('Nuvens suaves à deriva sobre um céu profundo.', 'Nubes suaves a la deriva sobre un cielo profundo.'),
    params: P(own('coverage', 'Cobertura', 'Cobertura', 0.2, 0.85, 0.05, 0.5), own('softness', 'Suavidade', 'Suavidad', 0.05, 1, 0.05, 0.5),
      own('driftX', 'Deriva X', 'Deriva X', -2, 2, 0.1, 0.6)),
    colors: ['#06122e', '#2d5c9e', '#f4dcc0'],
    frag: `
vec3 effect(vec2 uv, vec2 p){
  float t = u_time;
  vec2 q = p * 0.9 * u_scale;
  q.x += t * 0.05 * u_driftX;
  float n = fbm4(q + vec2(0.0, t * 0.02));
  float m = fbm4(q * 1.7 + n * 1.2 + vec2(t * 0.03, 0.0));
  float f = n * 0.6 + m * 0.4;
  float cov = 1.0 - u_coverage;
  float soft = 0.05 + u_softness * 0.3;
  float cloud = smoothstep(cov - soft, cov + soft, f);
  float f2 = fbm4(q + vec2(0.03, 0.06) + vec2(0.0, t * 0.02));
  float lit = clamp(0.5 + (n - f2) * 6.0, 0.0, 1.0);
  vec3 sky = mix(u_c2 * 0.75, u_c1, smoothstep(-0.8, 1.0, p.y));
  vec3 cc = mix(sky * 1.25 + u_c2 * 0.2, u_c3, lit * 0.65) * u_intensity;
  return mix(sky, cc, cloud * 0.9);
}`,
  },
  {
    id: 'aurora', category: 'organicos',
    name: tr('Aurora boreal', 'Aurora boreal'),
    description: tr('Cortinas de luz que ondulam em um céu noturno.', 'Cortinas de luz que ondulan en un cielo nocturno.'),
    params: P(own('bands', 'Faixas', 'Bandas', 1, 5, 1, 3), own('height', 'Altura', 'Altura', 0.2, 1.4, 0.05, 0.65), own('wave', 'Ondulação', 'Ondulación', 0.3, 2, 0.05, 1)),
    colors: ['#030a1c', '#12907a', '#7d5cd8'],
    frag: `
vec3 effect(vec2 uv, vec2 p){
  float t = u_time * 0.35;
  vec3 col = mix(u_c1 * 1.5, u_c1 * 0.5, smoothstep(-1.0, 1.0, p.y));
  for (int i = 0; i < 5; i++){
    float fi = float(i);
    if (fi >= u_bands) break;
    float ph = fi * 1.9;
    float cy = -0.1 + fi * 0.14
      + 0.22 * u_wave * sin(p.x * 1.1 * u_scale + t * 0.8 + ph)
      + 0.08 * u_wave * sin(p.x * 2.9 * u_scale - t * 1.3 + ph * 2.0);
    float d = p.y - cy;
    float rays = 0.5 + 0.5 * vnoise(vec2(p.x * 7.0 * u_scale + fi * 13.0, t * 0.9));
    float curtain = exp(-max(d, 0.0) * 3.5 / u_height) * smoothstep(-0.12, 0.03, d);
    vec3 cc = mix(u_c2, u_c3, clamp(fi / 4.0 + d * 0.5, 0.0, 1.0));
    col += cc * curtain * (0.35 + 0.65 * rays) * 0.5 * u_intensity;
  }
  return col;
}`,
  },
  {
    id: 'fluido', category: 'organicos',
    name: tr('Tinta fluida', 'Tinta fluida'),
    description: tr('Tinta em movimento, deformada por camadas de ruído.', 'Tinta en movimiento, deformada por capas de ruido.'),
    params: P(own('distortion', 'Distorção', 'Distorsión', 0.3, 3, 0.05, 1.2), own('contrast', 'Contraste', 'Contraste', 0.5, 2.5, 0.05, 1.4)),
    colors: ['#08122e', '#1f5aa6', '#e6b25c'],
    frag: `
vec3 effect(vec2 uv, vec2 p){
  float t = u_time * 0.12;
  vec2 q = p * 1.1 * u_scale;
  vec2 a = vec2(fbm3(q + vec2(0.0, t)), fbm3(q + vec2(5.2, 1.3) - t));
  vec2 w = q + u_distortion * 2.0 * a;
  vec2 b = vec2(fbm3(w + vec2(1.7, 9.2) + t * 0.7), fbm3(w + vec2(8.3, 2.8) - t * 0.6));
  float f = fbm4(q + u_distortion * 2.0 * b);
  float v = clamp((f - 0.5) * u_contrast + 0.5, 0.0, 1.0);
  vec3 col = ramp(v);
  col = mix(col, u_c3, clamp(length(b - 0.5) * 1.3 - 0.3, 0.0, 1.0) * 0.45);
  return u_c1 * 0.4 + col * u_intensity * 0.85;
}`,
  },
  {
    id: 'metaballs', category: 'organicos',
    name: tr('Gotas de luz', 'Gotas de luz'),
    description: tr('Gotas de luz que se unem e se separam como líquido.', 'Gotas de luz que se unen y se separan como líquido.'),
    params: P(own('count', 'Quantidade', 'Cantidad', 2, 8, 1, 5), own('size', 'Tamanho', 'Tamaño', 0.08, 0.5, 0.01, 0.28), own('glow', 'Brilho', 'Brillo', 0.2, 1.5, 0.05, 0.8)),
    colors: ['#070d24', '#2a56a8', '#f0c070'],
    frag: `
vec3 effect(vec2 uv, vec2 p){
  float t = u_time * 0.5;
  float f = 0.0;
  float r = u_size / u_scale;
  for (int i = 0; i < 8; i++){
    float fi = float(i);
    if (fi >= u_count) break;
    vec2 c = vec2(sin(t * (0.37 + 0.11 * fi) + fi * 2.3) * 1.2, cos(t * (0.29 + 0.09 * fi) + fi * 1.7) * 0.65);
    vec2 d = p - c;
    float rr = r * (0.75 + 0.5 * hash11(fi + 3.0));
    f += rr * rr / (dot(d, d) + 0.003);
  }
  float body = smoothstep(0.85, 1.15, f);
  float halo = 1.0 - exp(-f * 0.7);
  vec3 col = u_c1 + u_c2 * halo * 0.4 * u_glow * u_intensity;
  vec3 ball = mix(u_c2, u_c3, smoothstep(1.0, 3.5, f));
  return mix(col, ball * (0.75 + 0.25 * u_intensity), body * 0.9);
}`,
  },

  // ======================================================== GEOMÉTRICOS
  {
    id: 'tunel', category: 'geometricos',
    name: tr('Túnel de luz', 'Túnel de luz'),
    description: tr('Um túnel poligonal infinito que avança em profundidade.', 'Un túnel poligonal infinito que avanza en profundidad.'),
    params: P(own('sides', 'Lados', 'Lados', 3, 12, 1, 6), own('twist', 'Giro', 'Giro', -2, 2, 0.05, 0.4), own('thickness', 'Espessura', 'Grosor', 0.05, 0.6, 0.01, 0.22)),
    colors: ['#050a1e', '#2b58b0', '#f3c46d'],
    frag: `
vec3 effect(vec2 uv, vec2 p){
  float t = u_time;
  float n = floor(u_sides + 0.5);
  float seg = TAU / n;
  float r = length(p);
  float a0 = atan(p.y, p.x) + PI + u_twist * (0.12 * t + 0.35 / (r + 0.25));
  float aa = mod(a0, seg) - seg * 0.5;
  float rp = r * cos(aa) / cos(seg * 0.5);
  float z = 0.55 * u_scale / (rp + 0.04) + t * 1.1;
  float ring = 1.0 - smoothstep(0.0, u_thickness, abs(fract(z) - 0.5) * 2.0);
  float spoke = exp(-(seg * 0.5 - abs(aa)) * 16.0);
  float fog = smoothstep(0.0, 0.6, rp);
  vec3 lc = mix(u_c2, u_c3, 0.5 + 0.5 * sin(z * 0.35));
  vec3 col = u_c1 * 0.7 + lc * ring * 0.75 * u_intensity + u_c2 * spoke * 0.5 * u_intensity;
  col *= fog;
  col += u_c2 * 0.18 * exp(-r * 2.5);
  return col;
}`,
  },
  {
    id: 'caleidoscopio', category: 'geometricos',
    name: tr('Mandala', 'Mandala'),
    description: tr('Padrão simétrico em espelho que gira e se transforma.', 'Patrón simétrico en espejo que gira y se transforma.'),
    params: P(own('segments', 'Segmentos', 'Segmentos', 3, 16, 1, 8), own('rotation', 'Rotação', 'Rotación', -1, 1, 0.05, 0.25), own('detail', 'Detalhe', 'Detalle', 0.5, 2, 0.05, 1)),
    colors: ['#070a26', '#3b3a9a', '#f1be78'],
    frag: `
vec3 effect(vec2 uv, vec2 p){
  float t = u_time * 0.3;
  float n = floor(u_segments + 0.5);
  float seg = TAU / n;
  float r = length(p);
  float a = atan(p.y, p.x) + PI + t * u_rotation;
  a = abs(mod(a, seg) - seg * 0.5);
  vec2 q = vec2(cos(a), sin(a)) * r * (2.2 * u_scale);
  float f = fbm4(q + vec2(t * 0.6, -t * 0.4));
  float g = fbm3(q * 1.8 - f * u_detail + t * 0.2);
  float bands = 0.5 + 0.5 * sin((f + g) * 6.0 * u_detail + t * 2.0);
  float v = clamp(f * 0.55 + g * 0.3 + bands * 0.25, 0.0, 1.0);
  v = smoothstep(0.3, 0.95, v) * 0.8;
  vec3 col = ramp(v) * u_intensity;
  col *= 1.0 - 0.55 * smoothstep(0.8, 2.0, r);
  return u_c1 * 0.4 + col * 0.9;
}`,
  },
  {
    id: 'grilla', category: 'geometricos',
    name: tr('Grade neon', 'Grilla neón'),
    description: tr('Grade de quadrados que pulsam em ondas a partir do centro.', 'Grilla de cuadrados que pulsan en ondas desde el centro.'),
    params: P(own('columns', 'Colunas', 'Columnas', 3, 24, 1, 10), own('thickness', 'Espessura', 'Grosor', 0.02, 0.3, 0.01, 0.08), own('pulse', 'Pulso', 'Pulso', 0.1, 1.5, 0.05, 0.7)),
    colors: ['#060b22', '#2c58aa', '#f2c26e'],
    frag: `
vec3 effect(vec2 uv, vec2 p){
  float cols = floor(u_columns + 0.5);
  float cell = 2.0 * ASP / cols;
  vec2 g = p / cell;
  vec2 id = floor(g);
  vec2 f = fract(g) - 0.5;
  float dist = length((id + 0.5) * cell);
  float wave = 0.5 + 0.5 * sin(dist * 2.2 * u_scale - u_time * 2.0 + hash21(id) * 0.8);
  wave *= wave;
  float size = 0.14 + 0.3 * clamp(wave * u_pulse, 0.0, 1.2);
  float rad = 0.1;
  vec2 q = abs(f) - (size - rad);
  float d = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - rad;
  float aa = 2.0 / (u_res.y * cell);
  float inner = smoothstep(aa, -aa, d);
  float edge = inner - smoothstep(aa, -aa, d + u_thickness);
  vec3 col = u_c1;
  col += u_c2 * inner * (0.12 + 0.35 * wave) * u_intensity;
  col += mix(u_c2, u_c3, wave) * edge * (0.45 + 0.9 * wave) * u_intensity;
  col += u_c2 * exp(-max(d, 0.0) * 7.0) * wave * 0.12 * u_intensity;
  return col;
}`,
  },
  {
    id: 'rayos', category: 'geometricos',
    name: tr('Raios do alto', 'Rayos de lo alto'),
    description: tr('Feixes de luz que se abrem a partir de um ponto.', 'Haces de luz que se abren desde un punto.'),
    params: P(own('rays', 'Raios', 'Rayos', 4, 40, 1, 14), own('softness', 'Suavidade', 'Suavidad', 0.05, 1, 0.05, 0.45), own('originY', 'Origem Y', 'Origen Y', -1.2, 1.8, 0.05, 1.2)),
    colors: ['#050c20', '#3a68b8', '#fbe2a8'],
    frag: `
vec3 effect(vec2 uv, vec2 p){
  float t = u_time * 0.4;
  vec2 d = p - vec2(0.0, u_originY);
  float r = length(d);
  float a = atan(d.y, d.x) + PI;
  float n = floor(u_rays + 0.5);
  float f = 0.5 + 0.5 * sin(a * n + t + 1.6 * sin(a * 3.0 - t * 0.7));
  float g = 0.5 + 0.5 * sin(a * (n + 3.0) - t * 1.3);
  f = pow(f, mix(8.0, 1.5, u_softness));
  float beams = f * (0.55 + 0.45 * g);
  float fall = exp(-r / (0.9 * u_scale));
  float core = 0.18 / (r + 0.25);
  vec3 col = mix(u_c1 * 1.7, u_c1 * 0.6, smoothstep(-1.0, 1.0, p.y));
  col += mix(u_c2, u_c3, exp(-r * 1.2)) * (beams * fall * 0.85 + core * 0.45) * u_intensity;
  return col;
}`,
  },
  {
    id: 'borde', category: 'geometricos',
    name: tr('Moldura de luz', 'Marco de luz'),
    description: tr('Moldura luminosa que contorna a tela e respira.', 'Marco luminoso que recorre la pantalla y respira.'),
    params: P(own('thickness', 'Espessura', 'Grosor', 0.006, 0.06, 0.002, 0.016), own('glow', 'Brilho', 'Brillo', 0.2, 2, 0.05, 0.9), own('inset', 'Margem', 'Margen', 0.02, 0.25, 0.01, 0.08)),
    colors: ['#050a1d', '#2f6cc0', '#f6cc78'],
    frag: `
vec3 effect(vec2 uv, vec2 p){
  vec2 hb = vec2(ASP - u_inset, 1.0 - u_inset);
  float rad = 0.12;
  vec2 q = abs(p) - hb + rad;
  float d = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - rad;
  float core = smoothstep(u_thickness * 0.5 + 0.002, 0.0, abs(d));
  float glow = exp(-abs(d) * 5.0 / u_glow);
  float haze = exp(min(d, 0.0) * 2.5) * 0.35 + exp(-max(d, 0.0) * 10.0) * 0.2;
  float a = atan(p.y, p.x);
  float flow = 0.5 + 0.5 * sin(a * 2.0 - u_time * 1.2);
  float breath = 0.8 + 0.2 * sin(u_time * 0.8);
  vec3 cc = mix(u_c2, u_c3, flow);
  vec3 col = u_c1 * (1.3 - 0.4 * length(p) * 0.5);
  col += cc * (core * 1.1 + glow * 0.4 + haze * 0.25) * breath * u_intensity;
  return col;
}`,
  },

  // ======================================================== PARTÍCULAS
  {
    id: 'estrellas-paralaje', category: 'particulas',
    name: tr('Estrelas em camadas', 'Estrellas en capas'),
    description: tr('Estrelas que cintilam em três camadas com paralaxe.', 'Estrellas que titilan en tres capas con paralaje.'),
    params: P(own('density', 'Densidade', 'Densidad', 0.2, 1, 0.05, 0.5), own('twinkle', 'Cintilação', 'Centelleo', 0.2, 3, 0.05, 1), own('drift', 'Deriva', 'Deriva', -1, 1, 0.05, 0.25)),
    colors: ['#02040e', '#2a4f94', '#fff3d6'],
    frag: `
vec3 effect(vec2 uv, vec2 p){
  vec3 col = u_c1 * 0.7 + u_c2 * 0.3 * pow(smoothstep(1.0, -1.0, p.y), 2.0);
  for (int i = 0; i < 3; i++){
    float fi = float(i);
    vec2 q = p * (5.0 + fi * 5.0) * u_scale;
    q.x += u_time * u_drift * (3.0 - fi) * 0.25;
    q.y += fi * 7.3;
    vec2 id = floor(q);
    vec2 f = fract(q) - 0.5;
    float h = hash21(id + fi * 31.0);
    float keep = step(h, u_density);
    vec2 off = (hash22(id + 7.7 + fi) - 0.5) * 0.5;
    float d = length(f - off);
    float size = (0.05 + 0.07 * hash21(id + 3.1)) * (1.25 - fi * 0.28);
    float tw = 0.6 + 0.4 * sin(u_time * u_twinkle * (1.5 + 3.0 * hash21(id + 9.9)) + h * TAU);
    float s = smoothstep(size, 0.0, d) + 0.45 * exp(-d / size * 1.3);
    vec3 sc = mix(u_c3, u_c2 * 1.6, hash21(id + 2.2) * 0.5);
    col += sc * s * tw * keep * (0.9 - fi * 0.15) * u_intensity;
  }
  return col;
}`,
  },
  {
    id: 'bokeh-suave', category: 'particulas',
    name: tr('Bokeh suave', 'Bokeh suave'),
    description: tr('Círculos de luz desfocados que sobem devagar.', 'Círculos de luz desenfocados que suben despacio.'),
    params: P(own('count', 'Quantidade', 'Cantidad', 0.2, 1, 0.05, 0.55), own('softness', 'Suavidade', 'Suavidad', 0.1, 0.95, 0.05, 0.55), own('size', 'Tamanho', 'Tamaño', 0.5, 1.3, 0.05, 1)),
    colors: ['#070c22', '#3c6cc0', '#f4c677'],
    frag: `
vec3 effect(vec2 uv, vec2 p){
  vec3 col = mix(u_c1 * 1.6, u_c1 * 0.7, uv.y);
  for (int i = 0; i < 3; i++){
    float fi = float(i);
    vec2 q = p * (1.6 + fi * 1.2) * u_scale;
    q.y -= u_time * 0.05 * (1.0 + fi * 0.5);
    q.x += sin(u_time * 0.1 + fi * 3.0) * 0.3 + fi * 5.3;
    vec2 id = floor(q);
    vec2 f = fract(q) - 0.5;
    float h = hash21(id + fi * 17.0);
    float keep = step(h, u_count);
    vec2 off = (hash22(id + 3.3) - 0.5) * 0.2;
    float rad = (0.16 + 0.12 * hash21(id + 5.5)) * u_size;
    float d = length(f - off);
    float body = smoothstep(rad, rad * (1.0 - u_softness), d) * 0.5;
    float rim = (1.0 - smoothstep(0.0, rad * 0.14 + 0.01, abs(d - rad * 0.92))) * (1.0 - u_softness) * 0.5;
    float br = 0.65 + 0.35 * sin(u_time * 0.5 + h * TAU);
    vec3 cc = mix(u_c2, u_c3, hash21(id + 8.8));
    col += cc * (body + rim) * keep * br * (0.9 - fi * 0.15) * u_intensity;
  }
  return col;
}`,
  },
  {
    id: 'lluvia-luz', category: 'particulas',
    name: tr('Chuva de luz', 'Lluvia de luz'),
    description: tr('Fios de luz que caem como chuva fina.', 'Hilos de luz que caen como lluvia fina.'),
    params: P(own('columns', 'Colunas', 'Columnas', 6, 60, 1, 26), own('length', 'Comprimento', 'Largo', 0.1, 1, 0.05, 0.4), own('slant', 'Inclinação', 'Inclinación', -1, 1, 0.05, 0.15)),
    colors: ['#040812', '#3c86c8', '#ffe4ad'],
    frag: `
vec3 effect(vec2 uv, vec2 p){
  vec3 col = mix(u_c1 * 1.5, u_c1 * 0.5, uv.y);
  for (int i = 0; i < 2; i++){
    float fi = float(i);
    vec2 q = p;
    q.x += q.y * u_slant;
    float cols = u_columns * (1.0 + fi * 0.6) * u_scale;
    float x = (q.x / (2.0 * ASP) + 0.5) * cols + fi * 4.0;
    float id = floor(x);
    float fx = fract(x) - 0.5;
    float h = hash11(id + fi * 101.0);
    float h2 = hash11(id * 1.37 + 5.0 + fi * 50.0);
    float spd = 0.25 + 0.5 * h2;
    float fy = fract(p.y * 0.5 * (0.7 + 0.6 * h) + u_time * spd * 0.35 + h * 7.0);
    float tail = exp(-fy * 3.0 / u_length) * smoothstep(0.0, 0.02, fy) * smoothstep(1.0, 0.97, fy);
    float tip = exp(-fy * 45.0);
    float line = smoothstep(0.1, 0.0, abs(fx - (h - 0.5) * 0.4));
    float on = step(0.3, h);
    vec3 cc = mix(u_c2, u_c3, h2);
    col += cc * line * (tail * 0.6 + tip * 0.9) * on * (1.0 - fi * 0.4) * u_intensity;
  }
  return col;
}`,
  },

  // ======================================================== GRADIENTES
  {
    id: 'mesh', category: 'gradientes',
    name: tr('Degradê suave', 'Degradado suave'),
    description: tr('Manchas de cor que flutuam e se misturam em malha.', 'Manchas de color que flotan y se mezclan en malla.'),
    params: P(own('blobs', 'Manchas', 'Manchas', 2, 6, 1, 4), own('flow', 'Fluxo', 'Flujo', 0.2, 2, 0.05, 0.9), own('warp', 'Deformação', 'Deformación', 0.05, 1, 0.05, 0.35)),
    colors: ['#0a1230', '#1f56a6', '#dc9c42'],
    frag: `
vec3 effect(vec2 uv, vec2 p){
  float t = u_time * 0.25;
  vec2 q = p;
  q += u_warp * 0.25 * vec2(sin(q.y * 2.0 * u_scale + t * 1.1), cos(q.x * 2.0 * u_scale - t * 0.9));
  vec3 acc = u_c1 * 0.6;
  float wsum = 0.6;
  float hot = 0.0;
  for (int i = 0; i < 6; i++){
    float fi = float(i);
    if (fi >= u_blobs) break;
    vec2 c = vec2(sin(t * (0.5 + 0.13 * fi) + fi * 2.1) * 1.2, cos(t * (0.43 + 0.11 * fi) + fi * 3.3) * 0.65) * u_flow;
    vec2 d = q - c;
    float w = 1.0 / (dot(d, d) * 2.5 + 0.12);
    w *= w;
    float m = mod(fi, 3.0);
    vec3 bc = m < 0.5 ? u_c2 : (m < 1.5 ? u_c3 : mix(u_c2, u_c3, 0.5));
    acc += bc * w; wsum += w;
  }
  vec3 mixed = acc / wsum;
  return mix(u_c1, mixed, clamp(smoothstep(0.0, 1.0, wsum * 0.18) * u_intensity, 0.0, 1.0));
}`,
  },
  {
    id: 'ondas-suaves', category: 'gradientes',
    name: tr('Ondas suaves', 'Ondas suaves'),
    description: tr('Fitas de seda que se cruzam em ondas lentas.', 'Cintas de seda que se cruzan en ondas lentas.'),
    params: P(own('ribbons', 'Fitas', 'Cintas', 2, 8, 1, 5), own('amplitude', 'Amplitude', 'Amplitud', 0.1, 0.8, 0.02, 0.35), own('softness', 'Suavidade', 'Suavidad', 0.3, 2, 0.05, 1)),
    colors: ['#060d26', '#2a5cb0', '#eec277'],
    frag: `
vec3 effect(vec2 uv, vec2 p){
  float t = u_time * 0.5;
  vec3 col = mix(u_c1 * 1.5, u_c1 * 0.7, uv.y);
  for (int i = 0; i < 8; i++){
    float fi = float(i);
    if (fi >= u_ribbons) break;
    float k = fi / max(u_ribbons - 1.0, 1.0);
    float y = (k - 0.5) * 1.1 + u_amplitude * (0.6 * sin(p.x * (0.9 + 0.17 * fi) * u_scale + t * (0.6 + 0.12 * fi) + fi * 1.7)
                                             + 0.4 * sin(p.x * 1.9 * u_scale - t * 0.8 + fi * 2.9));
    float d = p.y - y;
    float wd = (0.08 + 0.07 * (0.5 + 0.5 * sin(p.x * 1.3 + fi * 2.0 + t * 0.4))) * u_softness;
    float core = exp(-d * d / (wd * wd));
    float e = (abs(d) - wd * 1.1) / (wd * 0.4);
    float edge = exp(-e * e);
    float sheen = 0.7 + 0.3 * sin(p.x * 2.0 + fi + t);
    col += mix(u_c2, u_c3, k) * (core * 0.55 + edge * 0.4) * sheen * u_intensity;
  }
  return col;
}`,
  },
  {
    id: 'respiracion', category: 'gradientes',
    name: tr('Luz que respira', 'Luz que respira'),
    description: tr('Um brilho radial que respira devagar, ideal para louvor.', 'Un brillo radial que respira despacio, ideal para alabanza.'),
    params: P(own('depth', 'Profundidade', 'Profundidad', 0.1, 1, 0.05, 0.5), own('size', 'Tamanho', 'Tamaño', 0.4, 1.6, 0.05, 0.9), own('halo', 'Halo', 'Halo', 0, 1, 0.05, 0.4)),
    colors: ['#060b20', '#2a58a6', '#f4cf90'],
    frag: `
vec3 effect(vec2 uv, vec2 p){
  float t = u_time * 0.5;
  float breath = 0.5 + 0.5 * sin(t);
  float size = u_size * (1.0 + u_depth * 0.35 * (breath - 0.5) * 2.0);
  vec2 q = p - 0.05 * vec2(sin(t * 0.3), cos(t * 0.23));
  float r = length(q * vec2(0.85, 1.0)) / size;
  float glow = exp(-r * r * 1.3);
  float haze = fbm3(q * 1.4 * u_scale + t * 0.05);
  float halo = (0.5 + 0.5 * cos(r * 9.0 * u_scale - t * 1.6)) * exp(-r * 1.6) * u_halo;
  vec3 col = u_c2 * (glow * (0.55 + 0.45 * breath) * 0.9 + haze * 0.14 * exp(-r * 0.8) + halo * 0.3);
  col += u_c3 * pow(glow, 3.0) * (0.35 + 0.65 * breath) * 0.8;
  return u_c1 + col * u_intensity;
}`,
  },
  {
    // Pensado para la Biblia: se mueve tan lento que no distrae de la lectura. Sin pulsos ni partículas.
    id: 'luz-serena', category: 'gradientes',
    name: tr('Luz serena', 'Luz serena'),
    description: tr('Luz quente que entra do alto e névoa muito lenta. Quase parada: não distrai da leitura.',
      'Luz cálida que entra desde arriba y niebla muy lenta. Casi quieta: no distrae de la lectura.'),
    params: P(own('beam', 'Feixe de luz', 'Haz de luz', 0, 1, 0.05, 0.55), own('haze', 'Névoa', 'Niebla', 0, 1, 0.05, 0.6),
      own('vignette', 'Vinheta', 'Viñeta', 0, 1, 0.05, 0.65)),
    colors: ['#0d0a06', '#3e2c19', '#e0b67c'],
    frag: `
vec3 effect(vec2 uv, vec2 p){
  float t = u_time * 0.035;
  vec2 q = p * 0.8 * u_scale;
  float n = fbm4(q + vec2(t, -t * 0.6));
  float n2 = fbm3(q * 1.6 - vec2(t * 0.7, t * 0.4) + n * 0.8);
  vec3 col = mix(u_c1, u_c2, smoothstep(0.2, 0.9, n2) * u_haze);
  vec2 src = vec2(-0.75 * ASP + 0.08 * sin(t * 2.0), 1.35);
  vec2 d = p - src;
  float ang = atan(d.x, -d.y);
  float rays = 0.75 + 0.25 * sin(ang * 9.0 + n * 1.5 + t * 3.0);
  float beam = exp(-pow((ang - 0.6) / 0.32, 2.0)) * rays * exp(-length(d) * 0.4);
  col += u_c3 * beam * u_beam * 0.55 * (0.85 + 0.3 * n);
  float v = 1.0 - u_vignette * smoothstep(0.35, 1.7, length(p * vec2(0.7, 1.0)));
  return col * v * u_intensity;
}`,
  },

  // ======================================================== LÍNEAS
  {
    id: 'lineas-ondas', category: 'lineas',
    name: tr('Linhas onduladas', 'Líneas onduladas'),
    description: tr('Linhas finas que ondulam como seda ao vento.', 'Líneas finas que ondulan como seda al viento.'),
    params: P(own('lines', 'Linhas', 'Líneas', 6, 60, 1, 26), own('amplitude', 'Amplitude', 'Amplitud', 0.02, 0.4, 0.01, 0.14), own('thickness', 'Espessura', 'Grosor', 0.04, 0.7, 0.02, 0.14)),
    colors: ['#060b22', '#2f64b4', '#f0c070'],
    frag: `
vec3 effect(vec2 uv, vec2 p){
  float t = u_time * 0.4;
  float x = p.x * u_scale;
  float F = p.y + u_amplitude * (0.6 * sin(x * 1.3 + t + p.y * 1.7) + 0.3 * sin(x * 2.7 - t * 1.2 + p.y * 0.9)
            + 0.8 * (vnoise(vec2(x * 0.9, p.y * 0.6 + t * 0.2)) - 0.5));
  float L = F * u_lines * 0.5;
  float d = abs(fract(L + 0.5) - 0.5);
  float aa = u_lines / u_res.y * 1.2;
  float w = u_thickness * 0.5;
  float line = 1.0 - smoothstep(w - aa, w + aa, d);
  float k = floor(L + 0.5);
  vec3 lc = mix(u_c2, u_c3, 0.5 + 0.5 * sin(k * 0.45 + t * 0.6));
  vec3 col = mix(u_c1 * 1.5, u_c1 * 0.7, uv.y);
  float fade = 0.4 + 0.6 * smoothstep(2.0, 0.0, abs(p.x));
  col += lc * (line * 0.85 + exp(-d * 8.0) * 0.12) * fade * u_intensity;
  return col;
}`,
  },
  {
    id: 'perspectiva', category: 'lineas',
    name: tr('Piso infinito', 'Piso infinito'),
    description: tr('Grade em perspectiva até o horizonte, estilo synthwave.', 'Cuadrícula en perspectiva hasta el horizonte, estilo synthwave.'),
    params: P(own('columns', 'Colunas', 'Columnas', 4, 24, 1, 12), own('thickness', 'Espessura', 'Grosor', 0.02, 0.3, 0.01, 0.08),
      own('depth', 'Profundidade', 'Profundidad', 0.5, 3, 0.05, 1.4), own('softness', 'Suavidade', 'Suavidad', 0, 1, 0.05, 0.3)),
    colors: ['#060822', '#4a3a9c', '#f2b86c'],
    frag: `
vec3 effect(vec2 uv, vec2 p){
  float hz = 0.12;
  float t = u_time;
  float sky = smoothstep(hz, 1.0, p.y);
  vec3 col = mix(u_c2 * 0.6, u_c1, sky);
  float sd = length(vec2(p.x, p.y - hz - 0.26));
  col += u_c3 * (exp(-sd * sd * 12.0) * 0.4 + smoothstep(0.3, 0.27, sd) * 0.45) * u_intensity;
  float dy = max(hz - p.y, 0.002);
  float z = u_depth / dy;
  float gx = p.x * z * u_scale * u_columns / 6.0;
  float gz = z * 0.6 - t * 0.5;
  float aaX = 2.4 / u_res.y * z * u_scale * u_columns / 6.0 + u_softness * 0.12;
  float aaZ = 2.4 / u_res.y * u_depth / (dy * dy) * 0.6 + u_softness * 0.12;
  float w = u_thickness * 0.5;
  float dX = abs(fract(gx + 0.5) - 0.5);
  float dZ = abs(fract(gz + 0.5) - 0.5);
  float lx = 1.0 - smoothstep(w, w + aaX, dX);
  float lz = 1.0 - smoothstep(w, w + aaZ, dZ);
  float fadeH = smoothstep(0.0, 0.5, dy);
  float grid = max(lx, lz) * fadeH;
  vec3 floorCol = mix(u_c2 * 0.35, u_c1 * 0.8, smoothstep(0.0, 1.0, dy));
  floorCol += mix(u_c2, u_c3, smoothstep(1.2, 0.0, dy)) * grid * 0.85 * u_intensity;
  floorCol += u_c2 * exp(-dy * 5.0) * 0.3;
  col = mix(col, floorCol, step(p.y, hz));
  col += u_c3 * exp(-abs(p.y - hz) * 45.0) * 0.55 * u_intensity;
  return col;
}`,
  },
  {
    id: 'contorno', category: 'lineas',
    name: tr('Curvas de nível', 'Curvas de nivel'),
    description: tr('Curvas de nível como num mapa topográfico em movimento lento.', 'Curvas de nivel como un mapa topográfico en movimiento lento.'),
    params: P(own('levels', 'Níveis', 'Niveles', 4, 30, 1, 14), own('thickness', 'Espessura', 'Grosor', 0.05, 0.5, 0.01, 0.16), own('relief', 'Relevo', 'Relieve', 0.5, 2.5, 0.05, 1)),
    colors: ['#050b1e', '#2c6aa8', '#f0cc88'],
    frag: `
vec3 effect(vec2 uv, vec2 p){
  float t = u_time * 0.08;
  vec2 q = p * 1.1 * u_scale + vec2(t, -t * 0.7);
  float e = 0.02;
  float F0 = fbm4(q);
  float gx = fbm4(q + vec2(e, 0.0)) - F0;
  float gy = fbm4(q + vec2(0.0, e)) - F0;
  float F = 0.5 + (F0 - 0.5) * u_relief;
  float L = F * u_levels;
  // Distancia a la curva más cercana en unidades de pantalla (usa el gradiente: líneas de grosor constante).
  float grad = max(length(vec2(gx, gy)) / e * u_relief * u_levels, 0.001);
  float d = abs(fract(L + 0.5) - 0.5);
  float dp = d / grad / (1.1 * u_scale);
  float idx = floor(L + 0.5);
  float major = 1.0 - step(0.5, mod(idx, 5.0));
  float w = u_thickness * 0.025 * (1.0 + 0.8 * major);
  float aa = 2.0 / u_res.y;
  float line = 1.0 - smoothstep(max(w - aa, 0.0), w + aa, dp);
  vec3 col = mix(u_c1 * 0.9, u_c2 * 0.3, clamp(F, 0.0, 1.0));
  col += mix(u_c2, u_c3, major) * line * (0.55 + 0.4 * major) * u_intensity;
  col += u_c2 * exp(-dp * 60.0) * 0.08;
  return col;
}`,
  },
];
