import { describe, expect, it } from 'vitest';
import { ytSyncPlan } from '../src/client/outputs/ytSync';
import { idleMedia } from '../src/shared/media';
import type { MediaState } from '../src/shared/types';

const now = 100_000;
const playing = (posMs: number): MediaState => ({ ...idleMedia(), playing: true, posMs, anchorAt: now });

describe('ytSyncPlan', () => {
  it('sonando y casi al día: nada', () => {
    expect(ytSyncPlan(playing(10_000), now, 10.3, true)).toEqual({});
  });
  it('sonando y desfasado 3 s: salta a la posición del reloj', () => {
    expect(ytSyncPlan(playing(10_000), now, 7, true)).toEqual({ seekS: 10 });
  });
  it('estado en pausa y el reproductor sonando: pausa', () => {
    const m = { ...idleMedia(), playing: false, posMs: 5000 };
    expect(ytSyncPlan(m, now, 5, true)).toEqual({ pause: true });
  });
  it('estado sonando y el reproductor quieto: play', () => {
    expect(ytSyncPlan(playing(10_000), now, 10, false)).toEqual({ play: true });
  });
  it('en pausa y corrido 1 s: salta', () => {
    const m = { ...idleMedia(), playing: false, posMs: 5000 };
    expect(ytSyncPlan(m, now, 6, false)).toEqual({ seekS: 5 });
  });
  it('cargando (buffering) no salta aunque vaya atrasado', () => {
    expect(ytSyncPlan(playing(10_000), now, 2, true, { buffering: true })).toEqual({});
  });
  it('espejo de la música (sin sonido): corrige desde 0,3 s y salta un poco adelante', () => {
    expect(ytSyncPlan(playing(10_000), now, 9.8, true, { tight: true })).toEqual({});
    const p = ytSyncPlan(playing(10_000), now, 9.4, true, { tight: true });
    expect(p.seekS).toBeCloseTo(10.25, 2);
  });
  it('espejo: en pausa se acomoda exacto, sin adelanto', () => {
    const m = { ...idleMedia(), playing: false, posMs: 5000 };
    expect(ytSyncPlan(m, now, 5.5, false, { tight: true })).toEqual({ seekS: 5 });
  });
  it('menos de 3 s después de un salto no vuelve a saltar', () => {
    expect(ytSyncPlan(playing(10_000), now, 2, true, { lastSeekAt: now - 1000 })).toEqual({});
    expect(ytSyncPlan(playing(10_000), now, 2, true, { lastSeekAt: now - 4000 })).toEqual({ seekS: 10 });
  });
});
