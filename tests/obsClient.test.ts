import { describe, it, expect, vi, afterEach } from 'vitest';
import { makeObsRequester } from '../src/client/obsRequester';

afterEach(() => { vi.useRealTimers(); });

describe('makeObsRequester', () => {
  it('envía obs.cmd con id y resuelve con onResult', async () => {
    const sent: any[] = [];
    const r = makeObsRequester(m => sent.push(m));
    const p = r.request({ t: 'scene', name: 'Oração' } as any);
    expect(sent).toHaveLength(1);
    expect(sent[0].type).toBe('obs.cmd');
    expect(typeof sent[0].id).toBe('string');
    expect(sent[0].cmd).toEqual({ t: 'scene', name: 'Oração' });
    r.onResult({ id: sent[0].id, ok: true });
    await expect(p).resolves.toEqual({ ok: true });
  });

  it('ids distintos y resultado con error', async () => {
    const sent: any[] = [];
    const r = makeObsRequester(m => sent.push(m));
    const a = r.request({ t: 'scene', name: 'A' } as any);
    const b = r.request({ t: 'scene', name: 'B' } as any);
    expect(sent[0].id).not.toBe(sent[1].id);
    r.onResult({ id: sent[1].id, ok: false, error: 'x' });
    await expect(b).resolves.toEqual({ ok: false, error: 'x' });
    r.onResult({ id: sent[0].id, ok: true });
    await expect(a).resolves.toEqual({ ok: true });
  });

  it('timeout de 10 s', async () => {
    vi.useFakeTimers();
    const r = makeObsRequester(() => {});
    const p = r.request({ t: 'scene', name: 'A' } as any);
    vi.advanceTimersByTime(10_000);
    await expect(p).resolves.toEqual({ ok: false, error: 'timeout' });
  });

  it('closeAll resuelve pendientes con desconectado y limpia timers', async () => {
    vi.useFakeTimers();
    const r = makeObsRequester(() => {});
    const p = r.request({ t: 'scene', name: 'A' } as any);
    r.closeAll();
    await expect(p).resolves.toEqual({ ok: false, error: 'desconectado' });
    expect(vi.getTimerCount()).toBe(0);
  });
});
