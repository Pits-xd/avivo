import { describe, it, expect } from 'vitest';
import { AUDIO_TARGETS, audioMod, parseAudioLevel, rmsToLevel, smoothLevel } from '../src/shared/audioReactive';

const own = [{ key: 'warp', min: 0, max: 2 }, { key: 'contrast', min: 0, max: 2 }];

describe('áudio-reativo: mensaje de nivel', () => {
  it('parseAudioLevel valida y recorta a 0..1', () => {
    expect(parseAudioLevel({ type: 'audioLevel', v: 0.456 })).toBe(0.46);
    expect(parseAudioLevel({ type: 'audioLevel', v: 7 })).toBe(1);
    expect(parseAudioLevel({ type: 'audioLevel', v: -3 })).toBe(0);
  });
  it('rechaza lo que no es un audioLevel', () => {
    expect(parseAudioLevel(null)).toBeNull();
    expect(parseAudioLevel('x')).toBeNull();
    expect(parseAudioLevel({ type: 'cmd', v: 0.5 })).toBeNull();
    expect(parseAudioLevel({ type: 'audioLevel', v: '0.5' })).toBeNull();
    expect(parseAudioLevel({ type: 'audioLevel', v: NaN })).toBeNull();
    expect(parseAudioLevel({ type: 'audioLevel' })).toBeNull();
  });
});

describe('áudio-reativo: nivel y suavizado', () => {
  it('rmsToLevel sube con la señal y se queda en 0..1', () => {
    expect(rmsToLevel(0)).toBe(0);
    expect(rmsToLevel(0.1)).toBeCloseTo(0.4);
    expect(rmsToLevel(5)).toBe(1);
  });
  it('smoothLevel: ataque más rápido que la relajación y sin pasarse', () => {
    const up = smoothLevel(0, 1, 0.05), down = 1 - smoothLevel(1, 0, 0.05);
    expect(up).toBeGreaterThan(down);
    expect(smoothLevel(0.2, 0.2, 1)).toBeCloseTo(0.2);
    expect(smoothLevel(0, 1, 10)).toBeLessThanOrEqual(1);
    expect(smoothLevel(0.5, 1, 0)).toBe(0.5);
  });
});

describe('áudio-reativo: audioMod', () => {
  const base = { speed: 1, scale: 3, intensity: 1, warp: 0.25, contrast: 0.5 };
  it('Desligado (o sin efecto) deja los valores como están', () => {
    expect(audioMod(base, own, 1)).toBe(base);
    expect(audioMod({ ...base, audioTarget: 0 }, own, 1)).toEqual({ ...base, audioTarget: 0 });
    expect(audioMod({ ...base, audioTarget: 1, audioAmount: 0 }, own, 1)).toEqual({ ...base, audioTarget: 1, audioAmount: 0 });
  });
  it('sin sonido no cambia nada; con sonido sube el parámetro elegido', () => {
    expect(audioMod({ ...base, audioTarget: AUDIO_TARGETS.speed, audioAmount: 1 }, own, 0).speed).toBe(1);
    expect(audioMod({ ...base, audioTarget: AUDIO_TARGETS.speed, audioAmount: 1 }, own, 1).speed).toBeCloseTo(3);
    expect(audioMod({ ...base, audioTarget: AUDIO_TARGETS.scale, audioAmount: 1 }, own, 1).scale).toBeCloseTo(4.8);
    expect(audioMod({ ...base, audioTarget: AUDIO_TARGETS.intensity, audioAmount: 0.5 }, own, 1).intensity).toBeCloseTo(1.5);
  });
  it('1º y 2º parámetro usan los propios en orden y respetan su rango', () => {
    const m1 = audioMod({ ...base, audioTarget: AUDIO_TARGETS.param1, audioAmount: 1 }, own, 1);
    expect(m1.warp).toBeCloseTo(1.25); expect(m1.contrast).toBe(0.5);
    const m2 = audioMod({ ...base, audioTarget: AUDIO_TARGETS.param2, audioAmount: 1 }, own, 1);
    expect(m2.contrast).toBeCloseTo(1.5); expect(m2.warp).toBe(0.25);
    expect(audioMod({ ...base, contrast: 1.9, audioTarget: AUDIO_TARGETS.param2, audioAmount: 1 }, own, 1).contrast).toBe(2);
    // sin ese parámetro (generador con menos de 2 propios) no pasa nada
    expect(audioMod({ ...base, audioTarget: AUDIO_TARGETS.param2, audioAmount: 1 }, own.slice(0, 1), 1)).toEqual({ ...base, audioTarget: AUDIO_TARGETS.param2, audioAmount: 1 });
  });
  it('no muta el original', () => {
    const v = { ...base, audioTarget: 1, audioAmount: 1 };
    audioMod(v, own, 1);
    expect(v.speed).toBe(1);
  });
});
