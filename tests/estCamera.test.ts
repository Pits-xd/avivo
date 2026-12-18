import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LOOKS, LOOK_CATS, estValues, randomDesign } from '../src/client/backgrounds/estudio/catalog';
import { acquireCamera, camAllowed } from '../src/client/backgrounds/estudio/camera';

describe('Estudio: visuales de cámara', () => {
  const cams = LOOKS.filter(l => l.cam);

  it('7 visuales de cámara, en su categoría y con dos ajustes propios', () => {
    expect(cams.map(l => l.id)).toEqual(['camara', 'camara-suave', 'camara-luces', 'camara-estrellas', 'camara-niebla', 'camara-byn', 'camara-lado']);
    expect(cams.every(l => l.cat === 'camara' && l.knobs?.length === 2 && l.body.includes('CAM'))).toBe(true);
    expect(LOOK_CATS[0].id).toBe('camara');
  });

  it('Surpresa nunca elige un visual de cámara', () => {
    let seed = 1;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < 400; i++) expect(cams.some(l => l.id === randomDesign(rnd).look)).toBe(false);
  });

  it('lee cámara, nombre y espejo de los params (con valores seguros)', () => {
    expect(estValues({ look: 'camara', cam: 'abc', camLabel: 'OBS Virtual Camera', camMirror: 1 })).toMatchObject({ cam: 'abc', camLabel: 'OBS Virtual Camera', camMirror: true });
    expect(estValues({ look: 'camara' })).toMatchObject({ cam: '', camLabel: '', camMirror: false });
  });

  it('sin navegador no se pide la cámara', () => {
    expect(camAllowed()).toBe(false);
  });
});

describe('cámara compartida: no se reabre en cada ajuste', () => {
  const stop = vi.fn();
  const gum = vi.fn();
  beforeEach(() => {
    vi.useFakeTimers();
    stop.mockReset(); gum.mockReset();
    gum.mockImplementation(async () => ({ getTracks: () => [{ stop, addEventListener: () => {} }] }));
    vi.stubGlobal('window', {});
    vi.stubGlobal('location', { hostname: 'localhost' });
    vi.stubGlobal('navigator', { mediaDevices: { getUserMedia: gum, enumerateDevices: async () => [] } });
    vi.stubGlobal('document', { createElement: () => ({ play: async () => {} }) });
  });
  afterEach(() => { vi.runAllTimers(); vi.unstubAllGlobals(); vi.useRealTimers(); });

  it('soltar y volver a pedir enseguida (mover un control) usa la misma captura', async () => {
    let cam = acquireCamera('a')!;
    await vi.advanceTimersByTimeAsync(10);
    for (let i = 0; i < 20; i++) { cam.release(); cam = acquireCamera('a')!; await vi.advanceTimersByTimeAsync(40); }
    expect(gum).toHaveBeenCalledTimes(1);
    expect(stop).not.toHaveBeenCalled();
    cam.release();
  });

  it('sin nadie usándola, se apaga sola a los pocos segundos', async () => {
    const cam = acquireCamera('b')!;
    await vi.advanceTimersByTimeAsync(10);
    cam.release();
    await vi.advanceTimersByTimeAsync(3000);
    expect(stop).toHaveBeenCalledTimes(1);
  });

  it('si la cámara no abrió, la próxima vez se intenta de nuevo', async () => {
    gum.mockRejectedValue(new Error('NotReadableError'));
    const one = acquireCamera('c')!;
    await vi.advanceTimersByTimeAsync(10);
    const before = gum.mock.calls.length;
    const two = acquireCamera('c')!;
    await vi.advanceTimersByTimeAsync(10);
    expect(gum.mock.calls.length).toBeGreaterThan(before);
    one.release(); two.release();
  });
});