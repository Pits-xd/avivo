import { describe, it, expect } from 'vitest';
import { initialState, reduce } from '../src/shared/live';
import { mediaShouldEnd } from '../src/shared/media';
import type { LiveItem } from '../src/shared/types';

const vid: LiveItem = { kind: 'video', title: 'Loop', slides: [{ label: 'Loop', lines: [] }], mediaUrl: '/media/loop.mp4', media: { onEnd: 'loop' } };
const song: LiveItem = { kind: 'song', title: 'Santo', slides: [{ label: 'a', lines: ['x'] }] };

describe('video base en loop', () => {
  it('la base recibe la duración y al volver (Esc) sabe cuándo repetir', () => {
    let s = reduce(initialState(), { t: 'show', item: vid }, 1000);
    expect(s.base?.media.durationMs).toBeNull();
    s = reduce(s, { t: 'media', m: { a: 'duration', ms: 10_000 } }, 1500);
    expect(s.base?.media.durationMs).toBe(10_000);
    s = reduce(s, { t: 'show', item: song }, 5000);
    s = reduce(s, { t: 'end' }, 8000);
    expect(s.item?.mediaUrl).toBe('/media/loop.mp4');
    expect(s.media?.durationMs).toBe(10_000);
    // A los 10 s de volver, el servidor lo repite desde el inicio.
    expect(mediaShouldEnd(s.media, 8000 + 10_001)).toBe(true);
    const r = reduce(s, { t: 'media', m: { a: 'ended' } }, 18_002);
    expect(r.media?.posMs).toBe(0);
    expect(r.media?.playing).toBe(true);
  });
  it('transmisión aparte: su video también termina', () => {
    let s = reduce(initialState(), { t: 'streamSync', on: false }, 0);
    s = reduce(s, { t: 'stream', cmd: { t: 'show', item: vid } }, 0);
    s = reduce(s, { t: 'stream', cmd: { t: 'media', m: { a: 'duration', ms: 3000 } } }, 100);
    expect(mediaShouldEnd(s.stream?.media, 3200)).toBe(true);
    s = reduce(s, { t: 'stream', cmd: { t: 'media', m: { a: 'ended' } } }, 3200);
    expect(s.stream?.media?.posMs).toBe(0);
  });
});
