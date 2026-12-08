import { describe, it, expect } from 'vitest';
import { parseReference, resolveRef, formatRef } from '../src/shared/bible/reference';
import { versesToSlides, splitText } from '../src/shared/bible/slides';
import { BOOKS } from '../src/shared/bible/books';
import { parseZefania, parseOpenSong } from '../src/shared/bible/importers';
import type { BibleData } from '../src/shared/bible/types';

const r = parseReference;
const JOHN = 43;

describe('parseReference', () => {
  it('formas comunes en PT y ES', () => {
    expect(r('jo 3 16')).toEqual({ book: JOHN, chapter: 3, from: 16 });
    expect(r('João 3:16')).toEqual({ book: JOHN, chapter: 3, from: 16 });
    expect(r('Juan 3.16-18')).toEqual({ book: JOHN, chapter: 3, from: 16, to: 18 });
    expect(r('jn 3:16')?.book).toBe(JOHN);
    expect(r('JUAN 3')).toEqual({ book: JOHN, chapter: 3 });
    expect(r('1co 13')).toEqual({ book: 46, chapter: 13 });
    expect(r('1 Coríntios 13:4')).toEqual({ book: 46, chapter: 13, from: 4 });
    expect(r('1 corintios 13:4-7')).toEqual({ book: 46, chapter: 13, from: 4, to: 7 });
    expect(r('Sl 23')).toEqual({ book: 19, chapter: 23 });
    expect(r('Salmos 23:1-3')).toEqual({ book: 19, chapter: 23, from: 1, to: 3 });
    expect(r('Gn 1')).toEqual({ book: 1, chapter: 1 });
    expect(r('apocalipsis 22:21')).toEqual({ book: 66, chapter: 22, from: 21 });
    expect(r('ap 22.21')?.book).toBe(66);
    expect(r('hch 2:38')?.book).toBe(44);
    expect(r('atos 2 38')?.book).toBe(44);
    expect(r('jonas 1')?.book).toBe(32);
    expect(r('job 1')?.book).toBe(18);
    expect(r('fp 4:13')?.book).toBe(50);
    expect(r('filipenses 4:13')?.book).toBe(50);
    expect(r('Rm 8:28')?.book).toBe(45);
    expect(r('romanos 8 28')?.book).toBe(45);
    expect(r('ct 2')?.book).toBe(22);
    expect(r('jd 1')?.book).toBe(65);
  });

  it('out of range: libro/capítulo inválido → null', () => {
    expect(r('Judas 2')).toBeNull();
    expect(r('xyz 1')).toBeNull();
    expect(r('')).toBeNull();
    expect(r('jo')).toBeNull();
    expect(r('Gn 0')).toBeNull();
  });

  it('BOOKS tiene 66 libros con capítulos', () => {
    expect(BOOKS).toHaveLength(66);
    expect(BOOKS[18].chapters).toBe(150);
  });
});

const mini: BibleData = {
  id: 't', abbr: 'T', name: 'Test', lang: 'pt', license: '',
  books: Array.from({ length: 66 }, (_, i) => (i === JOHN - 1 ? [[], [], ['v1', 'v2', 'Porque Deus amou o mundo']] : [])),
};

describe('resolveRef', () => {
  it('Jo 3:99 se limita al último versículo', () => {
    expect(resolveRef(mini, { book: JOHN, chapter: 3, from: 99 })).toEqual({ book: JOHN, chapter: 3, from: 3, to: 3 });
  });
  it('capítulo sin datos → null', () => {
    expect(resolveRef(mini, { book: 1, chapter: 1 })).toBeNull();
  });
  it('capítulo completo', () => {
    expect(resolveRef(mini, { book: JOHN, chapter: 3 })).toEqual({ book: JOHN, chapter: 3, from: 1, to: 3 });
  });
});

describe('versesToSlides', () => {
  it('un slide por versículo con pie', () => {
    const s = versesToSlides(mini, { book: JOHN, chapter: 3, from: 2, to: 3 });
    expect(s).toHaveLength(2);
    expect(s[1].lines).toEqual(['Porque Deus amou o mundo']);
    expect(s[1].footer).toBe('João 3:3 (T)');
    expect(s[1].label).toBe('3:3');
  });
  it('segunda versión en el mismo slide', () => {
    const es: BibleData = { ...mini, abbr: 'ES', lang: 'es' };
    const s = versesToSlides(mini, { book: JOHN, chapter: 3, from: 3 }, { second: es });
    expect(s[0].lines).toHaveLength(2);
    expect(s[0].footer).toBe('João 3:3 (T / ES)');
  });
  it('un versículo largo va entero en un solo slide', () => {
    const long = 'palabra '.repeat(80).trim();
    const big: BibleData = { ...mini, books: mini.books.map((bk, i) => (i === JOHN - 1 ? bk.map((ch, c) => (c === 2 ? [long, ...ch.slice(1)] : ch)) : bk)) };
    const s = versesToSlides(big, { book: JOHN, chapter: 3, from: 1 });
    expect(s).toHaveLength(1);
    expect(s[0].lines).toEqual([long]);
  });
  it('versículo largo se parte en el espacio antes de maxChars', () => {
    const parts = splitText('palabra '.repeat(60).trim(), 220);
    expect(parts.length).toBe(3);
    for (const p of parts) expect(p.length).toBeLessThanOrEqual(220);
    expect(parts.join(' ')).toBe('palabra '.repeat(60).trim());
  });
  it('formatRef en español', () => {
    expect(formatRef({ book: JOHN, chapter: 3, from: 16, to: 18 }, 'es')).toBe('Juan 3:16-18');
  });
});

describe('importadores de Biblia', () => {
  it('Zefania', () => {
    const b = parseZefania('<XMLBIBLE biblename="Mi Biblia"><BIBLEBOOK bnumber="43"><CHAPTER cnumber="3"><VERS vnumber="16">Porque <STYLE>de tal</STYLE> manera</VERS></CHAPTER></BIBLEBOOK></XMLBIBLE>', 'es');
    expect(b.name).toBe('Mi Biblia');
    expect(b.books[42][2][15]).toBe('Porque de tal manera');
  });
  it('OpenSong', () => {
    const b = parseOpenSong('<bible><b n="Genesis"><c n="1"><v n="1">No princípio</v></c></b></bible>', 'Minha', 'pt');
    expect(b.books[0][0][0]).toBe('No princípio');
  });
});
