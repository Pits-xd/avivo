import { describe, it, expect } from 'vitest';
import { organizeSong, headerKind } from '../src/shared/songStructure';
import type { Song } from '../src/shared/types';

const song = (n: number, order: number[], first: Record<number, string> = {}): Song => ({
  id: 's', title: 'T', updatedAt: 0,
  sections: Array.from({ length: n }, (_, i) => ({ id: `v${i + 1}`, kind: 'verse' as const, label: `Estrofa ${i + 1}`, lines: [...(first[i + 1] ? [first[i + 1]] : []), `linea ${i + 1}a`, `linea ${i + 1}b`] })),
  order: order.map(i => `v${i}`),
});
const labels = (s: Song | null) => s!.sections.map(x => x.label);

describe('organizar secciones', () => {
  it('himno: la que se repite es el Coro y las demás Estrofa 1, 2, 3…', () => {
    const s = organizeSong(song(5, [1, 2, 3, 2, 4, 2, 5, 2]));
    expect(labels(s)).toEqual(['Estrofa 1', 'Coro', 'Estrofa 2', 'Estrofa 3', 'Estrofa 4']);
    expect(s!.order).toEqual(['v1', 'v2', 'v3', 'v2', 'v4', 'v2', 'v5', 'v2']);
  });
  it('coro de dos slides que van juntos', () => {
    expect(labels(organizeSong(song(6, [1, 2, 3, 4, 2, 3, 5, 6, 2, 3])))).toEqual(['Estrofa 1', 'Coro', 'Coro', 'Estrofa 2', 'Estrofa 3', 'Estrofa 4']);
  });
  it('pré-coro: se repite y siempre va justo antes del coro', () => {
    expect(labels(organizeSong(song(5, [1, 2, 3, 4, 2, 3, 5, 3, 3])))).toEqual(['Estrofa 1', 'Pre-coro', 'Coro', 'Estrofa 2', 'Estrofa 3']);
  });
  it('segundo grupo repetido: Coro 2', () => {
    expect(labels(organizeSong(song(4, [1, 2, 3, 1, 4, 2, 2])))).toEqual(['Coro 2', 'Coro', 'Estrofa 1', 'Estrofa 2']);
  });
  it('rótulos escritos en la letra mandan y se quitan', () => {
    const s = organizeSong(song(3, [1, 2, 3], { 2: 'CORO( 4X)', 3: 'Ponte' }))!;
    expect(labels(s)).toEqual(['Estrofa 1', 'Coro', 'Puente']);
    expect(s.sections[1].lines).toEqual(['linea 2a', 'linea 2b']);
  });
  it('sin repeticiones ni rótulos no cambia', () => {
    expect(organizeSong(song(4, [1, 2, 3, 4]))).toBeNull();
  });
  it('no confunde letra con rótulo', () => {
    expect(headerKind('COROADO COM PODER')).toBeNull();
    expect(headerKind('Coroamos a Ti, ó Rei Jesus')).toBeNull();
    expect(headerKind('[Coro 2]')).toEqual({ kind: 'chorus', n: 2 });
    expect(headerKind('Pré-coro:')).toEqual({ kind: 'prechorus' });
  });
});
