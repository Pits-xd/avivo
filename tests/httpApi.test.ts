import { describe, it, expect } from 'vitest';
import { apiAction, API_ACTIONS } from '../src/shared/httpApi';

const ctx = (over: any = {}) => ({ settings: {}, sala: null, now: new Date(2026, 11, 6, 19, 0).getTime(), ...over });

describe('API para Stream Deck / Companion', () => {
  it('comandos simples', () => {
    expect(apiAction('next', {}, ctx())).toEqual({ cmds: [{ t: 'next' }] });
    expect(apiAction('/BLACK/', {}, ctx())).toEqual({ cmds: [{ t: 'mode', mode: 'black' }] });
    expect(apiAction('slide/3', {}, ctx())).toEqual({ cmds: [{ t: 'goto', index: 2 }] });
    expect('error' in apiAction('slide/0', {}, ctx())).toBe(true);
  });
  it('ítem del culto por número usa el id que publica el operador', () => {
    const sala = { playlist: [{ id: 'a', title: 'Uno', kind: 'song' }, { id: 'b', title: 'Dos', kind: 'song' }] };
    expect(apiAction('item/2', {}, ctx({ sala }))).toEqual({ req: { t: 'entry', id: 'b' } });
    expect(apiAction('item/5', {}, ctx({ sala }))).toMatchObject({ status: 404 });
    expect(apiAction('item/1', {}, ctx())).toMatchObject({ status: 503 });
  });
  it('versículo y canción van al operador', () => {
    expect(apiAction('verse', { ref: 'jo 3 16' }, ctx())).toEqual({ req: { t: 'verse', ref: 'jo 3 16' } });
    expect(apiAction('song', { q: ' Grande ' }, ctx())).toEqual({ req: { t: 'song', query: 'Grande' } });
  });
  it('cuenta regresiva: minutos u hora, con el diseño guardado', () => {
    const settings = { cdPrefs: { label: 'Começa em', design: { style: 'circulo' }, then: { kind: 'logo' } } };
    const r: any = apiAction('countdown', { min: '5' }, ctx({ settings }));
    expect(r.cmds[0]).toEqual({ t: 'timer', action: 'set', mode: 'down', durationMs: 300000 });
    expect(r.cmds[2]).toMatchObject({ t: 'timerScreen', on: true, label: 'Começa em', design: { style: 'circulo' } });
    const h: any = apiAction('countdown', { at: '19:30' }, ctx({ settings }));
    expect(h.cmds[0].durationMs).toBe(30 * 60000);
    expect(apiAction('countdown/off', {}, ctx()).hasOwnProperty('cmds')).toBe(true);
  });
  it('rótulo guardado por número, o escrito en la URL', () => {
    const settings = { lowerThirds: [{ id: 'x', line1: 'Culto', line2: 'Pr. Juan', style: 'inj' }], lowerThirdSecs: 8 };
    expect(apiAction('lowerthird/1', {}, ctx({ settings }))).toEqual({ cmds: [{ t: 'lowerThird', lt: { line1: 'Culto', line2: 'Pr. Juan', style: 'inj' }, durationMs: 8000 }] });
    const w: any = apiAction('lowerthird', { line1: 'Louvor', line2: 'Ana' }, ctx({ settings }));
    expect(w.cmds[0].lt).toMatchObject({ line1: 'Louvor', line2: 'Ana', style: 'inj' });
    expect(apiAction('lowerthird/off', {}, ctx())).toEqual({ cmds: [{ t: 'lowerThird', lt: null }] });
  });
  it('mensaje con duración', () => {
    expect(apiAction('message', { text: 'Carro', secs: '10' }, ctx())).toEqual({ cmds: [{ t: 'message', text: 'Carro', durationMs: 10000 }] });
  });
  it('toda acción de la lista se entiende', () => {
    for (const a of API_ACTIONS) {
      if (a.path === 'state') continue;
      const [p, qs] = a.path.split('?');
      const q = Object.fromEntries(new URLSearchParams(qs ?? ''));
      const sala = { playlist: [{ id: 'a', title: 'x', kind: 'song' }] };
      const settings = { lowerThirds: [{ line1: 'a', style: 'inj' }] };
      expect(apiAction(p, q, ctx({ sala, settings })), a.path).not.toHaveProperty('error');
    }
  });
});
