import { describe, it, expect } from 'vitest';
import { initialState, reduce, streamView, streamSynced } from '../src/shared/live';
import type { LiveItem } from '../src/shared/types';

const item = (title: string, n = 3): LiveItem => ({ kind: 'song', title, slides: Array.from({ length: n }, (_, i) => ({ label: `E${i}`, lines: [`l${i}`] })) });

describe('transmisión aparte', () => {
  it('con sync sigue al proyector y un comando de transmisión va al proyector', () => {
    let s = reduce(initialState(), { t: 'show', item: item('A') }, 0);
    s = reduce(s, { t: 'stream', cmd: { t: 'next' } }, 0);
    expect(s.index).toBe(1);
    expect(streamSynced(s)).toBe(true);
    expect(streamView(s).index).toBe(1);
  });
  it('sin sync se maneja sola y no toca el proyector', () => {
    let s = reduce(initialState(), { t: 'show', item: item('A') }, 0);
    s = reduce(s, { t: 'streamSync', on: false }, 0);
    expect(streamView(s).item?.title).toBe('A');
    s = reduce(s, { t: 'stream', cmd: { t: 'show', item: item('B'), index: 2 } }, 0);
    s = reduce(s, { t: 'stream', cmd: { t: 'mode', mode: 'black' } }, 0);
    expect(s.item?.title).toBe('A');
    expect(s.mode).toBe('normal');
    expect(streamView(s).item?.title).toBe('B');
    expect(streamView(s).index).toBe(2);
    expect(streamView(s).mode).toBe('black');
    s = reduce(s, { t: 'next' }, 0);
    expect(s.index).toBe(1);
    expect(streamView(s).index).toBe(2);
    s = reduce(s, { t: 'message', text: 'hola' }, 0);
    expect(streamView(s).message?.text).toBe('hola');
  });
  it('volver a sync iguala la transmisión al proyector', () => {
    let s = reduce(initialState(), { t: 'streamSync', on: false }, 0);
    s = reduce(s, { t: 'stream', cmd: { t: 'show', item: item('B') } }, 0);
    s = reduce(s, { t: 'streamSync', on: true }, 0);
    expect(streamView(s)).toBe(s);
  });
  it('un slide con fondo cambia el fondo al llegar', () => {
    const it2: LiveItem = { ...item('A'), slides: [{ label: 'a', lines: ['1'] }, { label: 'b', lines: ['2'], bg: { type: 'generated', value: 'aurora' } }] };
    let s = reduce(initialState(), { t: 'show', item: it2 }, 0);
    expect(s.background.value).toBe('degradado');
    s = reduce(s, { t: 'next' }, 0);
    expect(s.background.value).toBe('aurora');
  });
});

describe('pasar de slide vuelve a mostrar la letra', () => {
  it('sin letra, logo y negro se quitan con siguiente, anterior e ir a', () => {
    for (const mode of ['clear', 'logo', 'black'] as const) {
      for (const cmd of [{ t: 'next' }, { t: 'prev' }, { t: 'goto', index: 2 }] as const) {
        let s = reduce(initialState(), { t: 'show', item: item('A'), index: 1 }, 0);
        s = reduce(s, { t: 'mode', mode }, 0);
        expect(s.mode).toBe(mode);
        s = reduce(s, cmd, 0);
        expect(s.mode).toBe('normal');
      }
    }
  });
});
