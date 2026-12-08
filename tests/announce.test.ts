import { describe, it, expect } from 'vitest';
import { initialState, reduce } from '../src/shared/live';
import { shuffled, annTick } from '../src/shared/announce';
import type { LiveItem, LiveState } from '../src/shared/types';

const ann = (t: string): LiveItem => ({ kind: 'announcement', title: t, slides: [{ label: t, lines: [t] }] });
const items = ['a', 'b', 'c', 'd'].map(ann);
const titles = (s: LiveState) => s.announcements.items.map(i => i.title);

describe('anuncios: aleatorio y repetir', () => {
  it('shuffled es una permutación y es repetible con la misma semilla', () => {
    const a = shuffled([1, 2, 3, 4, 5, 6, 7, 8], 42);
    expect([...a].sort()).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    expect(shuffled([1, 2, 3, 4, 5, 6, 7, 8], 42)).toEqual(a);
    expect(shuffled([1, 2, 3, 4, 5, 6, 7, 8], 43)).not.toEqual(a);
  });

  it('shuffled no deja primero al que se pidió evitar', () => {
    for (let seed = 0; seed < 50; seed++) expect(shuffled(['x', 'y', 'z'], seed, 'x')[0]).not.toBe('x');
  });

  it('start sin opciones conserva el comportamiento de siempre (en orden, repite, automático)', () => {
    const s = reduce(initialState(), { t: 'announcements', action: 'start', items, intervalMs: 7000 }, 1);
    expect(s.announcements.running).toBe(true);
    expect(titles(s)).toEqual(['a', 'b', 'c', 'd']);
    expect(s.announcements.repeat).toBe(true);
    expect(s.announcements.auto).toBe(true);
    expect(s.announcements.intervalMs).toBe(7000);
  });

  it('con repetir da la vuelta al llegar al último', () => {
    let s = reduce(initialState(), { t: 'announcements', action: 'start', items, repeat: true }, 1);
    for (let i = 0; i < 3; i++) s = reduce(s, { t: 'announcements', action: 'tick' }, 2);
    expect(s.announcements.pos).toBe(3);
    s = reduce(s, { t: 'announcements', action: 'tick' }, 3);
    expect(s.announcements.pos).toBe(0);
    expect(s.announcements.running).toBe(true);
  });

  it('sin repetir se detiene al terminar el último', () => {
    let s = reduce(initialState(), { t: 'announcements', action: 'start', items, repeat: false }, 1);
    for (let i = 0; i < 3; i++) s = reduce(s, { t: 'announcements', action: 'tick' }, 2);
    expect(s.announcements.running).toBe(true);
    s = reduce(s, { t: 'announcements', action: 'tick' }, 3);
    expect(s.announcements.running).toBe(false);
  });

  it('aleatorio mezcla al empezar sin perder ni repetir anuncios', () => {
    const s = reduce(initialState(), { t: 'announcements', action: 'start', items, random: true }, 12345);
    expect([...titles(s)].sort()).toEqual(['a', 'b', 'c', 'd']);
    expect(s.announcements.random).toBe(true);
  });

  it('aleatorio + repetir: al dar la vuelta se mezcla de nuevo y no repite el último visto', () => {
    for (let seed = 1; seed <= 30; seed++) {
      let a = reduce(initialState(), { t: 'announcements', action: 'start', items, random: true, repeat: true }, seed).announcements;
      for (let i = 0; i < 3; i++) a = annTick(a, seed + 100);
      const last = a.items[a.pos];
      a = annTick(a, seed + 200);
      expect(a.pos).toBe(0);
      expect([...a.items.map(i => i.title)].sort()).toEqual(['a', 'b', 'c', 'd']);
      expect(a.items[0]).not.toBe(last);
    }
  });

  it('modo manual: → y ← mueven los anuncios sin tocar la presentación', () => {
    let s = reduce(initialState(), { t: 'announcements', action: 'start', items, auto: false, repeat: false }, 1);
    s = reduce(s, { t: 'next' }, 2);
    expect(s.announcements.pos).toBe(1);
    s = reduce(s, { t: 'prev' }, 3);
    expect(s.announcements.pos).toBe(0);
    s = reduce(s, { t: 'prev' }, 4);
    expect(s.announcements.pos).toBe(0); // sin repetir no da la vuelta hacia atrás
    for (let i = 0; i < 4; i++) s = reduce(s, { t: 'next' }, 5);
    expect(s.announcements.running).toBe(false); // pasó el último
  });

  it('mandar algo al vivo pausa el bucle (como antes)', () => {
    let s = reduce(initialState(), { t: 'announcements', action: 'start', items }, 1);
    s = reduce(s, { t: 'show', item: ann('x') }, 2);
    expect(s.announcements.running).toBe(false);
  });
});

describe('mensaje en pantalla', () => {
  it('guarda modo y destinos; sin ellos es la alerta de siempre', () => {
    let s = reduce(initialState(), { t: 'message', text: 'hola', durationMs: 1000 }, 100);
    expect(s.message).toEqual({ text: 'hola', until: 1100 });
    s = reduce(s, { t: 'message', text: 'chao', mode: 'full', targets: ['stage'] }, 200);
    expect(s.message).toEqual({ text: 'chao', until: null, mode: 'full', targets: ['stage'] });
    s = reduce(s, { t: 'message', text: null }, 300);
    expect(s.message).toBeNull();
  });

  it('timerScreen guarda qué sigue al llegar a cero y se puede cambiar corriendo', () => {
    let s = reduce(initialState(), { t: 'timerScreen', on: true, label: 'Culto', then: { kind: 'logo' } }, 1);
    expect(s.timer.then).toEqual({ kind: 'logo' });
    s = reduce(s, { t: 'timerScreen', on: true, then: { kind: 'item', index: 2 } }, 2);
    expect(s.timer.then).toEqual({ kind: 'item', index: 2 });
    expect(s.timer.label).toBe('Culto');
  });
});
