import { describe, it, expect, afterEach } from 'vitest';
import { songToSlides, setSongLookup } from '../src/shared/slides';
import type { Song } from '../src/shared/types';

const mk = (id: string, parts: string[]): Song => ({
  id, title: id, updatedAt: 0, order: [],
  sections: parts.map((p, i) => ({ id: `v${i + 1}`, kind: 'verse', label: `Estrofa ${i + 1}`, lines: [p] })),
});

describe('marcas en la canción', () => {
  afterEach(() => setSongLookup(null));
  it('el fondo queda en el primer slide de la parte marcada', () => {
    const s = { ...mk('a', ['uno', 'dos', 'tres']), cues: [{ at: 1, bg: { type: 'generated' as const, value: 'aurora' } }] };
    const sl = songToSlides(s);
    expect(sl.map(x => x.bg?.value)).toEqual([undefined, 'aurora', undefined]);
  });
  it('otra canción entra entera en su lugar (y al final)', () => {
    const b = mk('b', ['B1', 'B2']);
    const c = mk('c', ['C1']);
    setSongLookup(id => ({ b, c } as Record<string, Song>)[id]);
    const s = { ...mk('a', ['uno', 'dos']), cues: [{ at: 1, songId: 'b' }, { at: 2, songId: 'c' }] };
    expect(songToSlides(s).map(x => x.lines[0])).toEqual(['uno', 'B1', 'B2', 'dos', 'C1']);
    expect(songToSlides(s)[1].label).toBe('♪ Estrofa 1');
  });
  it('sin la otra canción (o sin buscador) no rompe', () => {
    const s = { ...mk('a', ['uno']), cues: [{ at: 0, songId: 'zz' }] };
    expect(songToSlides(s).map(x => x.lines[0])).toEqual(['uno']);
  });
});
