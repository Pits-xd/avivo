import { describe, it, expect } from 'vitest';
import { initialState, onBase, reduce } from '../src/shared/live';
import { hasOnAir } from '../src/shared/screen';
import { HIDE_DELAY_MS, onAirKey, projectorAction } from '../src/shared/projectorWindow';
import type { LiveItem, LiveState } from '../src/shared/types';

const song: LiveItem = { kind: 'song', title: 'Santo', slides: [{ label: 'E1', lines: ['a'] }, { label: 'E2', lines: ['b'] }] };
const vid = (url: string, onEnd?: 'loop' | 'stop'): LiveItem => ({ kind: 'video', title: url, slides: [{ label: '', lines: [] }], mediaUrl: url, ...(onEnd ? { media: { onEnd } } : {}) });
const loopVid = vid('/m/fondo.mp4', 'loop');

describe('video base', () => {
  it('un video con loop queda como base; sin loop no', () => {
    expect(reduce(initialState(), { t: 'show', item: loopVid }, 0).base?.item).toBe(loopVid);
    expect(reduce(initialState(), { t: 'show', item: vid('/m/a.mp4', 'stop') }, 0).base).toBeUndefined();
  });

  it('una letra tapa el video; Esc lo trae de vuelta, sin sonar mientras estaba tapado', () => {
    let s = reduce(initialState(), { t: 'show', item: loopVid }, 1000);
    s = reduce(s, { t: 'media', m: { a: 'duration', ms: 10_000 } }, 1000);
    s = reduce(s, { t: 'show', item: song }, 4000);
    expect(s.item).toBe(song);
    expect(s.media?.playing).toBe(false);
    expect(s.base).toBeDefined();
    s = reduce(s, { t: 'end' }, 6000);
    expect(s.item?.mediaUrl).toBe('/m/fondo.mp4');
    expect(s.media?.playing).toBe(true);
    // vuelve desde el inicio (no siguió corriendo mientras estaba tapado)
    expect(s.media?.posMs).toBe(0);
    expect(onBase(s)).toBe(true);
  });

  it('al volver con Esc el video base arranca de nuevo desde el inicio', () => {
    let s = reduce(initialState(), { t: 'show', item: loopVid }, 0);
    s = reduce(s, { t: 'media', m: { a: 'duration', ms: 10_000 } }, 0);
    s = reduce(s, { t: 'show', item: song }, 1000);
    s = reduce(s, { t: 'end' }, 26_000);
    expect(s.media?.posMs).toBe(0);
    expect(s.media?.anchorAt).toBe(26_000);
  });

  it('sin duración conocida arranca de 0', () => {
    let s = reduce(initialState(), { t: 'show', item: loopVid }, 0);
    s = reduce(s, { t: 'show', item: song }, 1000);
    s = reduce(s, { t: 'end' }, 9000);
    expect(s.media?.posMs).toBe(0);
  });

  it('Esc sobre el propio video base no lo saca', () => {
    let s = reduce(initialState(), { t: 'show', item: loopVid }, 0);
    s = reduce(s, { t: 'end' }, 100);
    expect(s.item).toBe(loopVid);
    expect(s.media?.playing).toBe(true);
  });

  it('■ sobre el video lo saca de la proyección de una vez', () => {
    let s = reduce(initialState(), { t: 'show', item: loopVid }, 0);
    s = reduce(s, { t: 'media', m: { a: 'stop' } }, 100);
    expect(s.item).toBeNull();
    expect(s.base).toBeUndefined();
    expect(hasOnAir(s)).toBe(false);
  });

  it('stop quita la base y Esc deja la pantalla sin nada', () => {
    let s = reduce(initialState(), { t: 'show', item: loopVid }, 0);
    s = reduce(s, { t: 'media', m: { a: 'stop' } }, 100);
    expect(s.base).toBeUndefined();
    s = reduce(s, { t: 'end' }, 200);
    expect(s.item).toBeNull();
    expect(hasOnAir(s)).toBe(false);
  });

  it('Shift+Esc (all) o quitar base sacan también la base', () => {
    let s = reduce(initialState(), { t: 'show', item: loopVid }, 0);
    s = reduce(s, { t: 'end', all: true }, 10);
    expect(s.item).toBeNull();
    expect(s.base).toBeUndefined();
    s = reduce(reduce(initialState(), { t: 'show', item: loopVid }, 0), { t: 'show', item: song }, 5);
    s = reduce(s, { t: 'dropBase' }, 6);
    expect(s.item).toBe(song);
    s = reduce(s, { t: 'end' }, 7);
    expect(s.item).toBeNull();
  });

  it('otro video en loop reemplaza la base; uno sin loop la tapa pero no la reemplaza', () => {
    const otro = vid('/m/otro.mp4', 'loop');
    let s = reduce(reduce(initialState(), { t: 'show', item: loopVid }, 0), { t: 'show', item: otro }, 10);
    expect(s.base?.item).toBe(otro);
    s = reduce(s, { t: 'show', item: vid('/m/a.mp4', 'stop') }, 20);
    expect(s.base?.item).toBe(otro);
    s = reduce(s, { t: 'end' }, 30);
    expect(s.item).toBe(otro);
  });

  it('el botón Loop del reproductor crea y quita la base', () => {
    let s = reduce(initialState(), { t: 'show', item: vid('/m/a.mp4') }, 0);
    s = reduce(s, { t: 'media', m: { a: 'onEnd', v: 'loop' } }, 1);
    expect(s.base?.item.mediaUrl).toBe('/m/a.mp4');
    s = reduce(s, { t: 'media', m: { a: 'onEnd', v: 'stop' } }, 2);
    expect(s.base).toBeUndefined();
  });

  it('al terminar una letra con el slide final vacío vuelve el video', () => {
    const withBlank: LiveItem = { ...song, slides: [...song.slides, { label: '', lines: [], role: 'blank' } as any] };
    let s = reduce(reduce(initialState(), { t: 'show', item: loopVid }, 0), { t: 'show', item: withBlank, index: 2 }, 10);
    s = reduce(s, { t: 'next' }, 20);
    expect(s.item).toBe(loopVid);
  });
});

describe('nada presentado', () => {
  const idle = (): LiveState => initialState();
  it('el fondo solo no cuenta', () => {
    expect(hasOnAir(idle())).toBe(false);
    expect(hasOnAir(reduce(idle(), { t: 'background', bg: { type: 'color', value: '#123' } }, 0))).toBe(false);
  });
  it('ítem, anuncios, cuenta regresiva, mensaje y logo cuentan', () => {
    expect(hasOnAir(reduce(idle(), { t: 'show', item: song }, 0))).toBe(true);
    expect(hasOnAir(reduce(idle(), { t: 'announcements', action: 'start', items: [song] }, 0))).toBe(true);
    expect(hasOnAir(reduce(idle(), { t: 'timerScreen', on: true }, 0))).toBe(true);
    expect(hasOnAir(reduce(idle(), { t: 'message', text: 'Hola' }, 0))).toBe(true);
    expect(hasOnAir(reduce(idle(), { t: 'mode', mode: 'logo' }, 0))).toBe(true);
  });
  it('Esc sin base deja nada al aire', () => {
    const s = reduce(reduce(idle(), { t: 'show', item: song }, 0), { t: 'end' }, 1);
    expect(hasOnAir(s)).toBe(false);
  });
});

describe('ventana del proyector (Electron)', () => {
  it('muestra al haber algo al aire y oculta al quedar sin nada', () => {
    expect(projectorAction({ auto: true, onAir: true, visible: false })).toBe('show');
    expect(projectorAction({ auto: true, onAir: false, visible: true })).toBe('hide');
    expect(projectorAction({ auto: true, onAir: true, visible: true })).toBe('none');
    expect(projectorAction({ auto: true, onAir: false, visible: false })).toBe('none');
  });
  it('con el ajuste apagado nunca se toca sola', () => {
    for (const onAir of [true, false]) for (const visible of [true, false]) expect(projectorAction({ auto: false, onAir, visible })).toBe('none');
  });
  it('la clave cambia al ir otra cosa al aire, no al pasar de slide', () => {
    const a = reduce(initialState(), { t: 'show', item: song }, 0);
    expect(onAirKey(initialState())).toBe('');
    expect(onAirKey(reduce(a, { t: 'next' }, 1))).toBe(onAirKey(a));
    expect(onAirKey(reduce(a, { t: 'show', item: { ...song, title: 'Otro' } }, 2))).not.toBe(onAirKey(a));
  });
  it('hay una pausa antes de ocultar', () => { expect(HIDE_DELAY_MS).toBeGreaterThan(0); });
});
