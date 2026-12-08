import { describe, it, expect } from 'vitest';
import { resolveGoto, movePending, clampRows, editSongSlide } from '../src/shared/presentBar';
import { songToSlides, frameSlides } from '../src/shared/slides';
import { matchLabelIndex } from '../src/shared/live';
import type { LiveItem, Song } from '../src/shared/types';

const song: Song = {
  id: 's', title: 'Canto', updatedAt: 0, order: ['v1', 'c', 'v2', 'c', 'p'],
  sections: [
    { id: 'v1', kind: 'verse', label: 'Estrofa 1', lines: ['[G]uno', 'dos'] },
    { id: 'v2', kind: 'verse', label: 'Estrofa 2', lines: ['tres', 'cuatro'] },
    { id: 'c', kind: 'chorus', label: 'Coro', lines: ['coro a', 'coro b'] },
    { id: 'p', kind: 'bridge', label: 'Puente', lines: ['puente'] },
  ],
};
const item: LiveItem = { kind: 'song', title: song.title, refId: 's', slides: frameSlides(song.title, songToSlides(song)) };
// 0 título, 1 Estrofa 1, 2 Coro, 3 Estrofa 2, 4 Coro, 5 Puente, 6 vacío

describe('resolveGoto', () => {
  it('número = número visible (con título 0 = título)', () => {
    expect(resolveGoto(item, '3', 0)).toBe(3);
    expect(resolveGoto(item, '0', 2)).toBe(0);
    expect(resolveGoto(item, '99', 0)).toBe(-1);
  });
  it('sin título el número empieza en 1', () => {
    const plain: LiveItem = { kind: 'text', title: 't', slides: [{ label: 'Texto 1', lines: ['a'] }, { label: 'Texto 2', lines: ['b'] }] };
    expect(resolveGoto(plain, '1', 0)).toBe(0);
    expect(resolveGoto(plain, '2', 0)).toBe(1);
    expect(resolveGoto(plain, '0', 0)).toBe(-1);
  });
  it('C salta al próximo coro y da la vuelta', () => {
    expect(resolveGoto(item, 'c', 1)).toBe(2);
    expect(resolveGoto(item, 'C', 2)).toBe(4);
    expect(resolveGoto(item, 'c', 4)).toBe(2);
  });
  it('V/E = estrofa, P = puente, V2 = estrofa 2', () => {
    expect(resolveGoto(item, 'v', 1)).toBe(3);
    expect(resolveGoto(item, 'e', 3)).toBe(1);
    expect(resolveGoto(item, 'p', 0)).toBe(5);
    expect(resolveGoto(item, 'v2', 0)).toBe(3);
  });
  it('inválidos dan -1', () => {
    expect(resolveGoto(item, '', 0)).toBe(-1);
    expect(resolveGoto(item, 'zz', 0)).toBe(-1);
    expect(resolveGoto(null, 'c', 0)).toBe(-1);
  });
});

describe('matchLabelIndex', () => {
  it('sin from se comporta como gotoLabel: primero exacto, luego prefijo', () => {
    expect(matchLabelIndex(item.slides, 'Coro')).toBe(2);
    expect(matchLabelIndex(item.slides, 'estrofa')).toBe(1);
    expect(matchLabelIndex(item.slides, 'nada')).toBe(-1);
  });
});

describe('movePending / clampRows', () => {
  it('mueve desde el slide al aire y no pasa los extremos', () => {
    expect(movePending(7, 2, null, 1)).toBe(3);
    expect(movePending(7, 2, 5, -1)).toBe(4);
    expect(movePending(7, 0, null, -1)).toBe(0);
    expect(movePending(7, 6, 6, 1)).toBe(6);
  });
  it('filas entre 1 y 4', () => {
    expect(clampRows('3')).toBe(3);
    expect(clampRows(9)).toBe(4);
    expect(clampRows(0)).toBe(1);
    expect(clampRows('x')).toBe(1);
    expect(clampRows(null)).toBe(1);
  });
});

describe('editSongSlide', () => {
  it('cambia solo ese slide y conserva acordes de líneas intactas', () => {
    const s = editSongSlide(song, 0, ['uno', 'DOS nuevo'])!;
    expect(s.sections[0].lines).toEqual(['[G]uno', 'DOS nuevo']);
    expect(s.sections[1].lines).toEqual(['tres', 'cuatro']);
  });
  it('un slide del coro repetido edita la sección', () => {
    const s = editSongSlide(song, 3, ['coro A', 'coro b'])!; // 0 e1, 1 coro, 2 e2, 3 coro (2ª vez)
    expect(s.sections[2].lines).toEqual(['coro A', 'coro b']);
  });
  it('slide inexistente = null; el resultado se reproyecta bien', () => {
    expect(editSongSlide(song, 99, ['x'])).toBeNull();
    const s = editSongSlide(song, 4, ['otro puente'])!;
    expect(songToSlides(s).at(-1)!.lines).toEqual(['otro puente']);
  });
});
