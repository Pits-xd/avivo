import { describe, it, expect, afterEach } from 'vitest';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import WebSocket from 'ws';
import { createServer } from '../src/server/server';
import { createPinLimiter, PIN_LOCK_MSG } from '../src/server/pin';

let close: (() => Promise<void>) | undefined;
afterEach(async () => { await close?.(); close = undefined; });

describe('createPinLimiter', () => {
  it('5 fallos bloquean 60 s; vence; ok reinicia el contador', () => {
    let t = 1000;
    const l = createPinLimiter(() => t);
    for (let i = 0; i < 4; i++) l.fail('a');
    expect(l.lockedFor('a')).toBe(0);
    l.ok('a');
    for (let i = 0; i < 4; i++) l.fail('a');
    expect(l.lockedFor('a')).toBe(0); // el ok reinició: 4 fallos nuevos no bloquean
    l.fail('a');
    expect(l.lockedFor('a')).toBe(60_000);
    expect(l.lockedFor('b')).toBe(0);
    t += 59_999;
    expect(l.lockedFor('a')).toBe(1);
    t += 1;
    expect(l.lockedFor('a')).toBe(0);
  });
});

function tryWs(port: number, q: string): Promise<{ open: boolean; code: number | null; reason: string }> {
  return new Promise(res => {
    const ws = new WebSocket(`ws://127.0.0.1:${port}/ws?${q}`);
    let open = false;
    ws.on('open', () => { open = true; });
    ws.on('close', (code, reason) => res({ open, code, reason: String(reason) }));
    ws.on('error', () => {});
    setTimeout(() => { if (open) ws.close(); }, 150);
  });
}

describe('servidor: límite de PIN', () => {
  it('WS: 5 PIN malos bloquean a la IP aunque el sexto sea correcto; tras 60 s entra; local sin PIN no cambia', async () => {
    let t = 0;
    const srv = await createServer({ root: mkdtempSync(join(tmpdir(), 'avivo-')), port: 0, now: () => t });
    close = srv.close;
    for (let i = 0; i < 5; i++) expect((await tryWs(srv.port, 'role=remoto&pin=0000x')).code).toBe(4001);
    const locked = await tryWs(srv.port, `role=remoto&pin=${srv.pin}`);
    expect(locked.code).toBe(4001);
    expect(locked.reason).toBe(PIN_LOCK_MSG);
    // el operador local no pide PIN: sigue entrando
    expect((await tryWs(srv.port, 'role=operador')).open).toBe(true);
    t += 60_000;
    expect((await tryWs(srv.port, `role=remoto&pin=${srv.pin}`)).code).not.toBe(4001);
  });

  it('un acierto reinicia el contador', async () => {
    let t = 0;
    const srv = await createServer({ root: mkdtempSync(join(tmpdir(), 'avivo-')), port: 0, now: () => t });
    close = srv.close;
    for (let k = 0; k < 3; k++) {
      for (let i = 0; i < 4; i++) await tryWs(srv.port, 'role=remoto&pin=x');
      expect((await tryWs(srv.port, `role=remoto&pin=${srv.pin}`)).code).not.toBe(4001);
    }
  });
});
