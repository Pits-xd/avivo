import { describe, it, expect } from 'vitest';
import { idleMedia, mediaForItem, mediaPosMs, reduceMedia, mediaEndMs, fmtClock } from '../src/shared/media';
import { initialState, reduce } from '../src/shared/live';
import type { LiveItem, MediaState } from '../src/shared/types';

const video = (media?: LiveItem['media']): LiveItem => ({ kind: 'video', title: 'Intro', slides: [{ label: 'Intro', lines: [] }], mediaUrl: '/m/intro.mp4', media });

describe('reproductor de video', () => {
  it('un video al vivo arranca solo desde su inicio', () => {
    const s = reduce(initialState(), { t: 'show', item: video({ startMs: 5000, volume: 0.5 }) }, 1000);
    expect(s.media!.playing).toBe(true);
    expect(mediaPosMs(s.media!, 1000)).toBe(5000);
    expect(mediaPosMs(s.media!, 3000)).toBe(7000);
    expect(s.media!.volume).toBe(0.5);
  });

  it('mandar una canción apaga el video pero guarda el silencio', () => {
    let s = reduce(initialState(), { t: 'show', item: video() }, 0);
    s = reduce(s, { t: 'media', m: { a: 'mute' } }, 10);
    s = reduce(s, { t: 'show', item: { kind: 'song', title: 'X', slides: [{ label: 'a', lines: ['x'] }] } }, 20);
    expect(s.media!.playing).toBe(false);
    expect(s.media!.muted).toBe(true);
  });

  it('pausa congela la posición y play sigue desde ahí', () => {
    let m = mediaForItem(video(), 0);
    m = reduceMedia(m, { a: 'pause' }, 4000);
    expect(mediaPosMs(m, 9000)).toBe(4000);
    m = reduceMedia(m, { a: 'play' }, 9000);
    expect(mediaPosMs(m, 10000)).toBe(5000);
  });

  it('saltos de ±10 s no pasan del inicio ni del fin', () => {
    let m = reduceMedia(mediaForItem(video(), 0), { a: 'duration', ms: 20000 }, 0);
    m = reduceMedia(m, { a: 'skip', ms: -10000 }, 3000);
    expect(mediaPosMs(m, 3000)).toBe(0);
    m = reduceMedia(m, { a: 'skip', ms: 30000 }, 3000);
    expect(mediaPosMs(m, 3000)).toBe(20000);
  });

  it('el fin elegido manda sobre la duración del archivo', () => {
    const m: MediaState = { ...mediaForItem(video({ endMs: 8000 }), 0), durationMs: 20000 };
    expect(mediaEndMs(m)).toBe(8000);
    expect(mediaPosMs(m, 15000)).toBe(8000);
  });

  it('stop vuelve al inicio en pausa', () => {
    const m = reduceMedia(mediaForItem(video({ startMs: 2000 }), 0), { a: 'stop' }, 5000);
    expect(m.playing).toBe(false);
    expect(mediaPosMs(m, 9000)).toBe(2000);
  });

  it('al terminar: repetir vuelve a empezar; detener marca terminado', () => {
    const loop = reduceMedia(mediaForItem(video({ onEnd: 'loop', startMs: 1000 }), 0), { a: 'ended' }, 9000);
    expect(loop.playing).toBe(true);
    expect(mediaPosMs(loop, 9500)).toBe(1500);
    const stop = reduceMedia({ ...mediaForItem(video({ onEnd: 'next' }), 0), durationMs: 9000 }, { a: 'ended' }, 9000);
    expect(stop.playing).toBe(false);
    expect(stop.ended).toBe(true);
    // play después de terminar empieza de nuevo
    expect(mediaPosMs(reduceMedia(stop, { a: 'play' }, 10000), 10000)).toBe(0);
  });

  it('volumen se limita a 0–1 y la duración no mueve la posición', () => {
    let m = reduceMedia(idleMedia(), { a: 'volume', v: 3 }, 0);
    expect(m.volume).toBe(1);
    m = mediaForItem(video(), 0);
    const before = mediaPosMs(m, 4000);
    m = reduceMedia(m, { a: 'duration', ms: 60000 }, 4000);
    expect(mediaPosMs(m, 4000)).toBe(before);
  });

  it('formato de reloj', () => {
    expect(fmtClock(65000)).toBe('1:05');
    expect(fmtClock(3725000)).toBe('1:02:05');
  });
});

describe('Esc (terminar la presentación)', () => {
  it('saca lo que está al aire, apaga el video y vuelve a pantalla normal', () => {
    let s = reduce(initialState(), { t: 'show', item: video({ onEnd: 'loop' }) }, 0);
    s = reduce(s, { t: 'mode', mode: 'black' }, 10);
    // Un video en loop es la base: Esc solo no lo saca (ver videoBase.test.ts); terminar todo (Shift+Esc) sí.
    s = reduce(s, { t: 'end', all: true }, 20);
    expect(s.item).toBeNull();
    expect(s.mode).toBe('normal');
    expect(s.media!.playing).toBe(false);
  });
});
