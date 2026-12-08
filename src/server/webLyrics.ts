// Buscar letras en internet (letras.mus.br) e importarlas como canción, como "Buscar letra na internet" de otros programas.
// El servidor hace la consulta (el navegador no puede por CORS) y solo habla con letras.mus.br: el cliente manda
// el artista y el número de la canción, nunca una dirección.
import type { RouteModule } from './server';
import { buildSong, type RawBlock } from '../shared/import/common';
import type { Song } from '../shared/types';

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36';
const SEARCH = 'https://solr.sscdn.co/letras/m1/';
const SITE = 'https://www.letras.mus.br';
const DNS_RE = /^[a-z0-9][a-z0-9-]{0,80}$/;
const ID_RE = /^[a-z0-9][a-z0-9-]{0,120}$/;

export interface WebHit { artist: string; title: string; dns: string; url: string; genre?: string; img?: string }
export interface WebLyric { title: string; artist: string; stanzas: string[][]; source: string }

const ENT: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
export const decode = (s: string) => s
  .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
  .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(+d))
  .replace(/&([a-z]+);/gi, (m, n) => ENT[n.toLowerCase()] ?? m);

/** Respuesta del buscador (JSONP "LetrasSug({...})" o JSON): solo canciones (t = "2"). */
export function parseSearch(body: string): WebHit[] {
  const json = body.trim().replace(/^[\w$]+\(/, '').replace(/\);?\s*$/, '');
  const docs: any[] = JSON.parse(json)?.response?.docs ?? [];
  return docs
    .filter(d => String(d.t) === '2' && d.dns && d.url && d.txt)
    .map(d => ({ artist: String(d.art ?? ''), title: String(d.txt).trim(), dns: String(d.dns), url: String(d.url), ...(d.g ? { genre: String(d.g) } : {}), ...(d.imgm ? { img: String(d.imgm) } : {}) }))
    .filter(h => DNS_RE.test(h.dns) && ID_RE.test(h.url));
}

/** Letra de la página: cada <p> de "lyric-original" es una estrofa y cada <br> una línea. */
export function parseLyricPage(html: string): Omit<WebLyric, 'source'> | null {
  const i = html.search(/<div class="lyric-original[^"]*"[^>]*>/);
  if (i < 0) return null;
  const body = html.slice(i, html.indexOf('</div>', i));
  const stanzas = [...body.matchAll(/<p[^>]*>([\s\S]*?)<\/p>/g)]
    .map(m => m[1].split(/<br\s*\/?>/i).map(l => decode(l.replace(/<[^>]+>/g, '')).replace(/\s+/g, ' ').trim()).filter(Boolean))
    .filter(s => s.length);
  if (!stanzas.length) return null;
  const title = decode((html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/)?.[1] ?? '').replace(/<[^>]+>/g, '')).trim();
  // El artista es el <h2> que enlaza a su página (/artista/), no el primer <h2> (a veces es del sitio).
  const h2 = html.match(/<a href="\/[a-z0-9-]+\/"[^>]*>\s*<h2[^>]*>([\s\S]*?)<\/h2>/)?.[1] ?? html.match(/<h2[^>]*>([\s\S]*?)<\/h2>/)?.[1] ?? '';
  const artist = decode(h2.replace(/<[^>]+>/g, '')).trim();
  return { title, artist, stanzas };
}

/** Canción con las estrofas; la que se repite tal cual se marca como coro (y se edita una sola vez). */
export function songFromLyric(l: Omit<WebLyric, 'source'>): Song {
  const key = (s: string[]) => s.join('\n').toLowerCase();
  const seen = new Map<string, number>();
  for (const s of l.stanzas) seen.set(key(s), (seen.get(key(s)) ?? 0) + 1);
  const blocks: RawBlock[] = l.stanzas.map(s => ((seen.get(key(s)) ?? 0) > 1 ? { kind: 'chorus', lines: s } : { lines: s }));
  return buildSong(l.title, blocks, l.artist ? { author: l.artist } : {});
}

declare const require: ((id: string) => any) | undefined;
/**
 * Dentro de la app de escritorio letras.mus.br rechaza el fetch de Node (403 por la huella de la conexión) pero acepta
 * el de Chromium (electron.net.fetch). En el navegador/servidor normal se usa el fetch de siempre.
 */
function netFetch(): typeof fetch {
  try {
    if (process.versions.electron && typeof require === 'function') {
      const net = require('electron')?.net;
      if (net?.fetch) return net.fetch.bind(net) as typeof fetch;
    }
  } catch { /* fuera de Electron */ }
  return fetch;
}

async function get(url: string): Promise<string> {
  const r = await netFetch()(url, { headers: { 'user-agent': UA, accept: 'text/html,application/json,*/*', 'accept-language': 'pt-BR,pt;q=0.9' }, signal: AbortSignal.timeout(12000) });
  if (!r.ok) throw new Error(`letras.mus.br respondió ${r.status}`);
  return r.text();
}

export async function searchWeb(q: string): Promise<WebHit[]> {
  return parseSearch(await get(`${SEARCH}?q=${encodeURIComponent(q)}&wt=json&callback=LetrasSug`));
}

export async function fetchLyric(dns: string, url: string): Promise<WebLyric> {
  if (!DNS_RE.test(dns) || !ID_RE.test(url)) throw new Error('Canción no válida');
  const source = `${SITE}/${dns}/${url}/`;
  const l = parseLyricPage(await get(source));
  if (!l) throw new Error('No encontré la letra en la página');
  return { ...l, source };
}

const NO_NET = 'Sin conexión con letras.mus.br. Revisa el internet.';

export const webLyricsRoutes: RouteModule = (app, { store }) => {
  app.get('/api/weblyrics/search', async (req, res) => {
    const q = String(req.query.q ?? '').trim().slice(0, 120);
    if (q.length < 2) return res.json([]);
    try { res.json(await searchWeb(q)); } catch { res.status(502).json({ error: NO_NET }); }
  });
  app.get('/api/weblyrics/lyric', async (req, res) => {
    try { res.json(await fetchLyric(String(req.query.dns ?? ''), String(req.query.url ?? ''))); }
    catch (e: any) { res.status(502).json({ error: e?.message === 'Canción no válida' ? e.message : NO_NET }); }
  });
  /** Importa la letra como canción nueva y la devuelve. */
  app.post('/api/weblyrics/import', async (req, res) => {
    try {
      const l = await fetchLyric(String(req.body?.dns ?? ''), String(req.body?.url ?? ''));
      const song = songFromLyric(l);
      store.saveSong(song);
      res.json(song);
    } catch (e: any) { res.status(502).json({ error: e?.message ?? NO_NET }); }
  });
};
