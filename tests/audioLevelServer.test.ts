import { describe, it, expect, afterEach } from 'vitest';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import WebSocket from 'ws';
import { createServer } from '../src/server/server';

let close: (() => Promise<void>) | undefined;
afterEach(async () => { await close?.(); close = undefined; });

function connect(port: number, role: string) {
  const ws = new WebSocket(`ws://127.0.0.1:${port}/ws?role=${role}`);
  const msgs: any[] = [];
  ws.on('message', d => msgs.push(JSON.parse(String(d))));
  return { ws, msgs, levels: () => msgs.filter(m => m.type === 'audioLevel'), states: () => msgs.filter(m => m.type === 'state') };
}
const wait = (ms: number) => new Promise(r => setTimeout(r, ms));
async function until(f: () => boolean, ms = 1000) {
  const t = Date.now();
  while (!f()) { if (Date.now() - t > ms) throw new Error('timeout'); await wait(5); }
}

describe('server: audioLevel (áudio-reativo)', () => {
  it('reenvía el nivel a los demás sin tocar el estado ni la revisión', async () => {
    const srv = await createServer({ root: mkdtempSync(join(tmpdir(), 'avivo-')), port: 0 });
    close = srv.close;
    const op = connect(srv.port, 'operador');
    const pr = connect(srv.port, 'proyector');
    const ob = connect(srv.port, 'obs');
    await until(() => op.states().length > 0 && pr.states().length > 0 && ob.states().length > 0);
    const rev = pr.states().at(-1).state.rev;
    const nStates = pr.states().length;
    op.ws.send(JSON.stringify({ type: 'audioLevel', v: 0.6 }));
    await until(() => pr.levels().length > 0 && ob.levels().length > 0);
    expect(pr.levels()[0]).toEqual({ type: 'audioLevel', v: 0.6 });
    expect(op.levels().length).toBe(0); // no se devuelve al que lo mandó
    expect(pr.states().length).toBe(nStates); // no hubo broadcast de estado
    expect(pr.states().at(-1).state.rev).toBe(rev);
  });

  it('el proyector (que no manda comandos) sí puede mandar su nivel; lo inválido se ignora', async () => {
    const srv = await createServer({ root: mkdtempSync(join(tmpdir(), 'avivo-')), port: 0 });
    close = srv.close;
    const op = connect(srv.port, 'operador');
    const pr = connect(srv.port, 'proyector');
    await until(() => op.states().length > 0 && pr.states().length > 0);
    pr.ws.send(JSON.stringify({ type: 'audioLevel', v: 'alto' }));
    pr.ws.send(JSON.stringify({ type: 'audioLevel', v: 9 }));
    await until(() => op.levels().length > 0);
    expect(op.levels()).toEqual([{ type: 'audioLevel', v: 1 }]);
  });
});
