import type { Command, LiveItem, Playlist, Song } from '../shared/types';

/** Conversión de un video a H.264 1080p en el servidor (ver src/server/videoOptimize.ts). */
/** Archivo de la biblioteca de medios (ver src/server/routes/mediaRoutes.ts). */
export interface MediaFile { name: string; url: string; type: 'image' | 'video' | 'audio'; size?: number; mtime?: number; durationMs?: number; thumb?: string }

export interface OptJob { name: string; state: 'checking' | 'running' | 'done' | 'skipped' | 'error'; pct: number; newName?: string; error?: string }

/** fetch con el PIN guardado: hace falta cuando el operador se abre desde otra compu del Wi-Fi. */
export function pinFetch(url: string, init: RequestInit = {}) {
  const pin = sessionStorage.getItem('avivo.pin');
  return fetch(url, pin ? { ...init, headers: { ...(init.headers ?? {}), 'x-avivo-pin': pin } } : init);
}

async function j<T>(r: Response): Promise<T> {
  if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error ?? r.statusText);
  return r.json();
}
const json = (method: string, body: unknown) => ({ method, headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });

export const api = {
  songs: () => pinFetch('/api/songs').then(j<Song[]>),
  saveSong: (s: Partial<Song>) => pinFetch('/api/songs', json('POST', s)).then(j<Song>),
  deleteSong: (id: string) => pinFetch(`/api/songs/${id}`, { method: 'DELETE' }).then(j),
  playlists: () => pinFetch('/api/playlists').then(j<Playlist[]>),
  savePlaylist: (p: Partial<Playlist>) => pinFetch('/api/playlists', json('POST', p)).then(j<Playlist>),
  settings: () => pinFetch('/api/settings').then(j<any>),
  saveSettings: (p: any) => pinFetch('/api/settings', json('PUT', p)).then(j<any>),
  /** Familias de fuentes instaladas en el computador donde corre Avivo (ver src/server/fonts.ts). */
  fonts: (refresh = false) => pinFetch(`/api/fonts${refresh ? '?refresh=1' : ''}`).then(j<{ fonts: string[] }>).then(r => r.fonts ?? []),
  profiles: () => pinFetch('/api/profiles').then(j<{ list: { id: string; name: string }[]; active: string }>),
  createProfile: (name: string) => pinFetch('/api/profiles', json('POST', { name })).then(j<{ id: string }>),
  renameProfile: (id: string, name: string) => pinFetch(`/api/profiles/${id}`, json('PUT', { name })).then(j),
  activateProfile: (id: string) => pinFetch(`/api/profiles/${id}/activate`, { method: 'POST' }).then(j),
  info: () => pinFetch('/api/info').then(j<{ lanUrl: string; ips?: string[]; host?: string; pcName?: string; id?: string; port?: number; remoteUrl: string; pin?: string; qr?: string }>),
  importSongs: (files: File[], onDuplicate?: string) => {
    const fd = new FormData();
    files.forEach(f => fd.append('files', f));
    if (onDuplicate) fd.append('onDuplicate', onDuplicate);
    return pinFetch('/api/import', { method: 'POST', body: fd }).then(j<{ imported: number; duplicates: string[]; errors: string[]; bank?: { version: number; count: number; removed: number } }>);
  },
  bibles: () => pinFetch('/api/bibles').then(j<{ id: string; abbr: string; name: string; lang: string; license: string }[]>),
  chapter: (id: string, book: number, ch: number) => pinFetch(`/api/bibles/${id}/${book}/${ch}`).then(j<{ verses: string[]; chapters: number }>),
  verseCounts: (id: string) => pinFetch(`/api/bibles/${id}/counts`).then(j<number[][]>),
  bibleSearch: (id: string, q: string) => pinFetch(`/api/bibles/${id}/search?q=${encodeURIComponent(q)}`).then(j<{ book: number; chapter: number; verse: number; text: string }[]>),
  bibleSlides: (ref: unknown, version: string, version2?: string | null) =>
    pinFetch('/api/bibles/slides', json('POST', { ref, version, version2 })).then(j<{ ref: any; slides: LiveItem['slides'] }>),
  plays: (song?: string) => pinFetch(`/api/plays${song ? `?song=${encodeURIComponent(song)}` : ''}`).then(j<{ songId: string; title: string; at: number }[]>),
  media: () => pinFetch('/api/media').then(j<MediaFile[]>),
  renameMedia: (name: string, to: string) => pinFetch(`/api/media/${encodeURIComponent(name)}/rename`, json('POST', { to })).then(j<{ name: string; url: string }>),
  deleteMedia: (name: string) => pinFetch(`/api/media/${encodeURIComponent(name)}`, { method: 'DELETE' }).then(j),
  videoOpt: () => pinFetch('/api/media/optimize').then(j<{ available: boolean; jobs: OptJob[] }>),
  optimizeVideo: (name: string) => pinFetch(`/api/media/${encodeURIComponent(name)}/optimize`, { method: 'POST' }).then(j<OptJob>),
  upload: (f: File) => { const fd = new FormData(); fd.append('file', f); return pinFetch('/api/media', { method: 'POST', body: fd }).then(j); },
  importHbac: (f: File) => { const fd = new FormData(); fd.append('file', f); return pinFetch('/api/import/hbac', { method: 'POST', body: fd }).then(j<{ images: number; videos: number; audios?: number; skipped?: number }>); },
};
export type { Command };
