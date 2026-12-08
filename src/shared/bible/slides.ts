import type { Slide } from '../types';
import { formatRef, resolveRef } from './reference';
import type { BibleData, BibleRef } from './types';

/** Parte texto largo en trozos ≤ max, cortando en el último espacio. */
export function splitText(text: string, max: number): string[] {
  const out: string[] = [];
  let rest = text.trim();
  while (rest.length > max) {
    let cut = rest.lastIndexOf(' ', max);
    if (cut <= 0) cut = max;
    out.push(rest.slice(0, cut).trim());
    rest = rest.slice(cut).trim();
  }
  if (rest) out.push(rest);
  return out;
}

export interface VerseSlideOpts { maxChars?: number; second?: BibleData | null }

/** Un slide por versículo (o varios si es largo). Con segunda versión, ambos textos en el mismo slide. */
export function versesToSlides(bible: BibleData, ref: BibleRef, opts: VerseSlideOpts = {}): Slide[] {
  const r = resolveRef(bible, ref);
  if (!r) return [];
  // Cada versículo entero en un solo slide (la letra se achica para que quepa), como pidió Camilo. maxChars solo si se pide.
  const max = opts.maxChars ?? Infinity;
  const second = opts.second ?? null;
  const slides: Slide[] = [];
  for (let v = r.from; v <= r.to; v++) {
    const t1 = bible.books[r.book - 1][r.chapter - 1][v - 1]?.trim();
    if (!t1) continue;
    const footer = `${formatRef({ book: r.book, chapter: r.chapter, from: v }, bible.lang)} (${bible.abbr}${second ? ` / ${second.abbr}` : ''})`;
    const label = `${r.chapter}:${v}`;
    if (second) {
      const t2 = second.books[r.book - 1]?.[r.chapter - 1]?.[v - 1]?.trim() ?? '';
      slides.push({ label, lines: t2 ? [t1, t2] : [t1], footer });
    } else {
      for (const part of splitText(t1, max)) slides.push({ label, lines: [part], footer });
    }
  }
  return slides;
}
