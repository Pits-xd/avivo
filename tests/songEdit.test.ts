import { describe, it, expect } from 'vitest';
import {
  draftSong, insertHeader, joinNext, moveItem, nextLabel, paragraphRanges, remapOrder, removeAt,
  sectionsToText, slidesWithSection, splitAt, textSlides,
} from '../src/shared/songEdit';

const TXT = '[Estrofa 1]\nuno\ndos\n\n[Coro]\ncoro a\ncoro b\n\n[Estrofa 2]\ntres\ncuatro';

describe('songEdit', () => {
  it('paragraphRanges da posiciones', () => {
    const p = paragraphRanges('a\nb\n\n\nc');
    expect(p.map(x => x.lines)).toEqual([['a', 'b'], ['c']]);
    expect('a\nb\n\n\nc'.slice(p[1].start, p[1].end)).toBe('c');
  });

  it('draftSong: secciones, orden natural y repetidos', () => {
    const d = draftSong('T', TXT + '\n\n[Coro]\ncoro a\ncoro b', null);
    expect(d.song.sections.map(s => s.label)).toEqual(['Estrofa 1', 'Coro', 'Estrofa 2']);
    expect(d.natural).toEqual([0, 1, 2, 1]);
    expect(d.blocks[3].start).toBe(TXT.length + 2);
  });

  it('draftSong con orden explícito', () => {
    const d = draftSong('T', TXT, [1, 0, 1]);
    expect(d.song.order).toEqual([d.song.sections[1].id, d.song.sections[0].id, d.song.sections[1].id]);
    expect(slidesWithSection(d.song).map(s => s.section)).toEqual([1, 0, 1]);
  });

  it('sectionsToText ida y vuelta', () => {
    const d = draftSong('T', TXT, null);
    expect(sectionsToText(d.song)).toBe(TXT);
  });

  it('insertHeader numera y separa', () => {
    expect(nextLabel(TXT, 'verse')).toBe('Estrofa 3');
    expect(nextLabel(TXT, 'chorus')).toBe('Coro 2');
    expect(nextLabel('', 'bridge')).toBe('Puente');
    const e = insertHeader('hola', 4, 'chorus');
    expect(e.text).toBe('hola\n\n[Coro]\n');
    expect(e.cursor).toBe(e.text.length);
    expect(insertHeader('', 0, 'verse').text).toBe('[Estrofa 1]\n');
  });

  it('splitAt y joinNext', () => {
    const s = splitAt('uno\ndos\ntres', 7);
    expect(s.text).toBe('uno\ndos\n\ntres');
    expect(splitAt('uno', 3).text).toBe('uno');
    expect(joinNext('uno\ndos\n\ntres', 1).text).toBe('uno\ndos\ntres');
    expect(joinNext('a\n\n[Coro]\nb', 0).text).toBe('a\nb');
    expect(joinNext('solo', 0).text).toBe('solo');
  });

  it('moveItem y removeAt', () => {
    expect(moveItem([1, 2, 3], 0, 2)).toEqual([2, 3, 1]);
    expect(moveItem([1, 2, 3], 5, 0)).toEqual([1, 2, 3]);
    expect(removeAt([1, 2, 3], 1)).toEqual([1, 3]);
  });

  it('remapOrder: inserta sección al inicio y conserva el orden', () => {
    expect(remapOrder(['a', 'b', 'c'], ['n', 'a', 'b', 'c'], [0, 1, 1, 2])).toEqual([0, 1, 2, 2, 3]);
  });

  it('remapOrder: sección nueva se agrega y la borrada sale', () => {
    // nueva al final de la mitad: aparece en el orden
    expect(remapOrder(['a', 'b'], ['a', 'x', 'b'], [0, 1])).toEqual([0, 1, 2]);
    // borrar la del medio
    expect(remapOrder(['a', 'b', 'c'], ['a', 'c'], [0, 1, 2, 1])).toEqual([0, 1]);
    // editar texto de una sección (mismo largo) no cambia nada
    expect(remapOrder(['a', 'b'], ['a', 'b2'], [1, 0, 1])).toEqual([1, 0, 1]);
  });

  it('textSlides: un párrafo = una diapositiva', () => {
    const s = textSlides('uno\ndos\n\ntres');
    expect(s.map(x => x.slide.lines)).toEqual([['uno', 'dos'], ['tres']]);
    expect(s[1].slide.label).toBe('Texto 2');
  });
});
