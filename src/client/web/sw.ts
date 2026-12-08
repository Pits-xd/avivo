// Versión web: service worker.
// 1. Guarda la app (y cada Biblia la primera vez que se abre) para que funcione sin internet.
// 2. Responde /api/* y /media/* con el "servidor" del navegador (local.ts).
// El build (scripts/build-web.mjs) antepone: self.__AVIVO_FILES = [...archivos de la app...].
/// <reference lib="webworker" />
import { handle, WebBibles } from './local';

declare const self: ServiceWorkerGlobalScope & { __AVIVO_FILES?: string[]; __AVIVO_VERSION?: string; __AVIVO_RELEASE?: string };

// Versión publicada (release.json). Las pantallas la comparan con la suya para avisar "hay una versión nueva".
const RELEASE = self.__AVIVO_RELEASE ?? 'dev';
self.addEventListener('message', e => {
  if (e.data?.type === 'avivo-version') (e.source as Client | null)?.postMessage({ type: 'avivo-version', version: RELEASE });
});

const BASE = new URL(self.registration.scope).pathname; // "/area/avivo/"
const APP_CACHE = `avivo-app-${self.__AVIVO_VERSION ?? 'dev'}`;
const BIBLE_CACHE = 'avivo-bibles';
const bibles = new WebBibles(BASE);

self.addEventListener('install', e => {
  e.waitUntil((async () => {
    const c = await caches.open(APP_CACHE);
    // index.html se guarda como BASE (es lo que se sirve a cualquier pantalla).
    await c.addAll([BASE, ...(self.__AVIVO_FILES ?? []).map(f => BASE + f)]);
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k.startsWith('avivo-app-') && k !== APP_CACHE) await caches.delete(k);
    await self.clients.claim();
    for (const c of await self.clients.matchAll()) c.postMessage({ type: 'avivo-version', version: RELEASE });
  })());
});

async function cacheFirst(req: Request, cacheName: string): Promise<Response> {
  const c = await caches.open(cacheName);
  const hit = await c.match(req, { ignoreSearch: true });
  if (hit) return hit;
  const r = await fetch(req);
  if (r.ok && !r.redirected) await c.put(req, r.clone());
  return r;
}

/** Modelo de voz: viene en pedazos (límite de 25 MiB de Cloudflare); se juntan y se guardan enteros. */
async function voiceModel(url: URL): Promise<Response> {
  const c = await caches.open('avivo-voice');
  const key = url.origin + url.pathname;
  const hit = await c.match(key);
  if (hit) return hit;
  const idx = await fetch(`${key}.parts.json`);
  if (!idx.ok) return new Response('', { status: 404 });
  const { parts } = await idx.json() as { parts: number };
  const blobs: Blob[] = [];
  for (let i = 0; i < parts; i++) {
    const r = await fetch(`${key}.${i}`);
    if (!r.ok) return new Response('', { status: 502 });
    blobs.push(await r.blob());
  }
  const res = new Response(new Blob(blobs, { type: 'application/gzip' }), { headers: { 'content-type': 'application/gzip' } });
  await c.put(key, res.clone());
  return res;
}

self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (url.origin !== location.origin) return;
  const p = url.pathname;

  if (p.startsWith('/api/') || p.startsWith('/media/')) {
    e.respondWith(handle(e.request, bibles).then(r => r ?? fetch(e.request)));
    return;
  }
  if (!p.startsWith(BASE)) return;

  // Pantallas (operador, /proyector, /obs...): con internet, la página fresca (trae las cabeceras de
  // seguridad actuales); sin internet, sin sesión o lento (3 s), la app guardada.
  if (e.request.mode === 'navigate') {
    e.respondWith((async () => {
      const c = await caches.open(APP_CACHE);
      try {
        const r = await Promise.race([
          fetch(BASE, { credentials: 'include', redirect: 'manual' }),
          new Promise<never>((_, rej) => setTimeout(() => rej(new Error('lento')), 3000)),
        ]);
        if (r.ok && r.type === 'basic') { await c.put(BASE, r.clone()); return r; }
      } catch { /* sin internet */ }
      return (await c.match(BASE)) ?? fetch(e.request);
    })());
    return;
  }
  if (p.startsWith(BASE + 'voice/') && p.endsWith('.tar.gz')) {
    e.respondWith(voiceModel(url));
    return;
  }
  if (p.startsWith(BASE + 'bibles/') && p !== BASE + 'bibles/index.json') {
    e.respondWith(cacheFirst(e.request, BIBLE_CACHE));
    return;
  }
  e.respondWith(cacheFirst(e.request, APP_CACHE));
});
