import { describe, it, expect } from 'vitest';
import { cleanVarName, defaultTemplates, extractVars, fillTemplate, missingVars, parseOptions, splitTemplate } from '../src/shared/customMessage';
import { DEFAULT_ALERT, marqueeSeconds, messageVisible, resolveAlert } from '../src/shared/alert';

const T = 'Atención propietario del vehículo {modelo} {color}, placa {placa}';

describe('mensaje personalizado', () => {
  it('extractVars da las variables sin repetir y en orden', () => {
    expect(extractVars(T)).toEqual(['modelo', 'color', 'placa']);
    expect(extractVars('{a} y {b} y {a}')).toEqual(['a', 'b']);
    expect(extractVars('sin variables { no } {}')).toEqual([]);
  });

  it('fillTemplate llena y respeta lo escrito', () => {
    expect(fillTemplate(T, { modelo: 'Gol', color: 'rojo', placa: 'ABC-1234' })).toBe('Atención propietario del vehículo Gol rojo, placa ABC-1234');
  });

  it('variable vacía: se deja {variable} o el texto de relleno', () => {
    expect(fillTemplate(T, { modelo: 'Gol', color: '  ' })).toBe('Atención propietario del vehículo Gol {color}, placa {placa}');
    expect(fillTemplate(T, { modelo: 'Gol' }, '…')).toBe('Atención propietario del vehículo Gol …, placa …');
  });

  it('missingVars lista lo que falta', () => {
    expect(missingVars(T, { modelo: 'Gol', placa: 'x' })).toEqual(['color']);
    expect(missingVars(T, { modelo: 'a', color: 'b', placa: 'c' })).toEqual([]);
  });

  it('splitTemplate separa texto y variables para la vista previa', () => {
    expect(splitTemplate('Hola {n}!', { n: 'Ana' })).toEqual([{ text: 'Hola ' }, { text: 'Ana', variable: 'n', filled: true }, { text: '!' }]);
    expect(splitTemplate('Hola {n}!', {})[1]).toEqual({ text: '{n}', variable: 'n', filled: false });
  });

  it('cleanVarName y parseOptions', () => {
    expect(cleanVarName('  motivo del carro ')).toBe('motivo_del_carro');
    expect(cleanVarName('{x}')).toBe('x');
    expect(parseOptions('Luces, Alarma;\nLuces,  ')).toEqual(['Luces', 'Alarma']);
  });

  it('las plantillas de ejemplo tienen variables y las opciones apuntan a variables que existen', () => {
    for (const lang of ['pt', 'es'] as const) {
      for (const t of defaultTemplates(lang)) {
        const vars = extractVars(t.text);
        expect(vars.length).toBeGreaterThan(0);
        for (const k of Object.keys(t.options ?? {})) expect(vars).toContain(k);
      }
    }
  });
});

describe('alerta', () => {
  it('resolveAlert completa y limita lo guardado', () => {
    expect(resolveAlert(undefined)).toEqual(DEFAULT_ALERT);
    const a = resolveAlert({ size: 5000, bg: 'rojo', speed: -4, position: 'top', outputs: { projector: false, obs: true, stage: true } });
    expect(a.size).toBe(140);
    expect(a.bg).toBe(DEFAULT_ALERT.bg);
    expect(a.speed).toBe(40); // limitado al mínimo
    expect(a.position).toBe('top');
    expect(a.outputs).toEqual({ projector: false, obs: true, stage: true });
  });

  it('por defecto: proyector sí, OBS no', () => {
    const m = { text: 'hola', until: null };
    expect(messageVisible(m, DEFAULT_ALERT, 'projector', false)).toBe(true);
    expect(messageVisible(m, DEFAULT_ALERT, 'obs', false)).toBe(false);
    expect(messageVisible(null, DEFAULT_ALERT, 'projector', false)).toBe(false);
  });

  it('sobre un video solo si está permitido', () => {
    const m = { text: 'hola', until: null };
    expect(messageVisible(m, DEFAULT_ALERT, 'projector', true)).toBe(true);
    expect(messageVisible(m, { ...DEFAULT_ALERT, onVideo: false }, 'projector', true)).toBe(false);
  });

  it('los destinos elegidos al presentar mandan sobre el filtro de salidas', () => {
    const st = { ...DEFAULT_ALERT, outputs: { projector: false, obs: false, stage: false } };
    expect(messageVisible({ text: 'x', until: null, targets: ['stage'] }, st, 'stage', false)).toBe(true);
    expect(messageVisible({ text: 'x', until: null, targets: ['stage'] }, st, 'projector', false)).toBe(false);
    expect(messageVisible({ text: 'x', until: null, targets: ['projector'] }, st, 'projector', false)).toBe(true);
    // OBS sigue su propio interruptor
    expect(messageVisible({ text: 'x', until: null, targets: ['projector'] }, st, 'obs', false)).toBe(false);
    expect(messageVisible({ text: 'x', until: null, targets: ['projector'] }, { ...st, outputs: { ...st.outputs, obs: true } }, 'obs', false)).toBe(true);
  });

  it('marqueeSeconds: solo corre si no cabe', () => {
    expect(marqueeSeconds(500, 1800, 160)).toBe(0);
    expect(marqueeSeconds(3000, 1800, 160)).toBe(30);
  });
});
