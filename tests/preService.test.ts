import { describe, it, expect } from 'vitest';
import { msUntil, preServiceStep, type PreService } from '../src/shared/preService';

const at = (h: number, m: number, day = 0) => {
  // 2026-11-29 es domingo
  const d = new Date(2026, 10, 29 + day, h, m, 0, 0);
  return d.getTime();
};
const ps: PreService = { enabled: true, days: [0], time: '19:30', annMin: 20, cdMin: 5 };

describe('antes del culto', () => {
  it('msUntil: hoy o mañana', () => {
    expect(msUntil('19:30', at(19, 0))).toBe(30 * 60000);
    expect(msUntil('19:30', at(20, 0))).toBe(23.5 * 3600000);
  });
  it('fuera de hora o de día no hace nada', () => {
    expect(preServiceStep(ps, at(18, 0))).toBeNull();
    expect(preServiceStep(ps, at(19, 15, 1))).toBeNull();
    expect(preServiceStep({ ...ps, enabled: false }, at(19, 15))).toBeNull();
    expect(preServiceStep(ps, at(19, 31))).toBeNull();
  });
  it('avisos y luego la cuenta', () => {
    expect(preServiceStep(ps, at(19, 10))?.phase).toBe('ann');
    expect(preServiceStep(ps, at(19, 24))?.phase).toBe('ann');
    const cd = preServiceStep(ps, at(19, 26));
    expect(cd?.phase).toBe('cd');
    expect(cd!.target - at(19, 26)).toBe(4 * 60000);
  });
  it('sin cuenta: avisos hasta la hora', () => {
    expect(preServiceStep({ ...ps, cdMin: 0 }, at(19, 28))?.phase).toBe('ann');
  });
});
