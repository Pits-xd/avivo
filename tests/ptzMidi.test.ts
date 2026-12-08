import { describe, it, expect } from 'vitest';
import { activeCamera, camStep, camActionFor, CAM_ACTIONS } from '../src/shared/ptzMidi';
import type { ObsState } from '../src/shared/obsBridge';

const cams = [
  { id: 1, name: 'A', presets: [{ id: 4, name: 'P' }, { id: 9, name: 'G' }] },
  { id: 2, name: 'B', presets: [] },
];
const mk = (active?: number): ObsState => ({
  scenes: [], current: '', preview: null, studioMode: false, streaming: false, recording: false,
  streamTimeMs: 0, recordTimeMs: 0, ptz: { cameras: cams, ...(active === undefined ? {} : { active }) },
});
const obs = mk(2);

describe('activeCamera', () => {
  it('usa ptz.active, o la primera, o null', () => {
    expect(activeCamera(obs)?.id).toBe(2);
    expect(activeCamera(mk())?.id).toBe(1);
    expect(activeCamera(mk(7))?.id).toBe(1);
    expect(activeCamera(null)).toBeNull();
    expect(activeCamera({ ...obs, ptz: undefined })).toBeNull();
  });
});

describe('camStep', () => {
  it('movimiento: hold al apretar, release al soltar', () => {
    expect(camStep('camUp', true, obs)).toEqual({ kind: 'hold', cmd: { t: 'ptzMove', camera: 2, pan: 0, tilt: 1, speed: 12 } });
    expect(camStep('camUp', false, obs)).toEqual({ kind: 'release' });
    expect(camStep('camLeft', true, obs)).toMatchObject({ cmd: { pan: -1, tilt: 0 } });
  });
  it('zoom y foco', () => {
    expect(camStep('zoomOut', true, obs)).toEqual({ kind: 'hold', cmd: { t: 'ptzZoom', camera: 2, dir: -1, speed: 4 } });
    expect(camStep('focusNear', true, obs)).toEqual({ kind: 'hold', cmd: { t: 'ptzFocus', camera: 2, dir: -1, speed: 3 } });
    expect(camStep('focusFar', true, obs)).toMatchObject({ cmd: { dir: 1 } });
  });
  it('acciones de un solo disparo', () => {
    expect(camStep('focusAuto', true, obs)).toEqual({ kind: 'once', cmd: { t: 'ptzFocusMode', camera: 2, mode: 'auto' } });
    expect(camStep('focusAuto', false, obs)).toBeNull();
    expect(camStep('camNext', true, obs)).toEqual({ kind: 'once', cmd: { t: 'ptzSelect', step: 1 } });
    expect(camStep('camPrev', true, obs)).toEqual({ kind: 'once', cmd: { t: 'ptzSelect', step: -1 } });
    expect(camStep('precision', true, obs)).toEqual({ kind: 'once', cmd: { t: 'ptzPrecision' } });
  });
  it('posiciones por índice en la cámara activa', () => {
    const o = mk(1);
    expect(camStep('pos2', true, o)).toEqual({ kind: 'once', cmd: { t: 'ptzPreset', camera: 1, preset: 9 } });
    expect(camStep('pos3', true, o)).toBeNull();
  });
  it('sin cámara → null', () => expect(camStep('camUp', true, null)).toBeNull());
  it('soltar no depende del estado: sin OBS igual da release (C2)', () => {
    for (const a of ['camUp', 'camDown', 'camLeft', 'camRight', 'zoomIn', 'zoomOut', 'focusNear', 'focusFar'] as const) {
      expect(camStep(a, false, null)).toEqual({ kind: 'release' });
      expect(camStep(a, false, { ...obs, ptz: undefined })).toEqual({ kind: 'release' });
    }
    expect(camStep('camNext', false, null)).toBeNull();
    expect(camStep('pos1', false, null)).toBeNull();
  });
});

describe('camActionFor', () => {
  const t = { type: 'cc' as const, channel: 1, number: 7 };
  it('busca claves cam.<accion>', () => {
    expect(camActionFor({ 'cam.zoomIn': t, next: t }, t)).toBe('zoomIn');
    expect(camActionFor({ next: t }, t)).toBeNull();
    expect(camActionFor(undefined, t)).toBeNull();
    expect(CAM_ACTIONS).toHaveLength(21);
  });
});
