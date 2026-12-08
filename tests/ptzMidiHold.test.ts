import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { createPtzHold, runCamMidi, type PtzHold } from '../src/client/operador/ptzHold';
import type { ObsCmd, ObsState } from '../src/shared/obsBridge';

const mk = (active: number): ObsState => ({
  scenes: [], current: '', preview: null, studioMode: false, streaming: false, recording: false,
  streamTimeMs: 0, recordTimeMs: 0,
  ptz: { cameras: [{ id: 1, name: 'A', presets: [] }, { id: 2, name: 'B', presets: [] }], active },
});

describe('runCamMidi (cámara por MIDI)', () => {
  let sent: ObsCmd[];
  let hold: PtzHold;
  const send = (c: ObsCmd) => { sent.push(c); };
  beforeEach(() => { vi.useFakeTimers(); sent = []; hold = createPtzHold(send); });
  afterEach(() => { vi.useRealTimers(); });

  it('C2: soltar con obs.state null termina el sostener y manda ptzStop', () => {
    runCamMidi('camUp', true, mk(1), hold, send);
    runCamMidi('camUp', false, null, hold, send);
    expect(sent.at(-1)).toEqual({ t: 'ptzStop', camera: 1 });
    const n = sent.length;
    vi.advanceTimersByTime(5000);
    expect(sent).toHaveLength(n); // ya no repite ptzMove
  });

  it('I2: cambiar de cámara con un movimiento sostenido para la cámara vieja antes de elegir la nueva', () => {
    runCamMidi('camUp', true, mk(1), hold, send);
    runCamMidi('camNext', true, mk(1), hold, send);
    expect(sent.slice(-2)).toEqual([{ t: 'ptzStop', camera: 1 }, { t: 'ptzSelect', step: 1 }]);
    const n = sent.length;
    vi.advanceTimersByTime(2000);
    expect(sent).toHaveLength(n);
  });

  it('I2: un press sobre otra cámara manda ptzStop a la anterior primero', () => {
    runCamMidi('camUp', true, mk(1), hold, send);
    runCamMidi('camLeft', true, mk(2), hold, send);
    expect(sent).toEqual([
      { t: 'ptzMove', camera: 1, pan: 0, tilt: 1, speed: 12 },
      { t: 'ptzStop', camera: 1 },
      { t: 'ptzMove', camera: 2, pan: -1, tilt: 0, speed: 12 },
    ]);
  });

  it('M3: soltar Zoom + no termina un Cámara ↑ sostenido', () => {
    runCamMidi('camUp', true, mk(1), hold, send);
    runCamMidi('zoomIn', false, mk(1), hold, send);
    expect(sent.some(c => c.t === 'ptzStop')).toBe(false);
    vi.advanceTimersByTime(400);
    expect(sent.at(-1)).toEqual({ t: 'ptzMove', camera: 1, pan: 0, tilt: 1, speed: 12 });
    runCamMidi('camUp', false, mk(1), hold, send);
    expect(sent.at(-1)).toEqual({ t: 'ptzStop', camera: 1 });
  });

  it('M3: soltar la tecla que ya fue reemplazada no para la nueva', () => {
    runCamMidi('camUp', true, mk(1), hold, send);
    runCamMidi('zoomIn', true, mk(1), hold, send);
    runCamMidi('camUp', false, mk(1), hold, send);
    expect(sent.some(c => c.t === 'ptzStop')).toBe(false);
    runCamMidi('zoomIn', false, mk(1), hold, send);
    expect(sent.at(-1)).toEqual({ t: 'ptzStop', camera: 1 });
  });
});
