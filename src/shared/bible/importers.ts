import { findBook } from './books';
import { decodeEntities, attr } from '../import/xml';
import type { BibleData } from './types';

const empty = (): string[][][] => Array.from({ length: 66 }, () => []);
const text = (s: string) => decodeEntities(s.replace(/<[^>]+>/g, '')).replace(/\s+/g, ' ').trim();
const slug = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 40) || 'biblia';

function finish(books: string[][][]) {
  for (const b of books) for (let c = 0; c < b.length; c++) { b[c] ??= []; for (let i = 0; i < b[c].length; i++) b[c][i] ??= ''; }
  return books;
}

/** Zefania XML: <XMLBIBLE><BIBLEBOOK bnumber><CHAPTER cnumber><VERS vnumber>. */
export function parseZefania(xml: string, lang: string): BibleData {
  const name = attr(xml.match(/<XMLBIBLE\b[^>]*>/)?.[0] ?? '', 'biblename') ?? 'Biblia importada';
  const books = empty();
  for (const b of xml.matchAll(/<BIBLEBOOK\b([^>]*)>([\s\S]*?)<\/BIBLEBOOK>/g)) {
    const n = +(attr(b[1], 'bnumber') ?? 0);
    if (n < 1 || n > 66) continue;
    for (const c of b[2].matchAll(/<CHAPTER\b([^>]*)>([\s\S]*?)<\/CHAPTER>/g)) {
      const cn = +(attr(c[1], 'cnumber') ?? 0) - 1;
      for (const v of c[2].matchAll(/<VERS\b([^>]*)>([\s\S]*?)<\/VERS>/g)) {
        const vn = +(attr(v[1], 'vnumber') ?? 0) - 1;
        if (cn >= 0 && vn >= 0) (books[n - 1][cn] ??= [])[vn] = text(v[2]);
      }
    }
  }
  return { id: slug(name), abbr: name.slice(0, 8).toUpperCase(), name, lang, license: 'Importada por el usuario', books: finish(books) };
}

/** OpenSong: <bible><b n="Genesis"><c n="1"><v n="1">. Los libros van en orden; el nombre se usa si se reconoce. */
export function parseOpenSong(xml: string, name: string, lang: string): BibleData {
  const books = empty();
  let idx = 0;
  for (const b of xml.matchAll(/<b\b([^>]*)>([\s\S]*?)<\/b>/g)) {
    const n = findBook(attr(b[1], 'n') ?? '') ?? idx + 1;
    idx = n;
    if (n < 1 || n > 66) continue;
    for (const c of b[2].matchAll(/<c\b([^>]*)>([\s\S]*?)<\/c>/g)) {
      const cn = +(attr(c[1], 'n') ?? 0) - 1;
      for (const v of c[2].matchAll(/<v\b([^>]*)>([\s\S]*?)<\/v>/g)) {
        const vn = +(attr(v[1], 'n') ?? 0) - 1;
        if (cn >= 0 && vn >= 0) (books[n - 1][cn] ??= [])[vn] = text(v[2]);
      }
    }
  }
  return { id: slug(name), abbr: name.slice(0, 8).toUpperCase(), name, lang, license: 'Importada por el usuario', books: finish(books) };
}
