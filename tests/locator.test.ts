import { describe, it, expect } from 'vitest';
import { emptyLoc, locKey, bookMatches, bookCandidates, type Loc } from '../src/shared/bible/locator';
import { searchSongs, highlightParts } from '../src/shared/songSearch';
import type { Song } from '../src/shared/types';

const ctx = { chapters: (b: number) => (b === 43 ? 21 : b === 19 ? 150 : 10), verses: (_b: number, c: number) => (c === 3 ? 36 : 20) };
function typeAll(s: string, start: Loc = emptyLoc(), lang = 'pt') {
  let loc = start; let done = null as null | { book: number; chapter: number; from: number };
  for (const k of s.split('')) { const r = locKey(loc, k === '⏎' ? 'Enter' : k === '⇥' ? 'Tab' : k, { ...ctx, lang }); loc = r.loc; if (r.done) done = r.done; }
  return { loc, done };
}

describe('localizador de la Biblia (estilo Holyrics)', () => {
  it('lista libros que empiezan con lo escrito (nombres y abreviaturas)', () => {
    const m = bookMatches('jo', 'pt').map(x => x.label);
    expect(m).toContain('João');
    expect(m).toContain('Josué');
    expect(m).toContain('Jonas');
  });
  it('"joa" elige João solo y pasa a capítulo', () => {
    const { loc } = typeAll('joa');
    expect(loc.stage).toBe('chapter');
    expect(loc.book).toBe(43);
  });
  it('"jo3" usa la abreviatura (João) y sigue con el capítulo', () => {
    const { loc } = typeAll('jo3');
    expect(loc.book).toBe(43);
    expect(loc.chapter).toBe('3');
  });
  it('capítulo 3 en un libro de 21 pasa solo a versículo; 16 en 36 versos termina', () => {
    const { done } = typeAll('joa316');
    expect(done).toEqual({ book: 43, chapter: 3, from: 16 });
  });
  it('espacio pasa de capítulo a versículo y Enter termina', () => {
    const { done } = typeAll('sl 23 1⏎');
    expect(done).toEqual({ book: 19, chapter: 23, from: 1 });
  });
  it('Enter confirma un capítulo corto (Salmos 14 de 150) y pide el versículo', () => {
    const r1 = typeAll('salmos 14⏎');
    expect(r1.done).toBeNull();
    expect(r1.loc.stage).toBe('verse');
    expect(r1.loc.chapter).toBe('14');
    expect(typeAll('salmos 14⏎3⏎').done).toEqual({ book: 19, chapter: 14, from: 3 });
  });
  it('Enter dos veces: capítulo y versículo 1', () => {
    expect(typeAll('salmos 2⏎⏎').done).toEqual({ book: 19, chapter: 2, from: 1 });
  });
  it('1co funciona con número al inicio', () => {
    const { loc } = typeAll('1co');
    expect(loc.book).toBe(46);
  });
  it('Backspace vuelve atrás', () => {
    let { loc } = typeAll('joa3');
    loc = locKey(loc, 'Backspace', ctx).loc;
    expect(loc.stage).toBe('chapter');
    expect(loc.chapter).toBe('');
    loc = locKey(loc, 'Backspace', ctx).loc;
    expect(loc.stage).toBe('book');
  });
  it('Escape cancela', () => {
    const r = locKey(typeAll('jo').loc, 'Escape', ctx);
    expect(r.cancel).toBe(true);
  });
});

describe('libro ambiguo: candidato por defecto y Tab', () => {
  it('pt "jo" → João primero (abreviatura exacta), no Josué ni Jó', () => {
    const c = bookCandidates('jo', 'pt').map(x => x.label);
    expect(c[0]).toBe('João');
    expect(c).toContain('Josué');
  });
  it('es "jn" y "juan" → Juan', () => {
    expect(bookCandidates('jn', 'es')[0]).toEqual({ n: 43, label: 'Juan' });
    expect(typeAll('juan', emptyLoc(), 'es').loc.book).toBe(43);
  });
  it('prefijo ambiguo sin exacto: gana el evangelio ("ma" → Mateus, no Malaquias)', () => {
    expect(bookCandidates('ma', 'pt')[0].label).toBe('Mateus');
    const { loc } = typeAll('ma3');
    expect(loc.book).toBe(40);
    expect(loc.chapter).toBe('3');
  });
  it('"j" → João por ser evangelio; en es "ju" → Juan', () => {
    expect(bookCandidates('j', 'pt')[0].label).toBe('João');
    expect(bookCandidates('ju', 'es')[0].label).toBe('Juan');
  });
  it('sin repetir libros', () => {
    const c = bookCandidates('jo', 'pt').map(x => x.n);
    expect(new Set(c).size).toBe(c.length);
  });
  it('Tab cambia el candidato y el número confirma el elegido', () => {
    const second = bookCandidates('ma', 'pt')[1];
    const { loc } = typeAll('ma⇥7');
    expect(loc.book).toBe(second.n);
    expect(loc.chapter).toBe('7');
  });
  it('Shift+Tab da la vuelta hacia atrás; Tab sin candidatos no hace nada', () => {
    const n = bookCandidates('ma', 'pt').length;
    const r = locKey(typeAll('ma').loc, 'Shift+Tab', ctx);
    expect(r.loc.sel).toBe(n - 1);
    const none = locKey({ ...emptyLoc(), text: 'zzz' }, 'Tab', ctx);
    expect(none.loc.sel).toBe(0);
  });
  it('espacio y Enter también confirman el libro elegido', () => {
    expect(typeAll('ma ').loc.stage).toBe('chapter');
    expect(typeAll('ma⏎').loc.book).toBe(40);
  });
  it('escribir otra letra reinicia la elección', () => {
    expect(typeAll('ma⇥r').loc.sel).toBe(0);
  });
  it('sin candidatos no avanza (el cuadro muestra "Nenhum resultado")', () => {
    const { loc } = typeAll('zzz3');
    expect(loc.stage).toBe('book');
    expect(bookCandidates('zzz', 'pt')).toEqual([]);
  });
});

describe('máquina de estados del cuadro', () => {
  it('"jo 3 16" + Enter: completa en versículo 16 (selecciona, no proyecta aparte)', () => {
    const { done } = typeAll('jo 3 16⏎');
    expect(done).toEqual({ book: 43, chapter: 3, from: 16 });
  });
  it('"jo 3 1⏎" cierra con versículo 1 y vuelve a estado vacío', () => {
    const r = typeAll('jo 3 1⏎');
    expect(r.done).toEqual({ book: 43, chapter: 3, from: 1 });
    expect(r.loc).toEqual(emptyLoc());
  });
  it('":" y "." también pasan a versículo', () => {
    expect(typeAll('jo:').loc.stage).toBe('chapter');
    const a = typeAll('jo 2.5⏎');
    expect(a.done).toEqual({ book: 43, chapter: 2, from: 5 });
    const b = typeAll('sl 8:2⏎');
    expect(b.done).toEqual({ book: 19, chapter: 8, from: 2 });
  });
  it('capítulo fuera de rango se ignora', () => {
    const { loc } = typeAll('jo 25');
    expect(loc.chapter).toBe('2');
  });
});

const song = (id: string, title: string, lines: string[], author?: string): Song => ({
  id, title, author, sections: [{ id: 's', kind: 'verse', label: 'Estrofa', lines }], order: [], updatedAt: 0,
} as Song);

describe('búsqueda instantánea de canciones', () => {
  const songs = [
    song('1', 'Eu Louvarei', ['Aleluia ao Senhor']),
    song('2', 'Grande é o Senhor', ['Poderoso é o seu nome'], 'Ministério Ágape'),
    song('3', 'Santo', ['Louvarei teu nome para sempre']),
  ];
  it('ignora acentos y mayúsculas, en título y autor', () => {
    expect(searchSongs(songs, 'AGAPE').map(h => h.song.id)).toEqual(['2']);
    expect(searchSongs(songs, 'ministerio').map(h => h.song.id)).toEqual(['2']);
    expect(searchSongs(songs, 'grande é').map(h => h.song.id)).toEqual(['2']);
  });
  it('por defecto NO busca en la letra; con la opción sí, título primero', () => {
    expect(searchSongs(songs, 'louvarei').map(h => h.song.id)).toEqual(['1']);
    const hits = searchSongs(songs, 'louvarei', { lyrics: true });
    expect(hits.map(h => h.song.id)).toEqual(['1', '3']);
    expect(hits[1].line).toBe('Louvarei teu nome para sempre');
    expect(hits[0].line).toBeUndefined();
  });
  it('varias palabras: todas deben aparecer', () => {
    expect(searchSongs(songs, 'senhor grande').map(h => h.song.id)).toEqual(['2']);
    expect(searchSongs(songs, 'senhor xyz')).toEqual([]);
  });
  it('ordena: título exacto, empieza igual, frase, palabras sueltas, autor', () => {
    const lib = [
      song('a', 'Em Teus Braços, Santo', ['x']),
      song('b', 'Santo, Santo, Santo é o Senhor', ['x']),
      song('c', 'Ele é Santo', ['x'], 'Banda'),
      song('d', 'Santo', ['x']),
      song('e', 'Louvor', ['x'], 'Ministério Santo Lugar'),
      song('f', 'Santíssimo', ['x']),
    ];
    expect(searchSongs(lib, 'santo').map(h => h.song.id)).toEqual(['d', 'b', 'c', 'a', 'e', 'f']);
    // Frase al comienzo gana a palabras sueltas en otro orden.
    const lib2 = [song('1', 'Senhor Tu És Grande', ['x']), song('2', 'Grande é o Senhor', ['x'])];
    expect(searchSongs(lib2, 'grande e o').map(h => h.song.id)).toEqual(['2', '1']);
    expect(searchSongs(lib2, 'grande senhor').map(h => h.song.id)).toEqual(['1', '2']);
  });
  it('el número de himnario al comienzo no estorba y también sirve para buscar', () => {
    const lib = [song('1', 'O Grande Amor', ['x']), song('2', '076. Grandes Coisas', ['x']), song('3', '344. Fogo Santo', ['x'])];
    expect(searchSongs(lib, 'grande').map(h => h.song.id)).toEqual(['2', '1']);
    expect(searchSongs(lib, '344').map(h => h.song.id)).toEqual(['3']);
    expect(searchSongs(lib, 'grandes coisas').map(h => h.song.id)).toEqual(['2']);
  });
  it('acepta un error de tipeo en palabras de 4+ letras (después de lo exacto)', () => {
    const lib = [song('1', 'Aleluia', ['x']), song('2', 'Oceanos', ['x'])];
    expect(searchSongs(lib, 'oceamos').map(h => h.song.id)).toEqual(['2']);
    expect(searchSongs(lib, 'alelui').map(h => h.song.id)).toEqual(['1']);
    expect(searchSongs(lib, 'xyz')).toEqual([]);
  });
  it('el uso (culto, recientes) sube lo que se canta; el título exacto sigue primero', () => {
    const lib = [song('1', 'Deus de Promessas', ['x']), song('2', 'Deus Forte', ['x']), song('3', 'Meu Deus', ['x'])];
    const boost = (s: Song) => (s.id === '2' ? 150 : s.id === '3' ? 200 : 0);
    expect(searchSongs(lib, 'deus', { boost }).map(h => h.song.id)).toEqual(['2', '3', '1']);
    expect(searchSongs([...lib, song('4', 'Deus', ['x'])], 'deus', { boost }).map(h => h.song.id)[0]).toBe('4');
  });
  it('en la letra: la frase seguida y el coro van primero', () => {
    const lib = [
      song('1', 'Um', ['tu es fiel senhor', 'sempre']),
      { ...song('2', 'Dois', ['nada']), sections: [{ id: 'c', kind: 'chorus', label: 'Coro', lines: ['Senhor, tu és fiel'] }] } as Song,
    ];
    const hits = searchSongs(lib, 'senhor tu es fiel', { lyrics: true });
    expect(hits.map(h => h.song.id)).toEqual(['2', '1']);
    expect(hits[0].line).toBe('Senhor, tu és fiel');
  });
  it('consulta vacía devuelve todo', () => {
    expect(searchSongs(songs, '  ').length).toBe(3);
  });
  it('resalta lo encontrado conservando el texto original (acentos incluidos)', () => {
    const p = highlightParts('Grande é o Senhor', 'e o');
    expect(p.map(x => x.text).join('')).toBe('Grande é o Senhor');
    expect(p.filter(x => x.hit).map(x => x.text).join('|')).toContain('é');
    expect(highlightParts('Ágape', 'agap')).toEqual([{ text: 'Ágap', hit: true }, { text: 'e', hit: false }]);
    expect(highlightParts('Nada', '')).toEqual([{ text: 'Nada', hit: false }]);
  });
});
