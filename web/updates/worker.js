// La raíz del dominio muestra la página de Avivo (index.html). Todo lo demás (/ota/…) se sirve tal cual desde los
// archivos estáticos: html_handling = "none" para que la app pueda verificar el sha de cada archivo de la actualización.
//
// /bible/v1/…: pasarela a API.Bible con la clave de la iglesia guardada como secreto (APIBIBLE_KEY, nunca en el código).
// Así todas las iglesias ven NAA, ARA, ARC, NVT y NVI sin tener su propia clave. Solo deja pasar lecturas (GET) de las
// versiones con licencia y guarda las respuestas en la caché de Cloudflare para gastar pocas consultas del plan.

import { att } from './att.js';

const UPSTREAM = 'https://rest.api.bible/v1';
// Versiones con licencia en la cuenta (src/server/apiBible.ts API_VERSIONS).
const BIBLES = new Set(['1368c5774fbd64c0-01', 'afc24de218ef6e38-01', '3129f41d6c0103b0-01', '41a6caa722a21d88-01', '35b94e98b2e3a01a-01']);
const DAY = 86400;

/** Qué se puede pedir y cuánto se guarda en caché (segundos). */
function allowed(path) {
  const m = path.match(/^\/bibles\/([0-9a-f]{16}-\d{2})(\/.*)?$/);
  if (!m || !BIBLES.has(m[1])) return 0;
  const rest = m[2] ?? '';
  if (rest === '') return 7 * DAY; // datos y copyright de la versión
  if (/^\/chapters\/[1-4A-Z]{3}\.\d{1,3}$/.test(rest)) return 30 * DAY; // un capítulo
  if (rest === '/search') return DAY; // búsqueda
  return 0;
}

async function bible(req, env, url, ctx) {
  if (req.method !== 'GET') return new Response('Solo lectura', { status: 405 });
  if (!env.APIBIBLE_KEY) return new Response('Sin clave de API.Bible', { status: 503 });
  const path = url.pathname.slice('/bible/v1'.length);
  const ttl = allowed(path);
  if (!ttl) return new Response('No permitido', { status: 403 });
  const cache = caches.default;
  const key = new Request(`https://avivo-bible.cache${path}${url.search}`);
  const hit = await cache.match(key);
  if (hit) return hit;
  const r = await fetch(`${UPSTREAM}${path}${url.search}`, { headers: { 'api-key': env.APIBIBLE_KEY, accept: 'application/json' } });
  const body = await r.text();
  const res = new Response(body, { status: r.status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': r.ok ? `public, max-age=${ttl}` : 'no-store' } });
  if (r.ok) ctx.waitUntil(cache.put(key, res.clone()));
  return res;
}

// /stt/v1: voz a texto con Whisper (Workers AI). La app manda frases cortas (WAV 16 kHz mono, pocos segundos) y recibe
// el texto. Así un PC débil entiende bien las citas: el trabajo pesado lo hace Cloudflare. Sin internet, la app usa Vosk.
const STT_CORS = { 'access-control-allow-origin': '*', 'access-control-allow-methods': 'POST, OPTIONS', 'access-control-allow-headers': 'content-type, x-avivo' };
// Pista para Whisper: así escribe bien los libros y los números de las citas.
const STT_PROMPT = {
  pt: 'Leitura bíblica: João 3:16, Salmos 23, Gênesis 1:1, 1 Coríntios 13, capítulo, versículo.',
  es: 'Lectura bíblica: Juan 3:16, Salmos 23, Génesis 1:1, 1 Corintios 13, capítulo, versículo.',
};
function b64(buf) {
  const bytes = new Uint8Array(buf);
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}
async function stt(req, env, url) {
  if (req.method === 'OPTIONS') return new Response(null, { headers: STT_CORS });
  const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { ...STT_CORS, 'content-type': 'application/json' } });
  if (req.method !== 'POST' || req.headers.get('x-avivo') !== '1') return json({ error: 'No permitido' }, 403);
  if (!env.AI) return json({ error: 'Sin Workers AI' }, 503);
  const audio = await req.arrayBuffer();
  if (audio.byteLength < 2000 || audio.byteLength > 1_500_000) return json({ error: 'Audio fuera de tamaño' }, 413);
  const lang = url.searchParams.get('lang') === 'es' ? 'es' : 'pt';
  try {
    const r = await env.AI.run('@cf/openai/whisper-large-v3-turbo', { audio: b64(audio), language: lang, initial_prompt: STT_PROMPT[lang], vad_filter: true });
    return json({ text: String(r?.text ?? '').trim() });
  } catch (e) {
    return json({ error: String(e?.message ?? e) }, 502);
  }
}

// /baixar/<qual>: instaladores guardados no R2 (avivo-descargas). /video/<arquivo>: o tutorial, com Range para o player.
const DOWNLOADS = {
  windows: 'Avivo-Setup.exe',
  mac: 'Avivo-arm64.dmg',
  'mac-intel': 'Avivo-x64.dmg',
  connect: 'AvivoConnect-Setup.exe',
};
const TYPES = { exe: 'application/vnd.microsoft.portable-executable', dmg: 'application/x-apple-diskimage', mp4: 'video/mp4', vtt: 'text/vtt; charset=utf-8', jpg: 'image/jpeg', json: 'application/json; charset=utf-8' };

async function fromR2(req, env, key, download) {
  if (!env.DESCARGAS) return new Response('Sem armazenamento', { status: 503 });
  if (req.method !== 'GET' && req.method !== 'HEAD') return new Response('Só leitura', { status: 405 });
  const obj = await env.DESCARGAS.get(key, { range: req.headers, onlyIf: req.headers });
  if (!obj) return new Response('Arquivo não encontrado', { status: 404 });
  const h = new Headers();
  obj.writeHttpMetadata(h);
  h.set('etag', obj.httpEtag);
  h.set('accept-ranges', 'bytes');
  h.set('content-type', TYPES[key.split('.').pop()] ?? 'application/octet-stream');
  h.set('cache-control', download ? 'public, max-age=3600' : 'public, max-age=86400');
  if (download) h.set('content-disposition', `attachment; filename="${key}"`);
  if (!('body' in obj)) return new Response(null, { status: 304, headers: h });
  let status = 200;
  if (obj.range && req.headers.has('range')) {
    const { offset = 0, length = obj.size - offset } = obj.range;
    h.set('content-range', `bytes ${offset}-${offset + length - 1}/${obj.size}`);
    h.set('content-length', String(length));
    status = 206;
  } else h.set('content-length', String(obj.size));
  return new Response(req.method === 'HEAD' ? null : obj.body, { status, headers: h });
}

// Subida por partes (só para quem publica): ativa apenas enquanto existir o segredo UPLOAD_TOKEN.
// POST /_subir/<chave>?acao=iniciar → {uploadId} · PUT ?acao=parte&id=…&n=1 → {partNumber, etag} · POST ?acao=fim&id=… (corpo: partes)
async function upload(req, env, url) {
  if (!env.UPLOAD_TOKEN || req.headers.get('authorization') !== `Bearer ${env.UPLOAD_TOKEN.trim()}`) return new Response('Não', { status: 404 });
  const key = decodeURIComponent(url.pathname.slice('/_subir/'.length));
  const acao = url.searchParams.get('acao'), id = url.searchParams.get('id');
  const json = o => new Response(JSON.stringify(o), { headers: { 'content-type': 'application/json' } });
  if (acao === 'iniciar') return json({ uploadId: (await env.DESCARGAS.createMultipartUpload(key)).uploadId });
  const mp = env.DESCARGAS.resumeMultipartUpload(key, id);
  if (acao === 'parte') return json(await mp.uploadPart(Number(url.searchParams.get('n')), req.body));
  if (acao === 'fim') { const o = await mp.complete(await req.json()); return json({ key: o.key, size: o.size }); }
  return new Response('Ação?', { status: 400 });
}

// Límite por IP (binding [[ratelimits]] en wrangler.toml). Sin el binding (wrangler dev viejo) deja pasar.
async function limited(limiter, req) {
  if (!limiter) return false;
  const ip = req.headers.get('cf-connecting-ip') ?? 'sem-ip';
  const { success } = await limiter.limit({ key: ip });
  return !success;
}
const TOO_MANY = () => new Response('Muitas consultas. Tente de novo em um minuto.', { status: 429, headers: { ...STT_CORS, 'retry-after': '60' } });

// Cabeceras de seguridad en todo lo que no sea la actualización (/ota/* se entrega tal cual).
const SECURITY = {
  'strict-transport-security': 'max-age=31536000; includeSubDomains',
  'x-content-type-options': 'nosniff',
  'x-frame-options': 'DENY',
  'referrer-policy': 'strict-origin-when-cross-origin',
  'permissions-policy': 'camera=(), microphone=(), geolocation=(), payment=()',
  'content-security-policy': "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; script-src 'self'; font-src 'self'; media-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'none'",
};
function secure(res) {
  const out = new Response(res.body, res);
  for (const [k, v] of Object.entries(SECURITY)) if (!out.headers.has(k)) out.headers.set(k, v);
  return out;
}

// Páginas sem extensão (html_handling = "none" não resolve /privacidade → /privacidade.html).
const PAGES = { '/': '/index.html', '': '/index.html', '/privacidade': '/privacidade.html', '/termos': '/termos.html', '/contagem': '/contagem/index.html' };

async function route(req, env, ctx, url) {
  const dl = url.pathname.match(/^\/baixar\/([a-z-]+)\/?$/);
  if (dl) return DOWNLOADS[dl[1]] ? fromR2(req, env, DOWNLOADS[dl[1]], true) : env.ASSETS.fetch(new Request(new URL('/404.html', url), req)).then(r => new Response(r.body, { status: 404, headers: r.headers }));
  if (url.pathname.startsWith('/video/')) return fromR2(req, env, url.pathname.slice(1), false);
  // /recursos/: Biblias con permiso y banco en español que la app baja sola (la OTA no trae resources/). Solo para la app.
  if (url.pathname.startsWith('/recursos/')) return req.headers.get('x-avivo') === '1' ? fromR2(req, env, url.pathname.slice(1), false) : new Response('Não', { status: 403 });
  if (url.pathname.startsWith('/_subir/')) return upload(req, env, url);
  if (url.pathname === '/stt/v1') return req.method === 'POST' && (await limited(env.LIMITE_STT, req)) ? TOO_MANY() : stt(req, env, url);
  if (url.pathname.startsWith('/att/v1/')) return (await limited(env.LIMITE_ASSIST, req)) ? TOO_MANY() : att(req, env, url);
  if (url.pathname.startsWith('/bible/v1/')) return (await limited(env.LIMITE_BIBLIA, req)) ? TOO_MANY() : bible(req, env, url, ctx);
  const page = PAGES[url.pathname.replace(/\/$/, '') || '/'];
  if (page) return env.ASSETS.fetch(new Request(new URL(page, url), req));
  return env.ASSETS.fetch(req);
}

export default {
  async fetch(req, env, ctx) {
    const url = new URL(req.url);
    const res = await route(req, env, ctx, url);
    return url.pathname.startsWith('/ota/') ? res : secure(res);
  },
};
