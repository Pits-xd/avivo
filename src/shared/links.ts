import type { LiveState } from './types';
import { idleMedia } from './media';
import { streamView } from './live';
import { fullTheme, type Theme } from './theme';

/**
 * Links de salida por la red (como las páginas de Holyrics): una IP, un puerto y varios links, cada uno con lo suyo.
 * Se abren en cualquier navegador de la red (TV, celular, otra PC, OBS) en `/l/<slug>`.
 */
export type LinkKind = 'projection' | 'stage' | 'text' | 'images' | 'videos';

export interface OutputLink {
  id: string;
  name: string;
  /** Lo que va en la dirección: http://IP:puerto/l/<slug> */
  slug: string;
  kind: LinkKind;
  /** Fondo cuando no hay nada (y en el de texto, detrás de la letra). */
  bg?: 'black' | 'transparent' | 'green';
  /** Solo texto: abajo (como subtítulo) o centrado. */
  layout?: 'lower' | 'center';
  /** Con sonido (proyección y videos): el navegador que lo abre suena. */
  sound?: boolean;
  /** Sigue la transmisión (lo que va a OBS / internet) en vez del proyector. Con sync es lo mismo. */
  stream?: boolean;
  /** Qué deja pasar (si falta, todo lo de su tipo). */
  show?: Partial<Record<LinkShow, boolean>>;
  /** Tema propio para letras, Biblia y textos en este link (ej.: solo texto, sin fondo). Vacío = el del telão. */
  themeId?: string;
  off?: boolean;
}

/** Lo que un link puede dejar pasar o no. */
export type LinkShow = 'song' | 'bible' | 'text' | 'image' | 'video' | 'announcement' | 'alert';
export const LINK_SHOWS: LinkShow[] = ['song', 'bible', 'text', 'image', 'video', 'announcement', 'alert'];

export const DEFAULT_LINKS: OutputLink[] = [
  { id: 'proj', name: 'Proyección', slug: 'proyeccion', kind: 'projection', sound: true, bg: 'black' },
  { id: 'stage', name: 'Palco', slug: 'palco', kind: 'stage', bg: 'black' },
  { id: 'text', name: 'Solo texto', slug: 'texto', kind: 'text', bg: 'black', layout: 'center' },
  { id: 'img', name: 'Solo imágenes', slug: 'imagenes', kind: 'images', bg: 'black' },
  { id: 'vid', name: 'Solo videos', slug: 'videos', kind: 'videos', sound: true, bg: 'black' },
  { id: 'live', name: 'Live stream', slug: 'livestream', kind: 'projection', sound: true, bg: 'black', stream: true },
];

/** Versión de la lista de links por defecto: al subirla, los links nuevos se suman una vez a las listas guardadas. */
export const LINKS_VER = 2;

export function linksOf(settings: { links?: OutputLink[]; linksVer?: number } | null | undefined): OutputLink[] {
  if (!Array.isArray(settings?.links)) return DEFAULT_LINKS;
  const list = settings!.links!;
  // v2 trajo el link del Palco: se agrega una sola vez (si después lo borran, no vuelve).
  if ((settings!.linksVer ?? 1) < 2 && !list.some(l => l.kind === 'stage')) {
    const stage = DEFAULT_LINKS.find(l => l.id === 'stage')!;
    const slug = list.some(l => l.slug === stage.slug) ? 'palco-2' : stage.slug;
    const at = Math.max(0, list.findIndex(l => l.kind === 'projection') + 1);
    return [...list.slice(0, at), { ...stage, slug }, ...list.slice(at)];
  }
  return list;
}

/** Deja la dirección limpia: minúsculas, sin tildes ni espacios. */
export function slugify(s: string): string {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'link';
}

const MEDIA = new Set(['image', 'video']);

/** ¿Este link muestra lo que está al aire? */
export function linkShows(kind: LinkKind, s: LiveState): boolean {
  const k = s.item?.kind;
  if (kind === 'projection' || kind === 'stage') return true;
  if (kind === 'images') return k === 'image';
  if (kind === 'videos') return k === 'video';
  return !k || !MEDIA.has(k);
}

/** Lo personalizado del link: qué deja pasar y su tema propio (si no se pasa, se comporta como antes). */
export interface LinkCustom { show?: Partial<Record<LinkShow, boolean>>; theme?: Theme | null; bg?: OutputLink['bg'] }

/** Tipo de contenido de lo que está al aire, según lo que un link puede filtrar. */
function showKind(s: LiveState): LinkShow | null {
  const k = s.item?.kind;
  if (!k) return s.announcements.running ? 'announcement' : null;
  if (k === 'song' || k === 'bible' || k === 'text' || k === 'image' || k === 'video') return k;
  if (k === 'announcement') return 'announcement';
  return 'text'; // presentaciones y otros textos
}

/** El estado que ve el link: lo que no le toca sale como "nada al aire" (negro o su fondo). */
export function linkState(kind: LinkKind, s: LiveState, stream = false, custom?: LinkCustom): LiveState {
  if (stream) s = streamView(s);
  if (custom) s = applyCustom(s, custom);
  if (kind === 'projection' || kind === 'stage') return s;
  const blank: LiveState = { ...s, item: null, index: 0, mode: 'normal', media: { ...idleMedia(), muted: true }, announcements: { ...s.announcements, running: false }, timer: { ...s.timer, onScreen: false } };
  if (!linkShows(kind, s)) return kind === 'text' ? { ...blank, message: s.message } : { ...blank, message: null };
  // Imágenes y videos: solo el medio (sin avisos ni mensajes encima).
  return kind === 'text' ? s : { ...s, message: null, announcements: { ...s.announcements, running: false }, timer: { ...s.timer, onScreen: false } };
}

/** Aplica los filtros y el tema propio del link. */
export function applyCustom(s: LiveState, c: LinkCustom): LiveState {
  const sk = showKind(s);
  // Filtro: lo que el link no deja pasar sale como "nada al aire".
  if (sk && c.show && c.show[sk] === false) {
    s = { ...s, item: null, index: 0, mode: 'normal', media: { ...idleMedia(), muted: true }, announcements: { ...s.announcements, running: false } };
  } else if (s.announcements.running && c.show?.announcement === false) {
    s = { ...s, announcements: { ...s.announcements, running: false } };
  }
  if (c.show?.alert === false && s.message) s = { ...s, message: null };
  // Tema propio para letras, Biblia y textos: su letra, sus colores y SU fondo (o ninguno: solo el texto).
  const k = s.item?.kind;
  if (c.theme && s.item && (k === 'song' || k === 'bible' || k === 'text')) {
    const th = fullTheme(c.theme);
    const bg = th.bg ?? (c.bg === 'black' || !c.bg ? { type: 'color' as const, value: '#000000' } : { type: 'none' as const, value: '' });
    s = { ...s, item: { ...s.item, theme: th }, background: bg };
  }
  return s;
}
