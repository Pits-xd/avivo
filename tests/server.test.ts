import { describe, it, expect, afterEach } from 'vitest';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import WebSocket from 'ws';
import { createServer } from '../src/server/server';
import type { LiveState } from '../src/shared/types';

let close: (() => Promise<void>) | undefined;
afterEach(async () => { await close?.(); close = undefined; });

async function start() {
  const srv = await createServer({ root: mkdtempSync(join(tmpdir(), 'avivo-')), port: 0 });
  close = srv.close;
  return srv;
}

function connect(port: number, q: string) {
  const ws = new WebSocket(`ws://127.0.0.1:${port}/ws?${q}`);
  const states: LiveState[] = [];
  let closeCode: number | null = null;
  ws.on('message', d => { const m = JSON.parse(String(d)); if (m.type === 'state') states.push(m.state); });
  ws.on('close', c => { closeCode = c; });
  return { ws, states, code: () => closeCode };
}
const wait = (ms: number) => new Promise(r => setTimeout(r, ms));
async function until(f: () => boolean, ms = 1000) {
  const t = Date.now();
  while (!f()) { if (Date.now() - t > ms) throw new Error('timeout'); await wait(5); }
}

describe('server', () => {
  it('new client receives state on connect', async () => {
    const { port } = await start();
    const p = connect(port, 'role=proyector');
    await until(() => p.states.length > 0);
    expect(p.states[0].rev).toBe(0);
  });

  it('cmd del operador llega al proyector en < 100 ms', async () => {
    const { port } = await start();
    const op = connect(port, 'role=operador');
    const pr = connect(port, 'role=proyector');
    await until(() => op.states.length > 0 && pr.states.length > 0);
    const t = Date.now();
    op.ws.send(JSON.stringify({ type: 'cmd', cmd: { t: 'mode', mode: 'black' } }));
    await until(() => pr.states.at(-1)?.mode === 'black', 100);
    expect(Date.now() - t).toBeLessThan(100);
  });

  it('remote without pin rejected', async () => {
    const { port, pin } = await start();
    const bad = connect(port, 'role=remoto&pin=abcd');
    const pr = connect(port, 'role=proyector');
    await until(() => bad.code() !== null);
    expect(bad.code()).toBe(4001);
    await until(() => pr.states.length > 0);
    const ok = connect(port, `role=remoto&pin=${pin}`);
    await until(() => ok.states.length > 0);
    ok.ws.send(JSON.stringify({ type: 'cmd', cmd: { t: 'mode', mode: 'logo' } }));
    await until(() => pr.states.at(-1)?.mode === 'logo');
  });

  it('proyector no puede mandar comandos', async () => {
    const { port } = await start();
    const pr = connect(port, 'role=proyector');
    await until(() => pr.states.length > 0);
    pr.ws.send(JSON.stringify({ type: 'cmd', cmd: { t: 'mode', mode: 'black' } }));
    await wait(50);
    expect(pr.states.at(-1)?.mode).toBe('normal');
  });

  it('mensaje JSON inválido no tumba el servidor', async () => {
    const { port } = await start();
    const op = connect(port, 'role=operador');
    await until(() => op.states.length > 0);
    op.ws.send('basura{');
    op.ws.send(JSON.stringify({ type: 'cmd', cmd: { t: 'next' } }));
    await until(() => op.states.length > 1);
  });

  it('API de canciones', async () => {
    const { port } = await start();
    const base = `http://127.0.0.1:${port}/api`;
    const song = { id: 'x1', title: 'Grande es el Señor', sections: [], order: [], updatedAt: 0 };
    const r = await fetch(`${base}/songs`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(song) });
    expect(r.status).toBe(200);
    const list = await (await fetch(`${base}/songs`)).json();
    expect(list[0].title).toBe('Grande es el Señor');
    const info = await (await fetch(`${base}/info`)).json();
    expect(info.pin).toMatch(/^\d{4}$/);
  });
});

describe('server: historial y auto-avance', () => {
  it('registra cuándo se proyecta una canción', async () => {
    const { port } = await start();
    const op = connect(port, 'role=operador');
    await until(() => op.states.length > 0);
    op.ws.send(JSON.stringify({ type: 'cmd', cmd: { t: 'show', item: { kind: 'song', title: 'Santo', refId: 's1', slides: [{ label: 'a', lines: ['x'] }] } } }));
    await until(() => op.states.length > 1);
    const plays = await (await fetch(`http://127.0.0.1:${port}/api/plays?song=s1`)).json();
    expect(plays).toHaveLength(1);
    expect(plays[0].title).toBe('Santo');
  });

  it('presentación automática avanza y se detiene en la última', async () => {
    const { port } = await start();
    const op = connect(port, 'role=operador');
    await until(() => op.states.length > 0);
    op.ws.send(JSON.stringify({ type: 'cmd', cmd: { t: 'show', item: { kind: 'text', title: 'T', slides: [{ label: '1', lines: ['a'] }, { label: '2', lines: ['b'] }] } } }));
    op.ws.send(JSON.stringify({ type: 'cmd', cmd: { t: 'auto', action: 'start', intervalMs: 300 } }));
    await until(() => op.states.at(-1)?.index === 1, 2000);
    await until(() => op.states.at(-1)?.auto.running === false, 2000);
  });
});
