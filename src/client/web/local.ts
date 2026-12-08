// Versión web: el "servidor" de Avivo dentro del navegador.
// Responde las mismas rutas /api/* y /media/* que src/server, pero guarda en IndexedDB.
// Corre en el service worker (sw.ts), así las pantallas no cambian ni una línea de fetch.
import { kv } from './db';
import { parseReference } from '../../shared/bible/reference';
import { versesToSlides } from '../../shared/bible/slides';
import { parseOpenSong, parseZefania } from '../../shared/bible/importers';
import { detectAndParse } from '../../shared/import';
import { buildProfileZip, readProfileZip } from '../../shared/profileZip';
import type { BibleData } from '../../shared/bible/types';
import type { Playlist, PlayLog, Song } from '../../shared/types';

export const DEFAULT_SETTINGS = { maxLines: 4, clickToLive: true, fontFamily: 'Montserrat', bibleVersion: '', bibleVersion2: null as string | null };
const SOLO_ESCRITORIO = 'Esto solo funciona en la app de escritorio.';

export const newId = (prefix = '') => prefix + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const normTitle = (s: string) => norm(s).trim();

interface BibleMeta { id: string; abbr: string; name: string; lang: string; license: string; builtin: boolean }
interface Profile { id: string; name: string }

// ---------- perfiles ----------
export async function activeProfile(): Promise<string> {
  const app = (await kv.get<{ activeProfile?: string }>('app')) ?? {};
  const list = await kv.list<Profile>('profile/');
  if (!list.length) {
    // Id fijo: al abrir por primera vez, el service worker y el worker del vivo preguntan a la vez;
    // con un id nuevo cada uno creaba su propio perfil (salían varios "INJ Principal").
    const id = 'p-principal';
    await kv.set(`profile/${id}`, { id, name: 'INJ Principal' });
    await kv.set('app', { ...app, activeProfile: id });
    return id;
  }
  return app.activeProfile && list.some(p => p.id === app.activeProfile) ? app.activeProfile : list[0].id;
}

/** Historial de canciones proyectadas: una entrada por canción cada 10 min (igual que el servidor). */
export async function logPlay(songId: string, title: string, at = Date.now()) {
  const key = `${await activeProfile()}/plays`;
  const list = (await kv.get<PlayLog[]>(key)) ?? [];
  if (list.some(p => p.songId === songId && at - p.at < 10 * 60_000)) return;
  list.push({ songId, title, at });
  await kv.set(key, list.slice(-5000));
}

// ---------- copia de seguridad (.zip) ----------
async function exportProfileZip(info: Profile): Promise<Uint8Array> {
  const pre = `${info.id}/`;
  const byId = async (kind: string) => {
    const out: Record<string, unknown> = {};
    for (const k of await kv.keys(`${pre}${kind}/`)) out[String(k).slice(pre.length + kind.length + 1)] = await kv.get(String(k));
    return out;
  };
  const media: Record<string, Uint8Array> = {};
  for (const k of await kv.keys(`${pre}media/`)) {
    const blob = await kv.get<Blob>(String(k));
    if (blob) media[String(k).slice(pre.length + 6)] = new Uint8Array(await blob.arrayBuffer());
  }
  return buildProfileZip({
    songs: await byId('song'), playlists: await byId('playlist'), media,
    settings: await kv.get(`${pre}settings`), plays: await kv.get(`${pre}plays`),
  }, info);
}

async function importProfileZip(bytes: Uint8Array, name: string): Promise<string> {
  const data = readProfileZip(bytes); // valida antes de crear nada
  const id = newId('p');
  const pre = `${id}/`;
  await kv.set(`profile/${id}`, { id, name });
  for (const [sid, s] of Object.entries(data.songs)) await kv.set(`${pre}song/${sid}`, s);
  for (const [pid, p] of Object.entries(data.playlists)) await kv.set(`${pre}playlist/${pid}`, p);
  for (const [file, buf] of Object.entries(data.media)) await kv.set(`${pre}media/${file}`, new Blob([buf as BlobPart], { type: MIME[ext(file)] }));
  if (data.settings !== undefined) await kv.set(`${pre}settings`, data.settings);
  if (data.plays !== undefined) await kv.set(`${pre}plays`, data.plays);
  return id;
}

// ---------- Biblias ----------
export class WebBibles {
  private cache = new Map<string, BibleData>();
  private normCache = new Map<string, string[][][]>();
  /** base: carpeta de la app, ej. "/area/avivo/". Las incluidas están en base + "bibles/". */
  constructor(private base: string) {}

  private async builtin(): Promise<Omit<BibleMeta, 'builtin'>[]> {
    const r = await fetch(`${this.base}bibles/index.json`);
    return r.ok ? r.json() : [];
  }

  async list(): Promise<BibleMeta[]> {
    const own = (await kv.list<BibleData>('bible/')).map(b => ({ id: b.id, abbr: b.abbr, name: b.name, lang: b.lang, license: b.license, builtin: false }));
    return [...(await this.builtin()).map(b => ({ ...b, builtin: true })), ...own];
  }

  async get(id: string): Promise<BibleData | null> {
    if (!id) return null;
    if (this.cache.has(id)) return this.cache.get(id)!;
    let b = await kv.get<BibleData>(`bible/${id}`);
    if (!b && /^[\w-]+$/.test(id)) {
      const r = await fetch(`${this.base}bibles/${id}.json`);
      if (r.ok) b = await r.json();
    }
    if (!b) return null;
    b.id = id;
    this.cache.set(id, b);
    return b;
  }

  async search(id: string, query: string, limit = 50) {
    const b = await this.get(id);
    const words = norm(query).split(/\s+/).filter(Boolean);
    if (!b || !words.length) return [];
    let n = this.normCache.get(id);
    if (!n) { n = b.books.map(bk => bk.map(ch => ch.map(norm))); this.normCache.set(id, n); }
    const hits: { book: number; chapter: number; verse: number; text: string }[] = [];
    for (let bi = 0; bi < n.length; bi++) for (let ci = 0; ci < n[bi].length; ci++) for (let vi = 0; vi < n[bi][ci].length; vi++) {
      if (words.every(w => n![bi][ci][vi].includes(w))) {
        hits.push({ book: bi + 1, chapter: ci + 1, verse: vi + 1, text: b.books[bi][ci][vi] });
        if (hits.length >= limit) return hits;
      }
    }
    return hits;
  }

  async save(b: BibleData): Promise<string> {
    const taken = new Set((await this.list()).map(x => x.id));
    let id = b.id, i = 2;
    while (taken.has(id)) id = `${b.id}-${i++}`;
    await kv.set(`bible/${id}`, { ...b, id });
    return id;
  }
}

// ---------- respuestas ----------
const json = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json' } });
const fail = (error: string, status = 400) => json({ error }, status);
const body = async (req: Request) => { try { return await req.json(); } catch { return {}; } };

const MIME: Record<string, string> = {
  jpg: 'image/jpeg', jpeg: 'image/jpeg', jfif: 'image/jpeg', png: 'image/png', gif: 'image/gif', webp: 'image/webp', avif: 'image/avif', bmp: 'image/bmp',
  mp4: 'video/mp4', webm: 'video/webm', mov: 'video/quicktime', m4v: 'video/mp4', mkv: 'video/x-matroska',
  mp3: 'audio/mpeg', wav: 'audio/wav', ogg: 'audio/ogg', m4a: 'audio/mp4', aac: 'audio/aac', flac: 'audio/flac',
};
const ext = (name: string) => name.toLowerCase().split('.').pop() ?? '';
const mediaType = (name: string): 'image' | 'video' | 'audio' | null => {
  const m = MIME[ext(name)];
  return m?.startsWith('image/') ? 'image' : m?.startsWith('video/') ? 'video' : m?.startsWith('audio/') ? 'audio' : null;
};
const safeName = (name: string) => name.replace(/[\\/]/g, '_').replace(/^\.+/, '').slice(0, 120) || 'archivo';

/** Atiende una petición /api/* o /media/*. Devuelve null si la ruta no es de Avivo. */
export async function handle(req: Request, bibles: WebBibles): Promise<Response | null> {
  const url = new URL(req.url);
  const p = url.pathname;
  const m = req.method;
  const prof = await activeProfile();

  if (p.startsWith('/media/')) {
    const name = decodeURIComponent(p.slice(7));
    const blob = await kv.get<Blob>(`${prof}/media/${name}`);
    return blob ? new Response(blob, { headers: { 'content-type': MIME[ext(name)] ?? blob.type ?? 'application/octet-stream' } }) : new Response('', { status: 404 });
  }
  if (!p.startsWith('/api/')) return null;
  const r = p.slice(4); // "/songs", "/bibles/x/1/3"...
  let g: RegExpMatchArray | null;

  try {
    // --- generales ---
    if (r === '/info' && m === 'GET') return json({ lanUrl: '', remoteUrl: '', web: true });
    if (r === '/state' && m === 'GET') return json(null);

    // --- perfiles ---
    if (r === '/profiles' && m === 'GET') {
      const list = (await kv.list<Profile>('profile/')).sort((a, b) => a.name.localeCompare(b.name));
      return json({ list, active: prof });
    }
    if (r === '/profiles' && m === 'POST') {
      const id = newId('p');
      await kv.set(`profile/${id}`, { id, name: String((await body(req)).name || 'Nueva congregación') });
      return json({ id });
    }
    if ((g = r.match(/^\/profiles\/([\w-]+)$/)) && m === 'PUT') {
      await kv.set(`profile/${g[1]}`, { id: g[1], name: String((await body(req)).name) });
      return json({ ok: true });
    }
    if ((g = r.match(/^\/profiles\/([\w-]+)\/activate$/)) && m === 'POST') {
      if (!(await kv.get(`profile/${g[1]}`))) return fail('perfil no existe');
      await kv.set('app', { ...((await kv.get<object>('app')) ?? {}), activeProfile: g[1] });
      return json({ ok: true });
    }
    // Copia de seguridad: mismo .zip que la app de escritorio (ver shared/profileZip.ts).
    if ((g = r.match(/^\/profiles\/([\w-]+)\/export$/)) && m === 'GET') {
      const info = await kv.get<Profile>(`profile/${g[1]}`);
      if (!info) return fail('perfil no existe', 404);
      return new Response(new Blob([(await exportProfileZip(info)) as BlobPart]), { headers: { 'content-type': 'application/zip', 'content-disposition': `attachment; filename="perfil-${info.id}.zip"` } });
    }
    if (r === '/profiles/import' && m === 'POST') {
      const id = await importProfileZip(new Uint8Array(await req.arrayBuffer()), String(url.searchParams.get('name') || 'Perfil importado'));
      return json({ id });
    }
    if (r.startsWith('/profiles/')) return fail(SOLO_ESCRITORIO);

    // --- canciones ---
    if (r === '/songs' && m === 'GET') return json((await kv.list<Song>(`${prof}/song/`)).sort((a, b) => a.title.localeCompare(b.title, 'pt')));
    if ((g = r.match(/^\/songs\/([\w-]+)$/))) {
      if (m === 'GET') { const s = await kv.get(`${prof}/song/${g[1]}`); return s ? json(s) : new Response('', { status: 404 }); }
      if (m === 'DELETE') { await kv.del(`${prof}/song/${g[1]}`); return json({ ok: true }); }
    }
    if (r === '/songs' && m === 'POST') {
      const b = await body(req);
      const song = { ...b, id: b.id || newId('s'), updatedAt: Date.now() };
      await kv.set(`${prof}/song/${song.id}`, song);
      return json(song);
    }

    // --- cultos (playlists) ---
    if (r === '/playlists' && m === 'GET') return json((await kv.list<Playlist>(`${prof}/playlist/`)).sort((a, b) => b.date.localeCompare(a.date)));
    if (r === '/playlists' && m === 'POST') {
      const b = await body(req);
      const pl = { ...b, id: b.id || newId('pl') };
      await kv.set(`${prof}/playlist/${pl.id}`, pl);
      return json(pl);
    }
    if ((g = r.match(/^\/playlists\/([\w-]+)$/)) && m === 'DELETE') { await kv.del(`${prof}/playlist/${g[1]}`); return json({ ok: true }); }

    // --- ajustes e historial ---
    const settings = async () => ({ ...DEFAULT_SETTINGS, ...((await kv.get<object>(`${prof}/settings`)) ?? {}) });
    if (r === '/settings' && m === 'GET') return json(await settings());
    if (r === '/settings' && m === 'PUT') { await kv.set(`${prof}/settings`, { ...(await settings()), ...(await body(req)) }); return json(await settings()); }
    if (r === '/plays' && m === 'GET') {
      const song = url.searchParams.get('song');
      const list = (await kv.get<PlayLog[]>(`${prof}/plays`)) ?? [];
      return json((song ? list.filter(x => x.songId === song) : list).sort((a, b) => b.at - a.at));
    }

    // --- importar canciones ---
    if (r === '/import' && m === 'POST') {
      const fd = await req.formData();
      const onDup = fd.get('onDuplicate') as 'replace' | 'copy' | 'skip' | null;
      const songs: Song[] = [];
      const errors: string[] = [];
      for (const f of fd.getAll('files')) {
        if (typeof f === 'string') continue;
        try { songs.push(...detectAndParse(f.name, await f.text())); } catch (e: any) { errors.push(`${f.name}: ${e.message}`); }
      }
      const existing = new Map((await kv.list<Song>(`${prof}/song/`)).map(s => [normTitle(s.title), s]));
      const duplicates = songs.filter(s => existing.has(normTitle(s.title))).map(s => s.title);
      if (duplicates.length && !onDup) return json({ duplicates, imported: 0, errors });
      let imported = 0;
      for (const s of songs) {
        const old = existing.get(normTitle(s.title));
        if (old && onDup === 'skip') continue;
        if (old && onDup === 'replace') s.id = old.id;
        if (old && onDup === 'copy') s.title = `${s.title} (2)`;
        await kv.set(`${prof}/song/${s.id}`, { ...s, updatedAt: Date.now() });
        imported++;
      }
      return json({ imported, errors, duplicates: [] });
    }
    if (r === '/import/hbac') return fail(SOLO_ESCRITORIO);

    // --- medios (fondos, videos, audios) ---
    if (r === '/media' && m === 'GET') {
      const keys = (await kv.keys(`${prof}/media/`)).map(k => String(k).slice(`${prof}/media/`.length));
      return json(keys.sort().map(name => ({ name, url: `/media/${encodeURIComponent(name)}`, type: mediaType(name) })).filter(x => x.type));
    }
    // Versión web: no hay ffmpeg; la optimización de videos se omite sin error.
    if (r === '/media/optimize' && m === 'GET') return json({ available: false, jobs: [] });
    if (r === '/media' && m === 'POST') {
      const f = (await req.formData()).get('file');
      if (!f || typeof f === 'string') return fail('Falta el archivo');
      if (!mediaType(f.name)) return fail('Tipo de archivo no soportado');
      let name = safeName(f.name);
      if (await kv.get(`${prof}/media/${name}`)) name = name.replace(/(\.[^.]+)?$/, `-${Date.now().toString(36)}$1`);
      await kv.set(`${prof}/media/${name}`, new Blob([await f.arrayBuffer()], { type: f.type || MIME[ext(name)] }));
      return json({ name, url: `/media/${encodeURIComponent(name)}` });
    }
    if ((g = r.match(/^\/media\/(.+)$/)) && m === 'DELETE') { await kv.del(`${prof}/media/${decodeURIComponent(g[1])}`); return json({ ok: true }); }

    // --- Biblias ---
    if (r === '/bibles' && m === 'GET') return json(await bibles.list());
    if (r === '/bibles/slides' && m === 'POST') {
      const b = await body(req);
      const ref = typeof b?.ref === 'string' ? parseReference(b.ref) : b?.ref;
      const bible = await bibles.get(String(b?.version ?? ''));
      if (!ref || !bible) return json({ slides: [] }, 404);
      const second = b?.version2 ? await bibles.get(String(b.version2)) : null;
      return json({ ref, slides: versesToSlides(bible, ref, { second }) });
    }
    if (r === '/bibles/import' && m === 'POST') {
      const fd = await req.formData();
      const f = fd.get('file');
      const xml = f && typeof f !== 'string' ? await f.text() : '';
      const lang = String(fd.get('lang') ?? 'pt');
      const name = String(fd.get('name') ?? (f && typeof f !== 'string' ? f.name.replace(/\.[^.]+$/, '') : 'Biblia'));
      const data = xml.includes('<XMLBIBLE') ? parseZefania(xml, lang) : xml.includes('<bible') ? parseOpenSong(xml, name, lang) : null;
      if (!data) return fail('Formato no reconocido. Usa Zefania XML u OpenSong XML.');
      return json({ id: await bibles.save(data) });
    }
    if ((g = r.match(/^\/bibles\/([\w-]+)\/counts$/))) return json(((await bibles.get(g[1]))?.books ?? []).map(bk => bk.map(ch => ch.length)));
    if ((g = r.match(/^\/bibles\/([\w-]+)\/search$/))) return json(await bibles.search(g[1], url.searchParams.get('q') ?? ''));
    if ((g = r.match(/^\/bibles\/([\w-]+)\/(\d+)\/(\d+)$/))) {
      const b = await bibles.get(g[1]);
      const verses = b?.books[+g[2] - 1]?.[+g[3] - 1];
      return verses ? json({ verses, chapters: b!.books[+g[2] - 1].length }) : json({ verses: [] }, 404);
    }
    return fail('Ruta no encontrada', 404);
  } catch (e: any) {
    console.error('[avivo-web]', e);
    return fail(String(e?.message ?? e));
  }
}
