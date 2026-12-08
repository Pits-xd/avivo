import type { SectionKind, Song } from '../types';
import { buildSong, splitBlocks, stripExt, type RawBlock } from './common';

const LABELS: [SectionKind, RegExp][] = [
  ['prechorus', /^(pr[eé][\s-]?(refr[aã]o|coro|chorus|estribillo)|pre[\s-]?chorus)$/],
  ['chorus', /^(refr[aã]o|coro|chorus|estribillo)$/],
  ['bridge', /^(ponte|puente|bridge)$/],
  ['ending', /^(final|ending|outro|coda|tag|fim|fin)$/],
  ['verse', /^(estrofe|estrofa|verso|verse|v)$/],
];

/** "Refrão:", "[Coro]", "(Puente)", "Chorus 2", "Verso 1" → tipo de sección. */
export function detectLabel(line: string): { kind: SectionKind } | null {
  const t = line.trim().replace(/^[[(]|[\]):]$/g, '').replace(/[\]):]$/, '').trim()
    .replace(/\s*\d+$/, '').toLowerCase();
  if (t.length > 20) return null;
  for (const [kind, re] of LABELS) if (re.test(t)) return { kind };
  return null;
}

/** Bloques → RawBlock, usando la primera línea como etiqueta si lo es. */
export function blocksWithLabels(blocks: string[][]): RawBlock[] {
  const out: RawBlock[] = [];
  for (const b of blocks) {
    const lab = detectLabel(b[0]);
    if (lab) {
      if (b.length > 1) out.push({ kind: lab.kind, lines: b.slice(1) });
      // Etiqueta sola en su bloque: aplica al siguiente bloque.
      else out.push({ kind: lab.kind, lines: [] });
    } else {
      const last = out.at(-1);
      if (last && !last.lines.length) last.lines = b; else out.push({ lines: b });
    }
  }
  return out;
}

export function parsePlainTxt(text: string, filename: string): Song {
  return buildSong(stripExt(filename), blocksWithLabels(splitBlocks(text)));
}
