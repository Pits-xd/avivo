import type { SectionKind, Song } from '../types';
import { buildSong, newSongId } from './common';
import { attr, decodeEntities } from './xml';
import { labelFor, KIND_LABEL } from '../slides';

const KIND: Record<string, SectionKind> = { v: 'verse', c: 'chorus', b: 'bridge', p: 'prechorus', e: 'ending', o: 'other', i: 'other' };

/** OpenLyrics (OpenLP): respeta verseOrder y convierte <chord name="G"/> en [G]. */
export function parseOpenLyrics(xml: string): Song {
  const title = decodeEntities(xml.match(/<title(?:\s[^>]*)?>([\s\S]*?)<\/title>/)?.[1] ?? '').trim();
  const author = decodeEntities(xml.match(/<author(?:\s[^>]*)?>([\s\S]*?)<\/author>/)?.[1] ?? '').trim() || undefined;
  const orderStr = xml.match(/<verseOrder>([\s\S]*?)<\/verseOrder>/)?.[1]?.trim() ?? '';
  const sections: Song['sections'] = [];
  for (const m of xml.matchAll(/<verse\b([^>]*)>([\s\S]*?)<\/verse>/g)) {
    const name = (attr(m[1], 'name') ?? `v${sections.length + 1}`).toLowerCase();
    const body = m[2]
      .replace(/<chord\b[^>]*name="([^"]*)"[^>]*\/>/g, '[$1]')
      .replace(/<chord\b[^>]*name="([^"]*)"[^>]*>([\s\S]*?)<\/chord>/g, '[$1]$2')
      .replace(/<br\s*\/?>/g, '\n')
      .replace(/<\/lines>\s*<lines[^>]*>/g, '\n')
      .replace(/<comment>[\s\S]*?<\/comment>/g, '')
      .replace(/<[^>]+>/g, '');
    const kind = KIND[name[0]] ?? 'other';
    const n = parseInt(name.slice(1), 10) || 1;
    const lines = decodeEntities(body).split('\n').map(l => l.replace(/\s+/g, ' ').trim()).filter(Boolean);
    const label = kind === 'verse' || n === 1 ? labelFor(kind, n) : `${KIND_LABEL[kind]} ${n}`;
    sections.push({ id: name, kind, label, lines });
  }
  if (!sections.length) return buildSong(title, []);
  const ids = new Set(sections.map(s => s.id));
  const order = orderStr ? orderStr.toLowerCase().split(/\s+/).filter(id => ids.has(id)) : [];
  return { id: newSongId(), title: title || 'Sin título', ...(author ? { author } : {}), sections, order, updatedAt: Date.now() };
}
