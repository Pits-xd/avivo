import { tr } from '../src/client/i18n';
import { describe, it, expect } from 'vitest';
import { resolveMic, rmsLevel, judgeMicPeak, starterThemes, applyStarterTheme, shouldAutoShowSetup, micLabel } from '../src/shared/setup';

const devs = [{ deviceId: 'a', label: 'Mesa' }, { deviceId: 'b', label: 'USB' }];

describe('resolveMic', () => {
  it('sin guardado: predeterminado sin aviso', () => {
    expect(resolveMic(devs, null)).toEqual({ deviceId: undefined, fellBack: false });
  });
  it('guardado presente: se usa', () => {
    expect(resolveMic(devs, { id: 'b', label: 'USB' })).toEqual({ deviceId: 'b', fellBack: false });
  });
  it('guardado desaparecido: predeterminado y aviso', () => {
    expect(resolveMic(devs, { id: 'z', label: 'Viejo' })).toEqual({ deviceId: undefined, fellBack: true });
  });
  it('sin ids (sin permiso todavía): se intenta con el guardado', () => {
    expect(resolveMic([{ deviceId: '', label: '' }], { id: 'z', label: 'x' })).toEqual({ deviceId: 'z', fellBack: false });
    expect(resolveMic([], { id: 'z', label: 'x' }).fellBack).toBe(false);
  });
});

describe('rmsLevel / judgeMicPeak', () => {
  it('silencio = 0, señal fuerte sube', () => {
    expect(rmsLevel(new Float32Array(1024))).toBe(0);
    expect(rmsLevel(new Float32Array(1024).fill(0.2))).toBeCloseTo(0.8, 1);
    expect(rmsLevel(new Float32Array(1024).fill(1))).toBe(1);
    expect(rmsLevel([])).toBe(0);
  });
  it('veredictos', () => {
    expect(judgeMicPeak(0).ok).toBe(false);
    expect(judgeMicPeak(0.08).text).toMatch(/bajito|baixo/);
    expect(judgeMicPeak(0.5)).toEqual({ ok: true, text: tr('Está bom.', 'Se oye bien.') });
    expect(judgeMicPeak(1).text).toMatch(/fuerte|alto/);
  });
  it('etiqueta de micrófono sin nombre', () => {
    expect(micLabel({ deviceId: 'a', label: '' }, 1)).toBe(tr('Microfone 2', 'Micrófono 2'));
    expect(micLabel(devs[0], 0)).toBe('Mesa');
  });
});

describe('temas de ejemplo', () => {
  it('hay 4 distintos con ids únicos', () => {
    const l = starterThemes();
    expect(l).toHaveLength(4);
    expect(new Set(l.map(t => t.id)).size).toBe(4);
    expect(new Set(l.map(t => t.name)).size).toBe(4);
    expect(l[3].text.band.on).toBe(true);
  });
  it('applyStarterTheme agrega y marca por defecto sin chocar nombres', () => {
    const [a] = starterThemes();
    const r1 = applyStarterTheme(undefined, a);
    expect(r1.themes).toHaveLength(1);
    expect(r1.themeDefaults).toEqual({ song: a.id, bible: a.id, text: a.id });
    const r2 = applyStarterTheme(r1.themes, { ...a, id: 'otro' });
    expect(r2.themes.map(t => t.name)).toEqual([tr('Clássico', 'Clásico'), tr('Clássico', 'Clásico') + ' 2']);
    expect(r2.themeDefaults.song).toBe('otro');
  });
});

describe('shouldAutoShowSetup', () => {
  it('solo en perfil nuevo', () => {
    expect(shouldAutoShowSetup({}, 0)).toBe(true);
    expect(shouldAutoShowSetup({ setupDone: true }, 0)).toBe(false);
    expect(shouldAutoShowSetup({}, 5)).toBe(false);
    expect(shouldAutoShowSetup({ themes: [{}] }, 0)).toBe(false);
    expect(shouldAutoShowSetup(undefined, 0)).toBe(false);
  });
});
