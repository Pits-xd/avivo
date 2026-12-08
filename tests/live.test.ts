import { describe, it, expect } from 'vitest';
import { initialState, reduce, timerElapsed } from '../src/shared/live';
import type { LiveItem } from '../src/shared/types';

const song: LiveItem = {
  kind: 'song', title: 'Santo',
  slides: [
    { label: 'Estrofa 1', lines: ['a'] },
    { label: 'Coro', lines: ['b'] },
    { label: 'Estrofa 2', lines: ['c'] },
  ],
};

describe('reduce', () => {
  it('next/prev se quedan en los bordes', () => {
    let s = reduce(initialState(), { t: 'show', item: song }, 0);
    s = reduce(s, { t: 'prev' }, 0);
    expect(s.index).toBe(0);
    s = reduce(s, { t: 'goto', index: 2 }, 0);
    s = reduce(s, { t: 'next' }, 0);
    expect(s.index).toBe(2);
  });

  it('show pone index 0 y modo normal', () => {
    let s = reduce(initialState(), { t: 'mode', mode: 'black' }, 0);
    s = reduce(s, { t: 'show', item: song }, 0);
    expect(s.index).toBe(0);
    expect(s.mode).toBe('normal');
  });

  it('gotoLabel C va al coro; si no existe no cambia', () => {
    let s = reduce(initialState(), { t: 'show', item: song }, 0);
    s = reduce(s, { t: 'gotoLabel', label: 'C' }, 0);
    expect(s.index).toBe(1);
    s = reduce(s, { t: 'gotoLabel', label: 'Puente' }, 0);
    expect(s.index).toBe(1);
  });

  it('goto fuera de rango se limita', () => {
    let s = reduce(initialState(), { t: 'show', item: song }, 0);
    s = reduce(s, { t: 'goto', index: 99 }, 0);
    expect(s.index).toBe(2);
    s = reduce(s, { t: 'goto', index: -3 }, 0);
    expect(s.index).toBe(0);
  });

  it('temporizador acumula al pausar', () => {
    let s = reduce(initialState(), { t: 'timer', action: 'start' }, 0);
    s = reduce(s, { t: 'timer', action: 'pause' }, 5000);
    expect(s.timer.accumulatedMs).toBe(5000);
    expect(s.timer.startedAt).toBeNull();
    expect(timerElapsed(s, 9000)).toBe(5000);
  });

  it('anuncios no reemplazan el ítem en vivo', () => {
    let s = reduce(initialState(), { t: 'show', item: song }, 0);
    s = reduce(s, { t: 'announcements', action: 'start', items: [song] }, 0);
    expect(s.announcements.running).toBe(true);
    expect(s.item?.title).toBe('Santo');
  });

  it('mandar algo al vivo pausa los anuncios', () => {
    let s = reduce(initialState(), { t: 'announcements', action: 'start', items: [song] }, 0);
    s = reduce(s, { t: 'show', item: song }, 0);
    expect(s.announcements.running).toBe(false);
  });

  it('mensaje con duración tiene until', () => {
    const s = reduce(initialState(), { t: 'message', text: 'Hola', durationMs: 1000 }, 500);
    expect(s.message).toEqual({ text: 'Hola', until: 1500 });
    expect(reduce(s, { t: 'message', text: null }, 0).message).toBeNull();
  });

  it('rev siempre aumenta', () => {
    const a = initialState();
    const b = reduce(a, { t: 'next' }, 0);
    expect(b.rev).toBe(a.rev + 1);
  });
});

describe('funciones estilo Holyrics', () => {
  it('cuenta regresiva en pantalla se activa y desactiva', () => {
    let s = reduce(initialState(), { t: 'timerScreen', on: true, label: 'El culto empieza en' }, 0);
    expect(s.timer.onScreen).toBe(true);
    expect(s.timer.label).toBe('El culto empieza en');
    s = reduce(s, { t: 'timerScreen', on: false }, 0);
    expect(s.timer.onScreen).toBe(false);
  });
  it('presentación automática: start/stop e intervalo', () => {
    let s = reduce(initialState(), { t: 'auto', action: 'start', intervalMs: 4000 }, 0);
    expect(s.auto).toEqual({ running: true, intervalMs: 4000 });
    s = reduce(s, { t: 'auto', action: 'stop' }, 0);
    expect(s.auto.running).toBe(false);
  });
  it('la cuenta regresiva es independiente: mostrar algo o Esc no la quitan, solo Parar', () => {
    let s = reduce(initialState(), { t: 'timerScreen', on: true }, 0);
    s = reduce(s, { t: 'show', item: song }, 0);
    expect(s.timer.onScreen).toBe(true);
    s = reduce(s, { t: 'end' }, 0);
    expect(s.timer.onScreen).toBe(true);
    s = reduce(s, { t: 'timerScreen', on: false }, 0);
    expect(s.timer.onScreen).toBe(false);
  });
});
