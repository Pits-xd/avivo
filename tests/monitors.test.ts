import { describe, expect, it } from 'vitest';
import { addedDisplays, displayName, isDuplicating, modesFor, monitorKey, parseActiveMonitors, parseMacDisplays, planForNew, setMonitorPref, targetFor, type DisplayInfo } from '../src/shared/monitors';
import { macMirrorScript } from '../src/server/displays';

const pc: DisplayInfo = { id: 1, label: 'Built-in Display', primary: true, width: 1920, height: 1080 };
const proj: DisplayInfo = { id: 22, label: 'EPSON PJ', primary: false, width: 1280, height: 800 };
const tv: DisplayInfo = { id: 33, label: 'LG TV', primary: false, width: 1920, height: 1080 };

describe('control de pantallas', () => {
  it('la clave no depende del id (cambia al reconectar)', () => {
    const again: DisplayInfo = { ...proj, id: 99 };
    expect(monitorKey(proj)).toBe(monitorKey(again));
    expect(monitorKey(proj)).toBe('epson pj|1280x800');
    expect(monitorKey(proj)).not.toBe(monitorKey({ ...proj, width: 1920, height: 1080 }));
  });

  it('nombre propio o el del sistema', () => {
    expect(displayName(proj, { [monitorKey(proj)]: { name: 'Projeção' } })).toBe('Projeção');
    expect(displayName(proj, {})).toBe('EPSON PJ');
    expect(displayName(proj, { [monitorKey(proj)]: { name: '   ' } })).toBe('EPSON PJ');
  });

  it('duplicando = una pantalla para el sistema y dos monitores encendidos', () => {
    expect(isDuplicating(1, 2)).toBe(true);
    expect(isDuplicating(1, 1)).toBe(false);
    expect(isDuplicating(2, 2)).toBe(false);
    expect(isDuplicating(1, null)).toBe(false);
    expect(parseActiveMonitors(' 2\r\n')).toBe(2);
    expect(parseActiveMonitors('')).toBeNull();
    expect(parseActiveMonitors('erro')).toBeNull();
  });

  it('pantallas nuevas: solo las que no estaban y no son la principal', () => {
    expect(addedDisplays([pc], [pc, { ...proj, id: 5 }])).toEqual([{ ...proj, id: 5 }]);
    expect(addedDisplays([pc, proj], [pc, { ...proj, id: 77 }])).toEqual([]);
  });

  it('una pantalla nueva abre lo suyo, no hace nada o pregunta', () => {
    expect(planForNew(proj, { [monitorKey(proj)]: { role: 'proyector' } })).toEqual({ open: 'proyector' });
    expect(planForNew(tv, { [monitorKey(tv)]: { role: 'escenario' } })).toEqual({ open: 'escenario' });
    expect(planForNew(tv, { [monitorKey(tv)]: { role: 'nada' } })).toBeNull();
    expect(planForNew(tv, { [monitorKey(tv)]: { name: 'TV' } })).toEqual({ ask: true });
  });

  it('dónde va cada salida', () => {
    const prefs = { [monitorKey(proj)]: { role: 'escenario' as const } };
    expect(targetFor('escenario', [pc, proj, tv], prefs)?.id).toBe(22);
    expect(targetFor('proyector', [pc, proj, tv], prefs)?.id).toBe(33); // el palco no se usa para la proyección
    expect(targetFor('proyector', [pc], {})).toBeNull();
    expect(targetFor('escenario', [pc, tv], {})).toBeNull();
  });

  it('guardar nombre y uso sin tocar los demás', () => {
    let p = setMonitorPref({}, proj, { name: '  Projeção  ' });
    p = setMonitorPref(p, proj, { role: 'proyector' });
    p = setMonitorPref(p, tv, { role: 'escenario' });
    expect(p).toEqual({ 'epson pj|1280x800': { name: 'Projeção', role: 'proyector' }, 'lg tv|1920x1080': { role: 'escenario' } });
    p = setMonitorPref(p, tv, { role: undefined });
    expect(p['lg tv|1920x1080']).toBeUndefined();
  });
});

describe('pantallas en Mac', () => {
  const sp = (mirror: string) => JSON.stringify({ SPDisplaysDataType: [{ sppci_model: 'Apple M2', spdisplays_ndrvs: [
    { _name: 'Color LCD', _spdisplays_displayID: '1', spdisplays_main: 'spdisplays_yes', spdisplays_mirror: mirror, spdisplays_online: 'spdisplays_yes' },
    { _name: 'EPSON PJ', _spdisplays_displayID: '4128836', spdisplays_mirror: mirror, spdisplays_online: 'spdisplays_yes' },
  ] }] });

  it('lee las pantallas de system_profiler', () => {
    expect(parseMacDisplays(sp('spdisplays_on'))).toEqual({ ids: [1, 4128836], mainId: 1, mirrored: true });
    expect(parseMacDisplays(sp('spdisplays_off'))?.mirrored).toBe(false);
    expect(parseMacDisplays('no es json')).toBeNull();
    expect(parseMacDisplays('{}')).toBeNull();
  });

  it('en Mac solo extender o duplicar', () => {
    expect(modesFor('darwin')).toEqual(['extend', 'clone']);
    expect(modesFor('win32')).toHaveLength(4);
    expect(modesFor('linux')).toEqual([]);
  });

  it('el script duplica las otras pantallas de la principal, o las suelta', () => {
    const clone = macMirrorScript(1, [4128836], true);
    expect(clone).toContain('CGConfigureDisplayMirrorOfDisplay(cfg[0], 4128836, 1)');
    expect(clone).toContain('CGCompleteDisplayConfiguration(cfg[0], 2)');
    expect(macMirrorScript(1, [4128836], false)).toContain('CGConfigureDisplayMirrorOfDisplay(cfg[0], 4128836, 0)');
  });
});