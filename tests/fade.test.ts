import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fade } from '../src/client/fade';

describe('fade', () => {
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); });

  it('baja de 1 a 0 en 3 s', async () => {
    let v = 1;
    const f = fade(() => v, x => { v = x; }, 0, 3000);
    vi.advanceTimersByTime(1500);
    expect(v).toBeGreaterThan(0.45);
    expect(v).toBeLessThan(0.55);
    vi.advanceTimersByTime(1600);
    expect(v).toBe(0);
    await expect(f.done).resolves.toBe(true);
  });

  it('cancel deja el valor quieto', () => {
    let v = 1;
    const f = fade(() => v, x => { v = x; }, 0, 3000);
    vi.advanceTimersByTime(1000);
    f.cancel();
    const held = v;
    vi.advanceTimersByTime(3000);
    expect(v).toBe(held);
  });

  it('cancel resuelve done con false (no es un fin)', async () => {
    let v = 1;
    const f = fade(() => v, x => { v = x; }, 0, 3000);
    vi.advanceTimersByTime(500);
    f.cancel();
    await expect(f.done).resolves.toBe(false);
  });

  it('0 ms aplica al instante', async () => {
    let v = 0.2;
    const f = fade(() => v, x => { v = x; }, 0.8, 0);
    expect(v).toBe(0.8);
    await f.done;
  });
});
