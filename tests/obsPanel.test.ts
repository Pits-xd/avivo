import { describe, it, expect, vi, afterEach } from 'vitest';
import { obsManyText, rulesRows } from '../src/client/operador/obsRules';
import { DEFAULT_OBS_AUTO, type ObsAutoSettings, type ObsCmd } from '../src/shared/obsBridge';
import type { PtzMotion } from '../src/client/operador/ptzHold';

const SCENES = ['MINIATURA', 'CAMERA', 'CAMERA COM LETRAS'];
const ORDER = ['song', 'bible', 'text', 'media', 'logo', 'black', 'none', 'countdown'];

afterEach(() => { vi.unstubAllGlobals(); vi.resetModules(); });

describe('obsManyText', () => {
  const info = { connected: true, caps: [], state: null, autoOn: false };
  it('solo habla con más de un OBS y dice cuál recibe las órdenes', () => {
    expect(obsManyText({ ...info, count: 1, local: true })).toBe('');
    expect(obsManyText({ ...info, connected: false, count: 2 })).toBe('');
    expect(obsManyText({ ...info, count: 2, local: true })).toBe('2 OBS conectados · os comandos vão para o deste PC');
    expect(obsManyText({ ...info, count: 3, local: false })).toContain('outro PC');
  });
});

describe('rulesRows', () => {
  it('8 filas en orden fijo, sin reglas: escena vacía y nada falta', () => {
    const rows = rulesRows(SCENES, DEFAULT_OBS_AUTO);
    expect(rows.map(r => r.kind)).toEqual(ORDER);
    for (const r of rows) {
      expect(r.scene).toBe('');
      expect(r.missing).toBe(false);
      expect(r.label.length).toBeGreaterThan(0);
    }
  });

  it('etiquetas en portugués por defecto', () => {
    const rows = rulesRows(SCENES, DEFAULT_OBS_AUTO);
    expect(rows.map(r => r.label)).toEqual(['Música', 'Bíblia', 'Texto e avisos', 'Vídeo e imagem', 'Logo', 'Tela preta', 'Tela limpa', 'Contagem regressiva']);
  });

  it('etiquetas en español con avivo.lang=es', async () => {
    vi.stubGlobal('localStorage', { getItem: (k: string) => (k === 'avivo.lang' ? 'es' : null), setItem: () => {} });
    vi.resetModules();
    const mod = await import('../src/client/operador/obsRules');
    const rows = mod.rulesRows(SCENES, DEFAULT_OBS_AUTO);
    expect(rows.map(r => r.label)).toEqual(['Canción', 'Biblia', 'Texto y anuncios', 'Video e imagen', 'Logo', 'Pantalla negra', 'Pantalla limpia', 'Cuenta regresiva']);
  });

  it('marca missing si la escena guardada ya no existe en OBS', () => {
    const cfg: ObsAutoSettings = {
      on: true, delayMs: 800,
      rules: { song: { scene: 'CAMERA COM LETRAS' }, bible: { scene: 'Escena borrada' }, black: { ptz: { camera: 1, preset: 0 } } },
    };
    const rows = rulesRows(SCENES, cfg);
    const by = Object.fromEntries(rows.map(r => [r.kind, r]));
    expect(by.song).toMatchObject({ scene: 'CAMERA COM LETRAS', missing: false });
    expect(by.bible).toMatchObject({ scene: 'Escena borrada', missing: true });
    expect(by.black).toMatchObject({ scene: '', missing: false });
    expect(by.text).toMatchObject({ scene: '', missing: false });
  });
});

describe('createPtzHold (pad PTZ del panel OBS)', () => {
  afterEach(() => { vi.useRealTimers(); });

  it('repite ptzMove cada 400 ms mientras se mantiene y manda ptzStop al soltar', async () => {
    vi.useFakeTimers();
    const { createPtzHold, PTZ_REPEAT_MS } = await import('../src/client/operador/ptzHold');
    expect(PTZ_REPEAT_MS).toBe(400);
    const sent: ObsCmd[] = [];
    const ptz = createPtzHold(c => { sent.push(c); });
    const move: PtzMotion = { t: 'ptzMove', camera: 1, pan: 1, tilt: 0, speed: 12 };
    ptz.press(move);
    expect(sent).toEqual([move]);
    vi.advanceTimersByTime(399);
    expect(sent).toHaveLength(1);
    vi.advanceTimersByTime(1);
    expect(sent).toHaveLength(2);
    vi.advanceTimersByTime(2000); // 2,4 s mantenido: nunca pasa 1 s sin repetir
    expect(sent).toHaveLength(7);
    expect(sent.every(c => c === move)).toBe(true);
    ptz.release();
    expect(sent.at(-1)).toEqual({ t: 'ptzStop', camera: 1 });
    vi.advanceTimersByTime(5000);
    expect(sent).toHaveLength(8); // nada más después de soltar
  });

  it('también repite ptzZoom; soltar dos veces (pointerup + lostcapture) manda un solo ptzStop', async () => {
    vi.useFakeTimers();
    const { createPtzHold } = await import('../src/client/operador/ptzHold');
    const sent: ObsCmd[] = [];
    const ptz = createPtzHold(c => { sent.push(c); });
    const zoom: PtzMotion = { t: 'ptzZoom', camera: 3, dir: 1, speed: 4 };
    ptz.press(zoom);
    vi.advanceTimersByTime(800);
    expect(sent).toEqual([zoom, zoom, zoom]);
    ptz.release();
    ptz.release();
    expect(sent.filter(c => c.t === 'ptzStop')).toEqual([{ t: 'ptzStop', camera: 3 }]);
  });

  it('soltar sin haber apretado (o al desmontar sin nada apretado) no manda nada', async () => {
    vi.useFakeTimers();
    const { createPtzHold } = await import('../src/client/operador/ptzHold');
    const sent: ObsCmd[] = [];
    createPtzHold(c => { sent.push(c); }).release();
    expect(sent).toEqual([]);
  });

  it('un press nuevo reemplaza la repetición anterior (no quedan dos intervalos)', async () => {
    vi.useFakeTimers();
    const { createPtzHold } = await import('../src/client/operador/ptzHold');
    const sent: ObsCmd[] = [];
    const ptz = createPtzHold(c => { sent.push(c); });
    const left: PtzMotion = { t: 'ptzMove', camera: 1, pan: -1, tilt: 0, speed: 12 };
    const up: PtzMotion = { t: 'ptzMove', camera: 1, pan: 0, tilt: 1, speed: 12 };
    ptz.press(left);
    ptz.press(up);
    vi.advanceTimersByTime(400);
    expect(sent).toEqual([left, up, up]);
    ptz.release();
    vi.advanceTimersByTime(1200);
    expect(sent).toEqual([left, up, up, { t: 'ptzStop', camera: 1 }]);
  });
});

describe('liveObsAuto', () => {
  it('usa el estado en vivo aunque lo guardado esté viejo, y una edición de regla lo conserva', async () => {
    const { liveObsAuto } = await import('../src/client/operador/obsRules');
    const saved: Partial<ObsAutoSettings> = { on: true, delayMs: 500, rules: { song: { scene: 'CAMERA' } } };
    // auto se apagó desde el dock de OBS: guardado dice on=true, en vivo false
    const cfg = liveObsAuto(saved, false);
    expect(cfg.on).toBe(false);
    const edited = { ...cfg, rules: { ...cfg.rules, bible: { scene: 'MINIATURA' } } };
    expect(edited.on).toBe(false);
    expect(edited.rules.song).toEqual({ scene: 'CAMERA' });
    expect(liveObsAuto(undefined, true)).toEqual({ ...DEFAULT_OBS_AUTO, on: true });
  });
});
