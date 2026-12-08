import { KIND_LABEL, labelFor } from '../slides';
import { stripChords } from '../chordpro';
import type { Section, SectionKind, Song } from '../types';

export interface RawBlock { kind?: SectionKind; lines: string[] }

const PREFIX: Record<SectionKind, string> = { verse: 'v', prechorus: 'p', chorus: 'c', bridge: 'b', ending: 'e', other: 'o' };

export function newSongId(): string {
  return 's' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}

/** Separa texto en bloques por líneas en blanco (acepta \r\n). */
export function splitBlocks(text: string): string[][] {
  return text.replace(/\r\n?/g, '\n').split(/\n\s*\n/)
    .map(b => b.split('\n').map(l => l.trimEnd()).filter(l => l.trim() !== ''))
    .filter(b => b.length);
}

const textKey = (lines: string[]) => lines.map(l => stripChords(l).toLowerCase().replace(/\s+/g, ' ').trim()).join('\n');

/**
 * Arma una canción desde bloques. Un bloque repetido (mismo texto) reutiliza la sección
 * ya creada y solo se repite en el orden: así el coro se edita una sola vez.
 */
export function buildSong(title: string, blocks: RawBlock[], extra: Partial<Song> = {}): Song {
  const sections: Section[] = [];
  const order: string[] = [];
  const count: Partial<Record<SectionKind, number>> = {};
  const byText = new Map<string, Section>();
  for (const b of blocks) {
    const lines = b.lines.map(l => l.replace(/\r/g, '').trimEnd()).filter(l => l.trim());
    if (!lines.length) continue;
    const key = textKey(lines);
    const prev = byText.get(key);
    if (prev && (!b.kind || b.kind === prev.kind)) { order.push(prev.id); continue; }
    const kind = b.kind ?? 'verse';
    const n = (count[kind] = (count[kind] ?? 0) + 1);
    const label = kind === 'verse' || kind === 'other' || n === 1 ? labelFor(kind, n) : `${KIND_LABEL[kind]} ${n}`;
    const sec: Section = { id: `${PREFIX[kind]}${n}`, kind, label, lines };
    sections.push(sec);
    byText.set(key, sec);
    order.push(sec.id);
  }
  return { id: newSongId(), title: title.trim() || 'Sin título', sections, order, updatedAt: Date.now(), ...extra };
}

export const stripExt = (filename: string) => filename.replace(/^.*[\\/]/, '').replace(/\.[^.]+$/, '');
