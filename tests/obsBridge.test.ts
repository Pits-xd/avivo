// tests/obsBridge.test.ts
import { describe, it, expect } from 'vitest';
import { initialState } from '../src/shared/live';
import { classifyOnAir, planAuto, isObsCmd, DEFAULT_OBS_AUTO } from '../src/shared/obsBridge';
const item = (kind: any) => ({ kind, title: 'x', slides: [{ lines: ['a'] }] }) as any;
const obs = (current: string) => ({ scenes: ['CAMERA', 'CAMERA COM LETRAS'], current, preview: null, studioMode: false, streaming: false, recording: false, streamTimeMs: 0, recordTimeMs: 0 });

describe('classifyOnAir', () => {
  it('nada al aire → none', () => expect(classifyOnAir(initialState())).toBe('none'));
  it('canción → song', () => expect(classifyOnAir({ ...initialState(), item: item('song') })).toBe('song'));
  it('biblia → bible', () => expect(classifyOnAir({ ...initialState(), item: item('bible') })).toBe('bible'));
  it('announcement/text/presentation → text', () => {
    for (const k of ['announcement', 'text', 'presentation']) expect(classifyOnAir({ ...initialState(), item: item(k) })).toBe('text');
  });
  it('video/image → media', () => {
    for (const k of ['video', 'image']) expect(classifyOnAir({ ...initialState(), item: item(k) })).toBe('media');
  });
  it('modo logo/black ganan al ítem', () => {
    expect(classifyOnAir({ ...initialState(), item: item('song'), mode: 'logo' })).toBe('logo');
    expect(classifyOnAir({ ...initialState(), item: item('song'), mode: 'black' })).toBe('black');
  });
  it('mode clear → none', () => expect(classifyOnAir({ ...initialState(), item: item('song'), mode: 'clear' })).toBe('none'));
  it('cuenta regresiva en pantalla → countdown', () => {
    const s = initialState(); expect(classifyOnAir({ ...s, timer: { ...s.timer, onScreen: true } as any })).toBe('countdown');
  });
  it('solo rótulo o mensaje → none', () => {
    expect(classifyOnAir({ ...initialState(), lowerThird: { title: 'Pr. Juan' } as any })).toBe('none');
  });
  it('avisos corriendo sin ítem → text', () => {
    const s = initialState(); expect(classifyOnAir({ ...s, announcements: { ...s.announcements, running: true, items: [item('announcement')] } })).toBe('text');
  });
});

describe('planAuto', () => {
  const cfg = { ...DEFAULT_OBS_AUTO, on: true, rules: { song: { scene: 'CAMERA COM LETRAS', ptz: { camera: 1, preset: 2 } }, none: { scene: 'CAMERA' } } };
  it('apagado → nada', () => expect(planAuto('none', 'song', DEFAULT_OBS_AUTO, obs('CAMERA'))).toEqual([]));
  it('mismo tipo (canción → canción) → nada: respeta el cambio manual', () => expect(planAuto('song', 'song', cfg, obs('CAMERA'))).toEqual([]));
  it('cambio de tipo → cámara primero, luego escena', () => expect(planAuto('none', 'song', cfg, obs('CAMERA'))).toEqual([
    { t: 'ptzPreset', camera: 1, preset: 2 }, { t: 'scene', name: 'CAMERA COM LETRAS' }]));
  it('escena ya actual → no la manda', () => expect(planAuto('song', 'none', cfg, obs('CAMERA'))).toEqual([]));
  it('sin plugin (obs null) → nada', () => expect(planAuto('none', 'song', cfg, null)).toEqual([]));
  it('escena que no existe en OBS → no la manda', () => expect(planAuto('song', 'none', { ...cfg, rules: { none: { scene: 'NO EXISTE' } } }, obs('X'))).toEqual([]));
});

describe('isObsCmd', () => {
  it('acepta válidos y rechaza basura', () => {
    expect(isObsCmd({ t: 'scene', name: 'Oração' })).toBe(true);
    expect(isObsCmd({ t: 'ptzPreset', camera: 1, preset: 9 })).toBe(true);
    expect(isObsCmd({ t: 'scene' })).toBe(false);
    expect(isObsCmd({ t: 'rm -rf' })).toBe(false);
    expect(isObsCmd(null)).toBe(false);
  });
});

describe('isObsCmd PTZ avanzado', () => {
  it('acepta los comandos nuevos', () => {
    for (const c of [
      { t: 'ptzFocus', camera: 1, dir: -1, speed: 3 },
      { t: 'ptzFocusMode', camera: 1, mode: 'manual' },
      { t: 'ptzSelect', step: 1 },
      { t: 'ptzSelect', camera: 2 },
      { t: 'ptzPrecision' },
      { t: 'ptzPrecision', on: false },
      { t: 'ptzMove', camera: 1, pan: 1, tilt: 0, speed: 12, tiltSpeed: 5 },
    ]) expect(isObsCmd(c)).toBe(true);
  });
  it('rechaza los inválidos', () => {
    for (const c of [
      { t: 'ptzFocus', camera: 1, dir: 2, speed: 3 },
      { t: 'ptzFocusMode', camera: 1, mode: 'x' },
      { t: 'ptzSelect' },
      { t: 'ptzSelect', camera: 1, step: 1 },
      { t: 'ptzSelect', step: 2 },
      { t: 'ptzPrecision', on: 1 },
      { t: 'ptzMove', camera: 1, pan: 1, tilt: 0, speed: 12, tiltSpeed: '5' },
    ]) expect(isObsCmd(c)).toBe(false);
  });
});
