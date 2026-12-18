import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { withTimeout } from '../src/shared/withTimeout';

describe('withTimeout', () => {
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); });

  it('rechaza si la promesa no termina a tiempo', async () => {
    const p = withTimeout(new Promise(() => {}), 15_000);
    vi.advanceTimersByTime(15_001);
    await expect(p).rejects.toThrow('timeout');
  });
  it('deja pasar el resultado si llega antes', async () => {
    const p = withTimeout(Promise.resolve(7), 15_000);
    await expect(p).resolves.toBe(7);
  });
});
