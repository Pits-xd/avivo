import { BOOKS, bookName, findBook } from './books';
import type { BibleData, BibleRef } from './types';

/**
 * "jo 3 16", "João 3:16", "Juan 3.16-18", "1 Coríntios 13", "Sl 23".
 * Devuelve null si el libro no existe o el capítulo está fuera de rango. Nunca lanza.
 */
export function parseReference(input: string): BibleRef | null {
  const s = (input ?? '').trim().replace(/\s+/g, ' ');
  const m = s.match(/^([1-3]?\s*[^\d\s][^\d]*?)\.?\s*(\d+)(?:\s*[:.,\s]\s*(\d+)(?:\s*[-–]\s*(\d+))?)?\s*$/);
  if (!m) return null;
  const book = findBook(m[1]);
  if (!book) return null;
  const chapter = +m[2];
  if (chapter < 1 || chapter > BOOKS[book - 1].chapters) return null;
  const ref: BibleRef = { book, chapter };
  if (m[3]) ref.from = Math.max(1, +m[3]);
  if (m[4] && +m[4] > (ref.from ?? 0)) ref.to = +m[4];
  return ref;
}

/** Ajusta la referencia a lo que hay en esta Biblia: from/to dentro del capítulo. */
export function resolveRef(bible: BibleData, ref: BibleRef): Required<BibleRef> | null {
  const verses = bible.books[ref.book - 1]?.[ref.chapter - 1];
  if (!verses?.length) return null;
  const last = verses.length;
  const from = Math.min(Math.max(1, ref.from ?? 1), last);
  const to = ref.from == null ? last : Math.min(Math.max(from, ref.to ?? from), last);
  return { book: ref.book, chapter: ref.chapter, from, to };
}

export function formatRef(ref: BibleRef, lang = 'pt'): string {
  let s = `${bookName(ref.book, lang)} ${ref.chapter}`;
  if (ref.from) s += `:${ref.from}${ref.to && ref.to !== ref.from ? `-${ref.to}` : ''}`;
  return s;
}
