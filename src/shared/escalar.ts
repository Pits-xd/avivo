// Cliente de Escalar (el organizador de cultos de la iglesia): contrato en organizador-culto/docs/AVIVO-API.md.
// Todo puro (fetch inyectable) para probarlo sin red y para usarlo igual en escritorio, navegador y versión web.
import type { Playlist, PlaylistEntry, PlaylistEscalar, Song } from './types';
import { blocksWithLabels } from './import/plainTxt';
import { buildSong, newSongId, splitBlocks } from './import/common';
import { formatRef, parseReference } from './bible/reference';

export const DEFAULT_ESCALAR_BASE = 'https://escalar.igrejadonomedejesus.com';
/** El Escalar es compartido entre iglesias: no se le consulta más seguido que esto. */
export const POLL_MS = 30_000;

/** Lo que se guarda en este navegador/app al vincular. El token es como una contraseña: nunca va a la lista, a git ni a un log. */
export interface EscalarLink { base: string; token: string; name: string; church: string; congregation: string | null }

export interface EscalarSong {
  id: string; title: string; artist: string | null; originalKey: string | null; bpm: number | null;
  lyrics: string | null; chords: string | null; youtubeUrl: string | null; cifraUrl: string | null; source: 'church' | 'bank';
}
export type EscalarKind = 'header' | 'song' | 'item' | 'countdown' | 'media' | 'bible_ref';
export interface EscalarItem {
  id: string; kind: EscalarKind; title: string; color: string | null; minutes: number | null; who: string | null; note: string | null;
  key: string | null; bibleRef: string | null; mediaFile: string | null; song: EscalarSong | null;
  /** Medio elegido en Escalar de la biblioteca que este Avivo publicó (null si solo se escribió el nombre). */
  mediaId?: string | null; mediaName?: string | null; mediaKind?: 'video' | 'image' | 'audio' | null;
  /** Solo en countdown: qué pasa al llegar a cero (null = no se eligió; Avivo hace lo de siempre). */
  thenKind?: 'none' | 'logo' | 'next' | 'media' | 'countdown' | null; thenMinutes?: number | null;
}
export interface EscalarSummary {
  id: string; title: string; date: string; startsAt: string | null; status: string; version: number; note: string | null;
  congregationName?: string | null; totalMinutes?: number | null; itemCount?: number | null;
}
export interface EscalarService extends EscalarSummary { church?: string; items: EscalarItem[] }

/** status 0 = sin conexión. code = el `error` que manda Escalar (invalid_code, unauthorized, too_many…). */
export class EscalarError extends Error {
  constructor(public status: number, public code: string) { super(`escalar ${status} ${code}`); }
  get offline() { return this.status === 0; }
}

/** "escalar.igreja.com", "https://x/api/avivo/" → "https://x" (sin barra final ni /api…). Vacío = la oficial. */
export function normalizeBase(input: string): string {
  let s = (input ?? '').trim();
  if (!s) return DEFAULT_ESCALAR_BASE;
  if (!/^https?:\/\//i.test(s)) s = `https://${s}`;
  s = s.replace(/\/api\/avivo.*$/i, '').replace(/\/+$/, '');
  return s;
}

type Fetcher = (url: string, init?: RequestInit) => Promise<Response>;

async function call<T>(f: Fetcher, base: string, path: string, init: RequestInit = {}, token?: string): Promise<T> {
  let r: Response;
  try {
    r = await f(`${base}/api/avivo${path}`, {
      ...init,
      headers: { ...(init.body ? { 'content-type': 'application/json' } : {}), ...(token ? { authorization: `Bearer ${token}` } : {}) },
    });
  } catch { throw new EscalarError(0, 'offline'); }
  if (!r.ok) throw new EscalarError(r.status, String((await r.json().catch(() => ({})) as { error?: string }).error ?? 'server_error'));
  return (await r.json()) as T;
}

/** Cliente: una instancia por vínculo. */
export function escalarClient(f: Fetcher = (u, i) => fetch(u, i)) {
  return {
    /** Cambia el código de 6 dígitos por un token (uno por instalación). */
    async link(base: string, code: string, name: string): Promise<EscalarLink> {
      const b = normalizeBase(base);
      const r = await call<{ token: string; name?: string; church?: { name?: string }; congregation?: { name?: string } | null }>(
        f, b, '/link', { method: 'POST', body: JSON.stringify({ code: code.trim(), name: name.trim().slice(0, 80) || undefined }) });
      return { base: b, token: r.token, name: r.name ?? (name.trim() || 'Avivo'), church: r.church?.name ?? '', congregation: r.congregation?.name ?? null };
    },
    async me(l: EscalarLink) {
      return call<{ name: string; church: { name: string }; congregation: { name: string } | null }>(f, l.base, '/me', {}, l.token);
    },
    async services(l: EscalarLink, from: string): Promise<EscalarSummary[]> {
      return call<EscalarSummary[]>(f, l.base, `/services?from=${encodeURIComponent(from)}`, {}, l.token);
    },
    async service(l: EscalarLink, id: string): Promise<EscalarService> {
      return call<EscalarService>(f, l.base, `/services/${encodeURIComponent(id)}`, {}, l.token);
    },
    /** Publica la lista de la biblioteca de medios (solo nombres; los archivos nunca salen de este computador). Reemplaza la anterior. */
    async publishMedia(l: EscalarLink, items: CatalogItem[]): Promise<{ count: number; syncedAt: string }> {
      return call(f, l.base, '/media', { method: 'PUT', body: JSON.stringify({ items }) }, l.token);
    },
  };
}

// ---------- biblioteca de medios → Escalar ----------

export interface CatalogItem { id: string; name: string; kind: 'video' | 'image' | 'audio'; duration?: number }
export const CATALOG_MAX = 2000;

/** El id es el nombre del archivo (único en la carpeta de medios); el nombre visible va sin extensión. */
export function catalogFromMedia(files: { name: string; type: 'image' | 'video' | 'audio'; durationMs?: number }[]): CatalogItem[] {
  return files
    .filter(m => m.name && m.name.length <= 200 && (m.type === 'image' || m.type === 'video' || m.type === 'audio'))
    .slice(0, CATALOG_MAX)
    .map(m => {
      const name = m.name.replace(/\.[a-z0-9]{2,5}$/i, '').trim() || m.name;
      const it: CatalogItem = { id: m.name, name: name.slice(0, 200), kind: m.type };
      if (m.durationMs && m.durationMs > 0) it.duration = Math.min(86400, Math.round(m.durationMs / 1000));
      return it;
    });
}

/** Firma corta del catálogo: solo se vuelve a publicar si cambió. */
export function catalogSignature(items: CatalogItem[]): string {
  let h = 0;
  const s = items.map(i => `${i.id}|${i.name}|${i.kind}|${i.duration ?? ''}`).sort().join('\n');
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return `${items.length}:${h}`;
}

/** Fecha local YYYY-MM-DD (Escalar usa la fecha local de la iglesia, no UTC). */
export function localDate(d = new Date(), plusDays = 0): string {
  const x = new Date(d.getFullYear(), d.getMonth(), d.getDate() + plusDays);
  return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`;
}

// ---------- culto → lista ----------

const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
/** El banco numera los títulos ("001. A minha vida…"): para comparar se quita el número. */
const bareTitle = (s: string) => norm(s.replace(/^\s*\d+\s*[.\-–)]\s*/, ''));

/** ¿Es la canción que trae Escalar? Por id (banco) o por título + autor sin acentos. El autor solo cuenta si los dos lo tienen. */
export function findSong(songs: Song[], es: EscalarSong): Song | undefined {
  const byId = songs.find(s => s.id === es.id);
  if (byId) return byId;
  const t = bareTitle(es.title);
  const a = es.artist ? norm(es.artist) : '';
  const same = songs.filter(s => bareTitle(s.title) === t);
  return same.find(s => !a || !s.author || norm(s.author) === a) ?? undefined;
}

/** Canción nueva con la letra que viaja. Las etiquetas quedan en español (Estrofa, Coro, Puente), como pide Avivo. */
export function songFromEscalar(es: EscalarSong): Song {
  const text = (es.lyrics ?? es.chords ?? '').trim();
  const blocks = blocksWithLabels(splitBlocks(text));
  const song = buildSong(es.title, blocks.length ? blocks : [{ lines: [es.title] }], {
    ...(es.artist ? { author: es.artist } : {}), ...(es.originalKey ? { key: es.originalKey } : {}),
  });
  // El id de la canción nueva no se copia del Escalar: así nunca tapa una letra del banco con el mismo id.
  song.id = newSongId();
  return song;
}

export interface ConvertCtx {
  songs: Song[];
  /** Archivos que ya tiene Avivo (biblioteca de medios). */
  media: { name: string; url: string; type: 'image' | 'video' | 'audio' }[];
  bibleVersion?: string;
  bibleVersion2?: string | null;
  lang?: string;
}

/** Mismo nombre aunque cambie mayúsculas, acentos o extensión. */
function findByName(media: ConvertCtx['media'], file: string) {
  const strip = (s: string) => norm(s.replace(/\.[a-z0-9]{2,5}$/i, ''));
  const exact = media.find(m => m.name.toLowerCase() === file.toLowerCase());
  return exact ?? media.find(m => strip(m.name) === strip(file));
}

/** Primero por el id que publicó este Avivo (el nombre del archivo), después por nombre. */
export function findMedia(media: ConvertCtx['media'], it: Pick<EscalarItem, 'mediaId' | 'mediaName' | 'mediaFile'>) {
  if (it.mediaId) { const byId = media.find(m => m.name === it.mediaId); if (byId) return byId; }
  const name = it.mediaName || it.mediaFile;
  return name ? findByName(media, name) : undefined;
}

const entryId = (it: EscalarItem, i: number) => `esc-${(it.id || String(i)).replace(/[^\w-]/g, '').slice(0, 40)}`;

/** Lo que Escalar sabe del ítem y Avivo muestra en la lista (tono, duración, responsable, nota). */
function meta(it: EscalarItem) {
  const esc: Record<string, unknown> = {};
  if (it.key) esc.key = it.key;
  if (it.minutes != null) esc.minutes = it.minutes;
  if (it.who) esc.who = it.who;
  if (it.note) esc.note = it.note;
  if (it.color) esc.color = it.color;
  return esc;
}

export interface Converted { items: PlaylistEntry[]; newSongs: Song[] }

/**
 * Convierte los ítems de un culto de Escalar en entradas de la lista de Avivo, en orden.
 * Las canciones que no existen se crean (newSongs) y se suman a `ctx.songs` para no duplicarlas dentro del mismo culto.
 */
export function convertItems(items: EscalarItem[], ctx: ConvertCtx): Converted {
  const songs = [...ctx.songs];
  const newSongs: Song[] = [];
  const out: PlaylistEntry[] = [];
  items.forEach((it, i) => {
    const id = entryId(it, i);
    const esc = meta(it);
    const data = Object.keys(esc).length ? { esc } : undefined;
    const withData = (extra: Record<string, unknown> = {}) => { const d = { ...(data ?? {}), ...extra }; return Object.keys(d).length ? { data: d } : {}; };
    switch (it.kind) {
      case 'header':
        out.push({ id, kind: 'header', title: it.title, ...withData() });
        break;
      case 'song': {
        if (!it.song) {
          // Música livre: todavía no hay canción elegida.
          const label = ctx.lang === 'es' ? 'Música libre — por definir' : 'Música livre — a definir';
          const generic = !it.title || /^musica (livre|libre)$/.test(norm(it.title));
          out.push({ id, kind: 'marker', title: generic ? label : `${it.title} — ${label}`, ...withData({ free: true }) });
          break;
        }
        let s = findSong(songs, it.song);
        if (!s) { s = songFromEscalar(it.song); songs.push(s); newSongs.push(s); }
        out.push({ id, kind: 'song', title: s.title, refId: s.id, ...withData() });
        break;
      }
      case 'countdown': {
        // `then` queda relativo ('next' = la entrada que sigue): la lista puede insertarse en cualquier posición.
        const minutes = Math.max(0, Math.round(it.minutes ?? 0));
        const tk = it.thenKind ?? null;
        const then = tk === 'none' || tk === 'logo' ? tk : tk ? 'next' : undefined;
        out.push({ id, kind: 'countdown', title: it.title, ...withData({ minutes, ...(then ? { then } : {}) }) });
        if (tk === 'media') {
          const m = findMedia(ctx.media, it);
          const label = it.mediaName || it.mediaFile;
          if (m && (m.type === 'image' || m.type === 'video')) out.push({ id: `${id}-then`, kind: m.type, title: m.name, data: { url: m.url } });
          else out.push({ id: `${id}-then`, kind: 'marker', title: `${ctx.lang === 'es' ? 'Después de la cuenta' : 'Depois da contagem'}${label ? ` (${label})` : ''}`, data: { missingMedia: label ?? true } });
        } else if (tk === 'countdown') {
          const mm = Math.max(1, Math.round(it.thenMinutes ?? 5));
          out.push({ id: `${id}-then`, kind: 'countdown', title: it.title, data: { minutes: mm } });
        }
        break;
      }
      case 'bible_ref': {
        const ref = it.bibleRef ? parseReference(it.bibleRef) : null;
        if (!ref) { out.push({ id, kind: 'marker', title: `${it.title}${it.bibleRef ? ` (${it.bibleRef})` : ''}`, ...withData() }); break; }
        out.push({
          id, kind: 'bible', title: formatRef(ref, ctx.lang ?? 'pt'),
          ...withData({ ref: it.bibleRef, version: ctx.bibleVersion ?? '', ...(ctx.bibleVersion2 ? { version2: ctx.bibleVersion2 } : {}) }),
        });
        break;
      }
      case 'media': {
        const m = findMedia(ctx.media, it);
        const label = it.mediaName || it.mediaFile;
        if (m && (m.type === 'image' || m.type === 'video')) out.push({ id, kind: m.type, title: m.name, ...withData({ url: m.url }) });
        else out.push({ id, kind: 'marker', title: `${it.title}${label ? ` (${label})` : ''}`, ...withData({ missingMedia: label ?? true }) });
        break;
      }
      default: {
        // item: texto proyectable con el título, quién y la nota.
        const text = [it.title, it.who, it.note].filter(Boolean).join('\n');
        out.push({ id, kind: 'text', title: it.title, ...withData({ text }) });
      }
    }
  });
  return { items: out, newSongs };
}

/** Firma corta de la lista (ids, tipos y títulos en orden): si cambia, el operador la tocó. */
export function entriesSig(items: PlaylistEntry[]): string {
  const s = items.map(e => `${e.id}|${e.kind}|${e.title}|${e.refId ?? ''}`).join('\n');
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
  return `${items.length}:${(h >>> 0).toString(36)}`;
}

/** ¿El operador editó a mano una lista que vino de Escalar? */
export function editedByHand(p: Pick<Playlist, 'items' | 'escalar'>): boolean {
  return !!p.escalar && entriesSig(p.items) !== p.escalar.sig;
}

/** El culto completo como Playlist. `existing` conserva el id al reemplazar. */
export function playlistFromService(svc: EscalarService, ctx: ConvertCtx, existing?: Pick<Playlist, 'id'>, now = Date.now()): { playlist: Playlist; newSongs: Song[] } {
  const { items, newSongs } = convertItems(svc.items ?? [], ctx);
  const escalar: PlaylistEscalar = { serviceId: svc.id, version: svc.version, sig: entriesSig(items), title: svc.title, date: svc.date, startsAt: svc.startsAt ?? null, importedAt: now };
  return {
    playlist: { id: existing?.id ?? '', name: svc.title, date: svc.date, items, ...(svc.note ? { notes: svc.note } : {}), escalar },
    newSongs,
  };
}

// ---------- cambios (cada 30 s) ----------

export type Change = { kind: 'same' } | { kind: 'changed'; version: number } | { kind: 'gone' };

/** Compara la versión guardada con la que listó Escalar. Si el culto ya no sale de la lista (borrador o borrado) es 'gone'. */
export function checkVersion(saved: PlaylistEscalar, list: EscalarSummary[]): Change {
  const cur = list.find(s => s.id === saved.serviceId);
  if (!cur) return { kind: 'gone' };
  return cur.version !== saved.version ? { kind: 'changed', version: cur.version } : { kind: 'same' };
}

/** Desde cuándo pedir la lista para cubrir el culto guardado (sin pasar de hoy). */
export function listFrom(saved: PlaylistEscalar, today = localDate()): string {
  return saved.date < today ? saved.date : today;
}

/** Solo se vigila un culto que ya se trajo y que no pasó hace más de un día. */
export function shouldWatch(saved: PlaylistEscalar | undefined, today = localDate()): saved is PlaylistEscalar {
  return !!saved && saved.date >= localDate(new Date(`${today}T12:00:00`), -1);
}

/** Tono de la entrada (para mostrarlo en la lista y en el escenario). */
export const entryKey = (e: PlaylistEntry): string | undefined => (typeof e.data?.esc?.key === 'string' ? e.data.esc.key : undefined);
