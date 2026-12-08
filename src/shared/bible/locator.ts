import { BOOKS, bookName, exactBook, normKey } from './books';

/** Buscador rápido de la Biblia al estilo Holyrics: Libro → Capítulo → Versículo, mientras escribes. */
export type LocStage = 'book' | 'chapter' | 'verse';
/** `sel` = candidato de libro elegido (Tab lo cambia); solo cuenta mientras se escribe el libro. */
export interface Loc { stage: LocStage; text: string; book?: number; chapter: string; verse: string; sel: number }
export interface LocCtx { chapters(book: number): number; verses(book: number, chapter: number): number; lang?: string }
export interface LocResult { loc: Loc; done?: { book: number; chapter: number; from: number }; cancel?: boolean }

export const emptyLoc = (): Loc => ({ stage: 'book', text: '', chapter: '', verse: '', sel: 0 });

const pretty = (a: string) => a.replace(/^(\d?)(\w)/, (_m, d: string, c: string) => d + c.toUpperCase());

/** Libros que empiezan con lo escrito: primero nombres, luego abreviaturas (como la lista de Holyrics). */
export function bookMatches(text: string, lang: string): { n: number; label: string }[] {
  const q = normKey(text);
  if (!q) return [];
  const names: { n: number; label: string }[] = [];
  const abbrs: { n: number; label: string }[] = [];
  for (const b of BOOKS) {
    const name = lang === 'es' ? b.es : b.pt;
    const other = lang === 'es' ? b.pt : b.es;
    if (normKey(name).startsWith(q) || normKey(other).startsWith(q)) names.push({ n: b.n, label: name });
    const ab = b.abbr.find(a => normKey(a).startsWith(q));
    if (ab) abbrs.push({ n: b.n, label: pretty(ab) });
  }
  return [...names, ...abbrs];
}

const isGospel = (n: number) => n >= 40 && n <= 43;

/**
 * Candidatos de libro para lo escrito, sin repetir, con el "sensato" primero:
 * 1) coincidencia exacta con abreviatura o nombre ("jo" → João, "jn" → Juan),
 * 2) los evangelios, 3) el orden canónico. Tab recorre la lista.
 */
export function bookCandidates(text: string, lang: string): { n: number; label: string }[] {
  const q = normKey(text);
  if (!q) return [];
  const hits = new Set<number>();
  for (const b of BOOKS) {
    if (normKey(b.pt).startsWith(q) || normKey(b.es).startsWith(q) || b.abbr.some(a => normKey(a).startsWith(q))) hits.add(b.n);
  }
  const exact = exactBook(text);
  const rest = [...hits].filter(n => n !== exact).sort((a, b) => Number(isGospel(b)) - Number(isGospel(a)) || a - b);
  const order = exact && hits.has(exact) ? [exact, ...rest] : rest;
  return order.map(n => ({ n, label: bookName(n, lang === 'es' ? 'es' : 'pt') }));
}

export const SEP_KEYS = [' ', ':', '.'];

export function locKey(loc: Loc, key: string, ctx: LocCtx): LocResult {
  if (key === 'Escape') return { loc: emptyLoc(), cancel: true };
  const isDigit = /^\d$/.test(key);
  const sep = SEP_KEYS.includes(key);
  const lang = ctx.lang ?? 'pt';

  if (key === 'Backspace') {
    if (loc.stage === 'verse') return { loc: loc.verse ? { ...loc, verse: loc.verse.slice(0, -1) } : { ...loc, stage: 'chapter', chapter: loc.chapter.slice(0, -1) } };
    if (loc.stage === 'chapter') return { loc: loc.chapter ? { ...loc, chapter: loc.chapter.slice(0, -1) } : { ...emptyLoc(), text: loc.text } };
    return { loc: { ...loc, text: loc.text.slice(0, -1), sel: 0 } };
  }

  if (loc.stage === 'book') {
    const cands = bookCandidates(loc.text, lang);
    // Tab / flechas: cambian el candidato elegido cuando el libro es ambiguo.
    if (key === 'Tab' || key === 'Shift+Tab' || key === 'ArrowDown' || key === 'ArrowUp') {
      if (cands.length < 2) return { loc };
      const d = key === 'Tab' || key === 'ArrowDown' ? 1 : -1;
      return { loc: { ...loc, sel: (Math.min(loc.sel, cands.length - 1) + d + cands.length) % cands.length } };
    }
    const hasLetters = /\p{L}/u.test(loc.text);
    // Número, separador o Enter después de letras: se toma el candidato elegido (nunca "error" por ambigüedad).
    if (hasLetters && (isDigit || sep || key === 'Enter')) {
      const book = cands[Math.min(loc.sel, cands.length - 1)]?.n;
      if (!book) return { loc };
      const next: Loc = { ...loc, stage: 'chapter', book, chapter: '', sel: 0 };
      return isDigit ? locKey(next, key, ctx) : { loc: next };
    }
    if (sep || key === 'Enter') return { loc };
    if (!/^[\p{L}\d]$/u.test(key)) return { loc };
    const text = loc.text + key;
    const c2 = /\p{L}/u.test(text) ? bookCandidates(text, lang) : [];
    return { loc: c2.length === 1 ? { ...loc, text, stage: 'chapter', book: c2[0].n, sel: 0 } : { ...loc, text, sel: 0 } };
  }

  const book = loc.book!;
  if (loc.stage === 'chapter') {
    // Enter (o separador) confirma el capítulo aunque tenga menos cifras (Salmos 14 de 150) y pasa al versículo.
    if ((key === 'Enter' || sep) && loc.chapter) return { loc: { ...loc, stage: 'verse' } };
    if (!isDigit) return { loc };
    const ch = loc.chapter + key;
    const max = ctx.chapters(book);
    if (+ch < 1 || +ch > max) return { loc };
    // Si no existe un capítulo con un dígito más, se pasa solo al versículo.
    return { loc: { ...loc, chapter: ch, stage: +ch * 10 > max ? 'verse' : 'chapter' } };
  }

  // versículo
  const chapter = +loc.chapter;
  if (key === 'Enter') return { loc: emptyLoc(), done: { book, chapter, from: Math.max(1, +loc.verse || 1) } };
  if (!isDigit) return { loc };
  const v = loc.verse + key;
  const max = ctx.verses(book, chapter);
  if (+v < 1 || +v > max) return { loc };
  if (+v * 10 > max) return { loc: emptyLoc(), done: { book, chapter, from: +v } };
  return { loc: { ...loc, verse: v } };
}
