import { describe, expect, it } from 'vitest';
import { emptyRoom, roomHostGet, roomHostPut, roomPhone } from '../src/shared/attRoom';
import { DEFAULT_GROUPS, newCount } from '../src/shared/attendance';

const host = () => roomHostPut(emptyRoom('h'), { code: '1234', date: '2026-12-09', groups: DEFAULT_GROUPS, count: null });

describe('sala de asistencia en la nube', () => {
  it('código equivocado: 403 y nada cambia', () => {
    const r = roomPhone(host(), 'join', { code: '9999', name: 'Ana' }, 1);
    expect(r.status).toBe(403);
    expect(r.room).toBeNull();
  });

  it('el celular entra, cuenta solo lo que tocó y termina; Avivo lee los avisos y la cuenta', () => {
    let room = host();
    room = roomPhone(room, 'join', { code: '1234', name: 'Ana' }, 1).room!;
    const c = roomPhone(room, 'count', { code: '1234', name: 'Ana', groups: [{ id: 'homens', n: 7 }] }, 2);
    room = c.room!;
    expect(c.res.count.groups.find((g: any) => g.id === 'homens').n).toBe(7);
    room = roomPhone(room, 'done', { code: '1234', name: 'Ana' }, 3).room!;
    const got = roomHostGet(room, 0);
    expect(got.events.map(e => e.event)).toEqual(['join', 'update', 'done']);
    expect(got.last).toBe('phone');
    expect(got.count!.done).toBe(true);
    expect(roomHostGet(room, got.seq).events).toEqual([]);
  });

  it('Avivo sube la corrección del operador: reemplaza la cuenta y queda como suya', () => {
    let room = host();
    room = roomPhone(room, 'count', { code: '1234', name: 'Ana', groups: [{ id: 'homens', n: 7 }] }, 2).room!;
    const mine = { ...newCount('2026-12-09', DEFAULT_GROUPS, 'Santa Ceia'), groups: DEFAULT_GROUPS.map(g => ({ ...g, n: g.id === 'homens' ? 9 : 0 })) };
    room = roomHostPut(room, { code: '1234', date: '2026-12-09', groups: DEFAULT_GROUPS, count: mine });
    expect(room.last).toBe('host');
    expect(room.count!.title).toBe('Santa Ceia');
    expect(room.count!.groups.find(g => g.id === 'homens')!.n).toBe(9);
    // El celular sin título no borra el del operador.
    room = roomPhone(room, 'count', { code: '1234', name: 'Ana', groups: [{ id: 'mulheres', n: 4 }] }, 5).room!;
    expect(room.count!.title).toBe('Santa Ceia');
    expect(room.count!.groups.find(g => g.id === 'homens')!.n).toBe(9);
  });

  it('día nuevo: sin avisos viejos', () => {
    let room = roomPhone(host(), 'join', { code: '1234', name: 'Ana' }, 1).room!;
    room = roomHostPut(room, { code: '5555', date: '2026-12-10', groups: DEFAULT_GROUPS, count: null });
    expect(room.events).toEqual([]);
    expect(roomPhone(room, 'join', { code: '1234', name: 'Ana' }, 1).status).toBe(403);
  });
});
