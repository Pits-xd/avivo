// Generado desde demo/fondos-prueba.html (GLSL propio de Avivo). Los ids no cambian aunque cambie el nombre.
export const VERT = `attribute vec2 a; void main(){ gl_Position = vec4(a, 0., 1.); }`;
export const COMMON = `
precision highp float;
uniform vec2 uRes; uniform float uTime, uS, uW, uK1, uK2; uniform sampler2D uTex;
#define AR (uRes.x/uRes.y)
float h1(float n){ return fract(sin(n * 12.9898) * 43758.5453); }
float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p){ vec2 i = floor(p), f = fract(p); vec2 u = f * f * (3. - 2. * f);
  return mix(mix(hash(i), hash(i + vec2(1., 0.)), u.x), mix(hash(i + vec2(0., 1.)), hash(i + vec2(1., 1.)), u.x), u.y); }
float fbm(vec2 p){ float v = 0., a = .5; mat2 m = mat2(1.6, 1.2, -1.2, 1.6);
  for (int i = 0; i < 5; i++) { v += a * noise(p); p = m * p; a *= .5; } return v; }
mat2 rot(float a){ float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }
float rbox(vec2 p, vec2 b, float r){ vec2 q = abs(p) - b + r; return length(max(q, 0.)) + min(max(q.x, q.y), 0.) - r; }
float arch(vec2 q, float w, float h){ return q.y > 0. ? length(q) - w : max(abs(q.x) - w, -q.y - h); }
float sdSeg(vec2 p, vec2 a, vec2 b){ vec2 pa = p - a, ba = b - a; float h = clamp(dot(pa, ba) / dot(ba, ba), 0., 1.); return length(pa - ba * h); }
float B(vec2 q, vec2 c, float r){ vec2 d = q - c; return exp(-dot(d, d) / r); }
float luma(vec3 c){ return dot(c, vec3(.3, .59, .11)); }
float stars(vec2 p, float dens, float t){ vec2 g = floor(p); vec2 f = fract(p) - .5; float h = hash(g);
  vec2 o = vec2(hash(g + 3.1), hash(g + 7.7)) - .5; float d = length(f - o * .7);
  return step(1. - dens, h) * smoothstep(.12, 0., d) * (.55 + .45 * sin(t * 2. + h * 60.)); }
vec3 blobs(vec2 p, float t){ return vec3(1., .7, .35) * B(p, vec2(-.35 + .1 * sin(t * .3), .2), .03) * 1.3
  + vec3(.35, .45, 1.) * B(p, vec2(.4, -.15 + .1 * cos(t * .25)), .04) * 1.2 + vec3(.04, .03, .07); }
vec3 S(vec2 u){ return texture2D(uTex, clamp(u, 0., 1.)).rgb; }
`;
export const LOOK_HEAD = `
uniform float uB, uPM; uniform vec3 c0, c1, c2, c3;
vec3 ramp(float x){ if (x < .35) return mix(c0, c1, x / .35); if (x < .7) return mix(c1, c2, (x - .35) / .35); return mix(c2, c3, (x - .7) / .3); }
`;
export const LOOK_MAIN = `
void main(){
  vec2 p = (gl_FragCoord.xy - .5 * uRes) / uRes.y / uS; vec2 uv = gl_FragCoord.xy / uRes;
  vec3 c = max(L(p, uv, uTime), 0.) * uB;
  c = mix(c, ramp(clamp(luma(c), 0., 1.)), uPM * .86);
  gl_FragColor = vec4(c, 1.);
}`;
export const FIN_HEAD = `uniform float uAmt, uGrain, uVig, uSafe;
`;
export const FIN_MAIN = `
void main(){
  vec2 uv = gl_FragCoord.xy / uRes; vec3 o = S(uv);
  vec3 c = mix(o, F(uv), uAmt);
  vec2 q = (uv - .5) * vec2(AR, 1.); c *= 1. - uVig * smoothstep(.35, 1.1, length(q));
  // Zona da letra: la franja del medio (donde va el texto) queda más oscura y calma, con cualquier acabado.
  float band = exp(-pow((uv.y - .5) * 3.2, 2.)) * smoothstep(0., .18, uv.x) * smoothstep(1., .82, uv.x);
  c = mix(c, c * .35 + vec3(luma(c)) * .05, uSafe * band);
  c += (hash(gl_FragCoord.xy + fract(uTime) * 97.) - .5) * .1 * uGrain;
  gl_FragColor = vec4(c, 1.);
}`;
