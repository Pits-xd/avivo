import type { LiveItem, PlaylistEntry, Song } from '../shared/types';
import { songToSlides, frameSlides, withBlankEnd } from '../shared/slides';
import { parseManifest, presentationItem } from '../shared/presentation';
import { splitBlocks } from '../shared/import/common';

export function songItem(song: Song, maxLines = 4): LiveItem {
  return { kind: 'song', title: song.title, slides: frameSlides(song.title, songToSlides(song, maxLines)), refId: song.id };
}
export function textItem(title: string, text: string, themeId?: string): LiveItem {
  return { kind: 'text', title, slides: withBlankEnd(splitBlocks(text).map((lines, i) => ({ label: `Texto ${i + 1}`, lines }))), ...(themeId ? { themeId } : {}) };
}

type Fetcher = (url: string, init?: RequestInit) => Promise<Response>;

/** Convierte una entrada del culto en algo proyectable (lo usan el operador y el celular). */
export async function resolveEntry(e: PlaylistEntry, songs: Song[], maxLines: number, f: Fetcher = fetch): Promise<LiveItem | null> {
  if (e.kind === 'song') {
    const s = songs.find(x => x.id === e.refId);
    if (!s) return null;
    const key = typeof e.data?.esc?.key === 'string' ? e.data.esc.key : undefined; // tono de este culto (Escalar)
    return key ? { ...songItem(s, maxLines), key } : songItem(s, maxLines);
  }
  if (e.kind === 'bible') {
    const r = await f('/api/bibles/slides', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(e.data) }).then(x => x.json());
    return { kind: 'bible', title: e.title, slides: r.slides ?? [], refId: `${e.data.version}:${e.title}` };
  }
  if (e.kind === 'text') return textItem(e.title, e.data?.text ?? '', e.data?.themeId);
  if (e.kind === 'image' || e.kind === 'video') return { kind: e.kind, title: e.title, slides: [{ label: e.title, lines: [] }], mediaUrl: e.data?.url, refId: e.data?.url, ...(e.kind === 'video' && e.data?.media ? { media: e.data.media } : {}) };
  if (e.kind === 'announcement') return e.data as LiveItem;
  // Apresentação: el manifiesto vive en el servidor (las páginas son imágenes en /media/presentations/<id>/).
  if (e.kind === 'presentation') {
    const m = parseManifest(await f(`/api/presentations/${encodeURIComponent(e.refId ?? '')}`).then(x => (x.ok ? x.json() : null)).catch(() => null));
    return m ? presentationItem(m) : null;
  }
  return null;
}
