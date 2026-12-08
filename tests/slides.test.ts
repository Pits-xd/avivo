import { describe, it, expect } from 'vitest';
import { stripChords, chordsAbove } from '../src/shared/chordpro';
import { songToSlides, labelFor, splitLines } from '../src/shared/slides';
import type { Song } from '../src/shared/types';

const mk = (sections: Song['sections'], order: string[] = []): Song =>
  ({ id: 's', title: 'T', sections, order, updatedAt: 0 });

describe('chordpro', () => {
  it('quita acordes', () => {
    expect(stripChords('[G]Santo [D/F#]es')).toBe('Santo es');
  });
  it('acordes arriba alineados', () => {
    const r = chordsAbove('[G]Santo [D]es');
    expect(r.text).toBe('Santo es');
    expect(r.chords).toBe('G     D');
  });
});

describe('songToSlides', () => {
  const v1 = { id: 'v1', kind: 'verse' as const, label: 'Estrofa 1', lines: ['a', 'b'] };
  const c = { id: 'c', kind: 'chorus' as const, label: 'Coro', lines: ['[G]x', 'y'] };
  const v2 = { id: 'v2', kind: 'verse' as const, label: 'Estrofa 2', lines: ['e', 'f'] };

  it('el orden repite el coro', () => {
    const s = songToSlides(mk([v1, c, v2], ['v1', 'c', 'v2', 'c']));
    expect(s.map(x => x.label)).toEqual(['Estrofa 1', 'Coro', 'Estrofa 2', 'Coro']);
  });

  it('sin orden usa el orden natural', () => {
    expect(songToSlides(mk([v1, c])).length).toBe(2);
  });

  it('long section splits: 6 líneas con max 4 → 3 + 3', () => {
    const long = { id: 'v', kind: 'verse' as const, label: 'Estrofa 1', lines: ['1', '2', '3', '4', '5', '6'] };
    const s = songToSlides(mk([long]), 4);
    expect(s.map(x => x.lines.length)).toEqual([3, 3]);
  });

  it('crlf and trailing blanks: nunca hay diapositiva vacía', () => {
    const odd = { id: 'v', kind: 'verse' as const, label: 'Estrofa 1', lines: ['', 'a\r', '  ', 'b', ''] };
    const empty = { id: 'e', kind: 'verse' as const, label: 'Estrofa 2', lines: ['', ''] };
    const s = songToSlides(mk([odd, empty]));
    expect(s).toHaveLength(1);
    expect(s[0].lines).toEqual(['a', 'b']);
  });

  it('guarda chordLines para escenario y quita acordes en lines', () => {
    const s = songToSlides(mk([c]));
    expect(s[0].lines).toEqual(['x', 'y']);
    expect(s[0].chordLines).toEqual(['[G]x', 'y']);
  });

  it('ids de orden inexistentes se ignoran', () => {
    expect(songToSlides(mk([v1], ['zz', 'v1'])).length).toBe(1);
  });
});

describe('helpers', () => {
  it('labelFor', () => {
    expect(labelFor('verse', 2)).toBe('Estrofa 2');
    expect(labelFor('chorus', 1)).toBe('Coro');
    expect(labelFor('bridge', 1)).toBe('Puente');
    expect(labelFor('prechorus', 1)).toBe('Pre-coro');
    expect(labelFor('ending', 1)).toBe('Final');
  });
  it('splitLines reparte parejo', () => {
    expect(splitLines(['1', '2', '3', '4', '5'], 4).map(x => x.length)).toEqual([3, 2]);
    expect(splitLines(['1', '2', '3', '4', '5', '6', '7', '8', '9'], 4).map(x => x.length)).toEqual([3, 3, 3]);
  });
});
