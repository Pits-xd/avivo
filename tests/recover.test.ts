import { describe, it, expect } from 'vitest';
import { mkdtempSync, writeFileSync, readFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createServer } from '../src/server/server';
import { initialState } from '../src/shared/live';

describe('recuperación tras un cierre', () => {
  it('al arrancar vuelve a poner lo que estaba al aire (si fue hace poco)', async () => {
    const root = mkdtempSync(join(tmpdir(), 'avr-'));
    const st = { ...initialState(), item: { kind: 'song', title: 'Canción X', slides: [{ label: 'a', lines: ['1'] }, { label: 'b', lines: ['2'] }] }, index: 1 };
    writeFileSync(join(root, 'live.json'), JSON.stringify({ savedAt: Date.now() - 60_000, state: st }));
    const srv = await createServer({ root, port: 0 });
    const port = srv.port;
    const r = await fetch(`http://127.0.0.1:${port}/api/live/recovered`).then(x => x.json());
    expect(r.title).toBe('Canción X');
    expect(srv.getState().index).toBe(1);
    srv.dispatch({ t: 'next' });
    await new Promise(res => setTimeout(res, 600));
    expect(JSON.parse(readFileSync(join(root, 'live.json'), 'utf8')).state.item.title).toBe('Canción X');
    await srv.close();
  });
});
