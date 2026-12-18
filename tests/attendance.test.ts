import { describe, expect, it } from 'vitest';
import { DEFAULT_GROUPS, attFromInput, attMerge, attSet, attSlide, attTotal, parseAttSlide, localDate, newCount, type AttCount } from '../src/shared/attendance';

const base = (): AttCount => newCount('2026-12-09', DEFAULT_GROUPS, 'Culto dominical');

describe('asistencia', () => {
  it('cuenta nueva: todos los grupos en 0', () => {
    const c = base();
    expect(c.groups.length).toBe(DEFAULT_GROUPS.length);
    expect(attTotal(c)).toBe(0);
    expect(c.done).toBe(false);
  });
  it('attSet limita a enteros entre 0 y 99999', () => {
    let c = base();
    const id = c.groups[0].id;
    c = attSet(c, id, 34.7); expect(c.groups[0].n).toBe(34);
    c = attSet(c, id, -5); expect(c.groups[0].n).toBe(0);
    c = attSet(c, id, 1e9); expect(c.groups[0].n).toBe(99999);
    c = attSet(c, id, Number.NaN); expect(c.groups[0].n).toBe(0);
    c = attSet(c, 'no-existe', 5); expect(attTotal(c)).toBe(0);
  });
  it('total suma todos los grupos', () => {
    let c = base();
    c = attSet(c, c.groups[0].id, 30);
    c = attSet(c, c.groups[1].id, 12);
    expect(attTotal(c)).toBe(42);
  });
  it('attMerge sigue la lista de grupos: quita los borrados, agrega los nuevos en 0, toma el nombre nuevo', () => {
    let c = base();
    c = attSet(c, c.groups[0].id, 10);
    c = attSet(c, c.groups[1].id, 7);
    const groups = [{ id: c.groups[0].id, name: 'Varões' }, { id: 'novo', name: 'Jovens' }];
    const m = attMerge(c, groups);
    expect(m.groups).toEqual([{ id: c.groups[0].id, name: 'Varões', n: 10 }, { id: 'novo', name: 'Jovens', n: 0 }]);
  });
  it('attFromInput ignora grupos sin número (no los pone en 0)', () => {
    let c = base();
    c = attSet(c, c.groups[0].id, 12);
    const m = attFromInput(c, [{ id: c.groups[0].id }, { id: c.groups[1].id, n: 'x' }, { id: c.groups[2].id, n: 3 }]);
    expect(m.groups[0].n).toBe(12);
    expect(m.groups[1].n).toBe(0);
    expect(m.groups[2].n).toBe(3);
  });
  it('localDate usa la fecha local AAAA-MM-DD', () => {
    expect(localDate(new Date(2026, 11, 9, 23, 30).getTime())).toBe('2026-12-09');
  });
  it('attSlide: título, cada grupo con gente (sin los 0) y el total; parseAttSlide lo lee de vuelta', () => {
    let c = base();
    c = attSet(c, c.groups[0].id, 30);
    c = attSet(c, c.groups[2].id, 12);
    const lines = attSlide(c);
    expect(lines).toEqual(['Culto dominical', 'Homens\t30', 'Crianças\t12', '=\t42']);
    expect(parseAttSlide(lines)).toEqual({ title: 'Culto dominical', rows: [{ name: 'Homens', n: 30 }, { name: 'Crianças', n: 12 }], total: 42 });
  });
});
