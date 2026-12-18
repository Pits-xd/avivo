// Parte pura de la sala (sin React ni red): armar el estado a publicar, elegir canción, limitar la frecuencia
// y despachar los pedidos que llegan de los controles. Todo probado en tests/sala.test.ts.
import { REMOTE_CMDS, type SalaRequest, type SalaState } from '../../shared/sala';
import { stripKw } from '../../shared/theme';
import type { Background, Command, LiveItem, LiveState, Playlist, PlaylistEntry, Song } from '../../shared/types';
import { fullTheme, type Theme } from '../../shared/theme';
import { textItem } from '../resolve';
import { tr } from '../i18n';
import { parseReference } from '../../shared/bible/reference';

export const MAX_SLIDES = 300;

type Base = Omit<SalaState, 'rev'>;

/** Catálogos que se publican para el control (solo nombres; el estado entero debe quedar bajo ~450 KB, la sala admite 512 KB). */
export type Catalogs = Pick<SalaState, 'songs' | 'themes' | 'media' | 'backgrounds' | 'announcements'>;
export interface CatalogSources {
  songs: Song[];
  themes: Theme[];
  media: { name: string; type: 'image' | 'video' | 'audio' }[];
  backgrounds: { id: string; name: string }[];
  announcements: LiveItem[];
}
/** Tope de canciones y presupuesto de bytes por catálogo. */
export const MAX_SONGS = 1500;
const BUDGET = { songs: 240_000, media: 50_000, themes: 30_000, announcements: 20_000, backgrounds: 10_000 };

/** Corta la lista cuando su JSON pasa del presupuesto. */
export function capBytes<T>(list: T[], max: number): T[] {
  let used = 2;
  for (let i = 0; i < list.length; i++) {
    used += JSON.stringify(list[i]).length + 1;
    if (used > max) return list.slice(0, i);
  }
  return list;
}

export function buildCatalogs(src: CatalogSources): Catalogs {
  const songs = [...src.songs].sort((a, b) => a.title.localeCompare(b.title, tr('pt', 'es'), { sensitivity: 'base' })).slice(0, MAX_SONGS)
    .map(s => (s.author ? { id: s.id, title: s.title, author: s.author } : { id: s.id, title: s.title }));
  return {
    songs: capBytes(songs, BUDGET.songs),
    themes: capBytes(src.themes.map(t => ({ id: t.id, name: t.name })), BUDGET.themes),
    media: capBytes(src.media.filter(m => m.type === 'image' || m.type === 'video').map(m => ({ name: m.name, type: m.type as 'image' | 'video' })), BUDGET.media),
    backgrounds: capBytes(src.backgrounds.map(b => ({ id: b.id, name: b.name })), BUDGET.backgrounds),
    announcements: capBytes(src.announcements.map(a => ({ title: a.title })), BUDGET.announcements),
  };
}

/** Estado compacto para los controles: sin fondos ni temas, con el culto de hoy (y los catálogos, si se pasan). */
export function buildSalaState(live: LiveState, playlist: Pick<Playlist, 'items'> | null | undefined, cat?: Catalogs): Base {
  const item = live.item;
  const base: Base = {
    title: item?.title ?? null,
    kind: item?.kind ?? null,
    index: live.index,
    slides: (item?.slides ?? []).slice(0, MAX_SLIDES).map(s => ({ label: s.label, text: stripKw(s.lines.join('\n')) })),
    mode: live.mode,
    playlist: (playlist?.items ?? []).map(e => ({ id: e.id, title: e.title, kind: e.kind })),
  };
  if (!cat) return base;
  return { ...base, ...cat, announcing: !!live.announcements?.running, themeId: item?.theme?.id ?? null };
}

/** Clave de comparación: dos estados con la misma clave no se vuelven a mandar. Los catálogos (arrays estables) se serializan una sola vez. */
const catKeys = new WeakMap<object, string>();
const CAT_FIELDS = ['songs', 'themes', 'media', 'backgrounds', 'announcements'] as const;
export const stateKey = (s: Base) => {
  const rest: Record<string, unknown> = { ...s };
  for (const f of CAT_FIELDS) {
    const arr = s[f];
    if (!arr) continue;
    let k = catKeys.get(arr);
    if (k === undefined) { k = JSON.stringify(arr); catKeys.set(arr, k); }
    rest[f] = k;
  }
  return JSON.stringify(rest);
};

export interface Publisher {
  /** Estado nuevo (se manda solo si cambió, máx. 1 cada minMs). */
  push(s: Base): void;
  /** Reconexión: vuelve a mandar el último estado aunque no haya cambiado. */
  resend(): void;
  stop(): void;
}

/** Limita la publicación a ≤ 1/minMs (4 por segundo con 250) y solo cuando cambió; `rev` sube en cada envío. */
export function createPublisher(send: (s: SalaState) => void, minMs = 250, now: () => number = Date.now): Publisher {
  let lastKey: string | null = null, lastAt = -Infinity, rev = 0;
  let latest: Base | null = null, timer: ReturnType<typeof setTimeout> | undefined;
  const flush = () => {
    timer = undefined;
    if (!latest) return;
    const key = stateKey(latest);
    if (key === lastKey) return;
    lastKey = key; lastAt = now();
    send({ ...latest, rev: ++rev });
  };
  const schedule = () => { if (!timer) timer = setTimeout(flush, Math.max(0, lastAt + minMs - now())); };
  return {
    push(s) { latest = s; if (stateKey(s) !== lastKey) schedule(); },
    resend() { lastKey = null; if (latest) schedule(); },
    stop() { if (timer) clearTimeout(timer); timer = undefined; },
  };
}

/** Minúsculas, sin acentos ni signos. */
export const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9ñ\s]/g, ' ').replace(/\s+/g, ' ').trim();

/** Canción por id exacto o por el mejor parecido de título (igual > empieza > contiene > todas las palabras). */
export function findSong(songs: Song[], query: string): Song | null {
  const byId = songs.find(s => s.id === query);
  if (byId) return byId;
  const q = norm(query);
  if (!q) return null;
  const words = q.split(' ');
  let best: { song: Song; rank: number } | null = null;
  for (const song of songs) {
    const t = norm(song.title);
    const rank = t === q ? 0 : t.startsWith(q) ? 1 : t.includes(q) ? 2 : words.every(w => t.includes(w)) ? 3 : -1;
    if (rank < 0) continue;
    if (!best || rank < best.rank || (rank === best.rank && t.length < norm(best.song.title).length)) best = { song, rank };
  }
  return best?.song ?? null;
}

export interface HandlerDeps {
  send: (cmd: Command) => void;
  songs: () => Song[];
  playlist: () => Pick<Playlist, 'items'>;
  maxLines: () => number;
  songItem: (s: Song, maxLines: number) => LiveItem;
  resolveEntry: (e: PlaylistEntry) => Promise<LiveItem | null>;
  goLive: (item: LiveItem | null, index?: number) => void;
  /** Biblia: texto → ítem + índice del versículo, o null si no existe. */
  bible: (ref: string) => Promise<{ item: LiveItem; index: number } | null>;
  /** Lo que está en vivo ahora. */
  live: () => { item: LiveItem | null; index: number };
  themes: () => Theme[];
  /** Fotos y videos del perfil, con su url. */
  media: () => { name: string; url: string; type: 'image' | 'video' | 'audio' }[];
  /** bg: el fondo completo (diseño guardado, favorito del Estudio); sin él, el generador con sus valores de fábrica. */
  backgrounds: () => { id: string; name: string; bg?: Background }[];
  /** Anuncios guardados (ítems completos). */
  announcements: () => LiveItem[];
  /** Guarda la lista del culto de hoy con estos ítems (armado desde el celular). Opcional: anfitriones que no lo permiten. */
  setPlaylistItems?: (items: PlaylistEntry[]) => void;
}

const newEntryId = () => Math.random().toString(36).slice(2, 10);

/** Mueve un elemento de una lista a la posición `to` (acotada). */
export function moveTo<T>(list: T[], from: number, to: number): T[] {
  const out = [...list];
  const [x] = out.splice(from, 1);
  out.splice(Math.max(0, Math.min(out.length, to)), 0, x);
  return out;
}

/** Nombre de archivo sin extensión, para el título en pantalla. */
const baseName = (n: string) => n.replace(/\.[^.]+$/, '');
const MAX_TEXT = 4000;

export function describeCmd(c: Command): string {
  switch (c.t) {
    case 'next': return tr('próximo', 'siguiente');
    case 'prev': return tr('anterior', 'anterior');
    case 'goto': return `${tr('slide', 'diapositiva')} ${c.index + 1}`;
    case 'gotoLabel': return c.label;
    case 'mode': return { normal: tr('tela normal', 'pantalla normal'), black: tr('preto', 'negro'), clear: tr('limpa', 'limpia'), logo: 'logo' }[c.mode];
    case 'message': return c.text ? tr('mensagem', 'mensaje') : tr('remover mensagem', 'quitar mensaje');
    case 'end': return tr('tirar da tela', 'quitar de la pantalla');
    case 'media': return ({ play: tr('tocar vídeo', 'reproducir video'), pause: tr('pausar vídeo', 'pausar video'), stop: tr('parar vídeo', 'parar video') } as Record<string, string>)[c.m.a] ?? tr('vídeo', 'video');
    default: return c.t;
  }
}

/** Resuelve un pedido remoto y lo manda al vivo. Devuelve el texto del aviso ("Control remoto: …"). Lanza si no se pudo. */
export async function handleRequest(req: SalaRequest, d: HandlerDeps): Promise<string> {
  switch (req.t) {
    case 'cmd': {
      if (!REMOTE_CMDS.has(req.cmd.t)) throw new Error(tr('comando não permitido', 'comando no permitido'));
      d.send(req.cmd);
      return describeCmd(req.cmd);
    }
    case 'verse': {
      const r = await d.bible(req.ref);
      if (!r) throw new Error(tr(`não encontrei "${req.ref}"`, `no encontré "${req.ref}"`));
      d.goLive(r.item, r.index);
      return r.item.slides[r.index] ? `${r.item.title}:${r.item.slides[r.index].label.split(':').pop()}` : r.item.title;
    }
    case 'song': {
      const s = findSong(d.songs(), req.query);
      if (!s) throw new Error(tr(`não encontrei a música "${req.query}"`, `no encontré la canción "${req.query}"`));
      d.goLive(d.songItem(s, d.maxLines()), 0);
      return s.title;
    }
    case 'entry': {
      const e = d.playlist().items.find(x => x.id === req.id);
      if (!e) throw new Error(tr('esse item não está mais no culto', 'ese ítem ya no está en el culto'));
      const item = await d.resolveEntry(e);
      if (!item) throw new Error(tr(`não foi possível abrir "${e.title}"`, `no se pudo abrir "${e.title}"`));
      d.goLive(item, 0);
      return e.title;
    }
    case 'theme': {
      const theme = d.themes().find(t => t.id === req.id);
      if (!theme) throw new Error(tr('esse tema não existe mais', 'ese tema ya no existe'));
      const { item, index } = d.live();
      if (!item) throw new Error(tr('não há nada ao vivo para trocar de tema', 'no hay nada en vivo para cambiar de tema'));
      const full = fullTheme(theme);
      d.send({ t: 'show', item: { ...item, theme: full }, index });
      if (full.bg) d.send({ t: 'background', bg: full.bg });
      return `${tr('tema', 'tema')} ${full.name}`;
    }
    case 'media': {
      const m = d.media().find(x => x.name === req.name && x.type !== 'audio');
      if (!m) throw new Error(tr(`não encontrei "${req.name}"`, `no encontré "${req.name}"`));
      const title = baseName(m.name);
      d.goLive({ kind: m.type as 'image' | 'video', title, slides: [{ label: title, lines: [] }], mediaUrl: m.url, refId: m.url }, 0);
      return title;
    }
    case 'background': {
      let bg: Background;
      let name: string;
      if (req.id.startsWith('media:')) {
        const file = req.id.slice(6);
        const m = d.media().find(x => x.name === file && x.type !== 'audio');
        if (!m) throw new Error(tr(`não encontrei "${file}"`, `no encontré "${file}"`));
        bg = { type: m.type as 'image' | 'video', value: m.url };
        name = baseName(m.name);
      } else {
        const g = d.backgrounds().find(x => x.id === req.id);
        if (!g) throw new Error(tr('esse fundo não existe mais', 'ese fondo ya no existe'));
        bg = g.bg ?? { type: 'generated', value: g.id };
        name = g.name;
      }
      d.send({ t: 'background', bg });
      return `${tr('fundo', 'fondo')} ${name}`;
    }
    case 'announcements': {
      if (req.action === 'stop') { d.send({ t: 'announcements', action: 'stop' }); return tr('avisos: parar', 'anuncios: detener'); }
      const items = d.announcements();
      if (!items.length) throw new Error(tr('não há avisos salvos', 'no hay anuncios guardados'));
      d.send({ t: 'announcements', action: 'start', items });
      return tr('avisos: iniciar', 'anuncios: iniciar');
    }
    case 'text': {
      const text = String(req.text ?? '').trim().slice(0, MAX_TEXT);
      if (!text) throw new Error(tr('o texto está vazio', 'el texto está vacío'));
      const title = String(req.title ?? '').trim().slice(0, 80) || tr('Aviso', 'Aviso');
      d.goLive(textItem(title, text), 0);
      return title;
    }
    case 'cultoAdd': {
      if (!d.setPlaylistItems) throw new Error(tr('este Avivo não deixa montar o culto pelo celular', 'este Avivo no deja armar el culto desde el celular'));
      let entry: PlaylistEntry | null = null;
      if (req.song) {
        const s = findSong(d.songs(), req.song);
        if (!s) throw new Error(tr(`não encontrei a música "${req.song}"`, `no encontré la canción "${req.song}"`));
        entry = { id: newEntryId(), kind: 'song', title: s.title, refId: s.id };
      } else if (req.verse) {
        const r = await d.bible(req.verse);
        if (!r) throw new Error(tr(`não encontrei "${req.verse}"`, `no encontré "${req.verse}"`));
        const p = parseReference(req.verse);
        // Solo los versículos pedidos (jo 3 16-18); sin versículo, el capítulo entero.
        const n = p?.from ? Math.max(1, (p.to ?? p.from) - p.from + 1) : r.item.slides.length;
        const slides = p?.from ? r.item.slides.slice(r.index, r.index + n) : r.item.slides;
        const title = p?.from ? `${r.item.title}:${p.from}${p.to && p.to !== p.from ? `-${p.to}` : ''}` : r.item.title;
        entry = { id: newEntryId(), kind: 'announcement', title, data: { ...r.item, title, slides } };
      } else if (req.media) {
        const m = d.media().find(x => x.name === req.media && x.type !== 'audio');
        if (!m) throw new Error(tr(`não encontrei "${req.media}"`, `no encontré "${req.media}"`));
        entry = { id: newEntryId(), kind: m.type as 'image' | 'video', title: m.name, data: { url: m.url } };
      } else if (req.text) {
        const title = (req.title ?? '').trim().slice(0, 80) || tr('Texto', 'Texto');
        entry = { id: newEntryId(), kind: 'text', title, data: { text: req.text.slice(0, MAX_TEXT) } };
      }
      if (!entry) throw new Error(tr('nada para adicionar', 'nada para agregar'));
      d.setPlaylistItems([...d.playlist().items, entry]);
      return `${tr('culto', 'culto')} + ${entry.title}`;
    }
    case 'cultoRemove': {
      if (!d.setPlaylistItems) throw new Error(tr('este Avivo não deixa montar o culto pelo celular', 'este Avivo no deja armar el culto desde el celular'));
      const items = d.playlist().items;
      const e = items.find(x => x.id === req.id);
      if (!e) throw new Error(tr('esse item não está mais no culto', 'ese ítem ya no está en el culto'));
      d.setPlaylistItems(items.filter(x => x.id !== req.id));
      return `${tr('culto', 'culto')} − ${e.title}`;
    }
    case 'cultoMove': {
      if (!d.setPlaylistItems) throw new Error(tr('este Avivo não deixa montar o culto pelo celular', 'este Avivo no deja armar el culto desde el celular'));
      const items = d.playlist().items;
      const i = items.findIndex(x => x.id === req.id);
      if (i < 0) throw new Error(tr('esse item não está mais no culto', 'ese ítem ya no está en el culto'));
      d.setPlaylistItems(moveTo(items, i, req.to));
      return `${tr('culto', 'culto')}: ${items[i].title} → ${Math.min(items.length, req.to + 1)}`;
    }
    default:
      throw new Error(tr('pedido não suportado por este Avivo', 'pedido no soportado por este Avivo'));
  }
}
