import { afterEach, describe, expect, it } from 'vitest';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import WebSocket from 'ws';
import { createServer, registerRoutes } from '../src/server/server';
import { attendanceRoutes } from '../src/server/attendance';

registerRoutes(attendanceRoutes);

let close: (() => Promise<void>) | undefined;
afterEach(async () => { await close?.(); close = undefined; });

const wait = (ms: number) => new Promise(r => setTimeout(r, ms));
async function until(f: () => boolean, ms = 2000) {
  const t = Date.now();
  while (!f()) { if (Date.now() - t > ms) throw new Error('timeout'); await wait(10); }
}

async function setup() {
  const srv = await createServer({ root: mkdtempSync(join(tmpdir(), 'avivo-att-')), port: 0 });
  close = srv.close;
  const base = `http://127.0.0.1:${srv.port}`;
  const json = (path: string, method = 'GET', body?: unknown) =>
    fetch(base + path, { method, headers: { 'content-type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
  return { srv, base, json };
}

describe('asistencia en el servidor', () => {
  it('el operador ve el código del día, los grupos sugeridos y nada contado', async () => {
    const { json } = await setup();
    const s = await (await json('/api/att')).json();
    expect(s.code).toMatch(/^\d{4}$/);
    expect(s.groups.length).toBeGreaterThan(3);
    expect(s.today).toBeNull();
    expect(s.url).toMatch(/\/contagem\?c=\d{4}$/);
    expect(s.net).toBe('wifi');
  });

  it('con código malo no entra; con el bueno cuenta, guarda y avisa al operador al terminar', async () => {
    const { json, srv } = await setup();
    const { code, groups } = await (await json('/api/att')).json();
    expect((await json('/contagem-api/join', 'POST', { code: code === '1111' ? '2222' : '1111', name: 'Ana' })).status).toBe(403);

    const j = await (await json('/contagem-api/join', 'POST', { code, name: 'Ana' })).json();
    expect(j.count.groups.length).toBe(groups.length);

    const msgs: any[] = [];
    const ws = new WebSocket(`ws://127.0.0.1:${srv.port}/ws?role=operador`);
    ws.on('message', d => msgs.push(JSON.parse(String(d))));
    await until(() => msgs.length > 0);

    const put = await json('/contagem-api/count', 'PUT', { code, name: 'Ana', title: 'Culto dominical', groups: [{ id: groups[0].id, n: 40 }, { id: groups[1].id, n: 2 }, { id: 'nao-existe', n: 9 }] });
    expect(put.status).toBe(200);
    const s = await (await json('/api/att')).json();
    expect(s.today.groups.find((g: any) => g.id === groups[0].id).n).toBe(40);
    expect(s.today.by).toBe('Ana');
    expect(s.today.title).toBe('Culto dominical');

    expect((await json('/contagem-api/done', 'POST', { code, name: 'Ana' })).status).toBe(200);
    await until(() => msgs.some(m => m.type === 'att' && m.event === 'done'));
    const done = msgs.find(m => m.type === 'att' && m.event === 'done');
    expect(done.by).toBe('Ana');
    expect(done.total).toBe(42);
    ws.close();
  });

  it('5 códigos malos bloquean un minuto', async () => {
    const { json } = await setup();
    const { code } = await (await json('/api/att')).json();
    const bad = code === '1111' ? '2222' : '1111';
    for (let i = 0; i < 5; i++) await json('/contagem-api/join', 'POST', { code: bad, name: 'X' });
    expect((await json('/contagem-api/join', 'POST', { code, name: 'X' })).status).toBe(429);
  });

  it('20 códigos malos en 10 minutos (aunque esperen el bloqueo) cambian el código y avisan al operador', async () => {
    let t = Date.now();
    const srv = await createServer({ root: mkdtempSync(join(tmpdir(), 'avivo-att-')), port: 0, now: () => t });
    close = srv.close;
    const base = `http://127.0.0.1:${srv.port}`;
    const json = (path: string, method = 'GET', body?: unknown) =>
      fetch(base + path, { method, headers: { 'content-type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
    const msgs: any[] = [];
    const ws = new WebSocket(`ws://127.0.0.1:${srv.port}/ws?role=operador`);
    ws.on('message', d => msgs.push(JSON.parse(String(d))));
    await until(() => msgs.length > 0);
    const { code } = await (await json('/api/att')).json();
    const bad = code === '1111' ? '2222' : '1111';
    for (let round = 0; round < 4; round++) {
      for (let i = 0; i < 5; i++) await json('/contagem-api/join', 'POST', { code: bad, name: 'X' });
      t += 61_000; // espera el bloqueo de 1 minuto
    }
    await until(() => msgs.some(m => m.type === 'att' && m.event === 'rotated'));
    const now = await (await json('/api/att')).json();
    expect(now.code).not.toBe(code);
    expect((await json('/contagem-api/join', 'POST', { code, name: 'Ana' })).status).toBe(403);
    ws.close();
  });

  it('guardar solo lo que cambió: sin título no borra el del operador; responde con la cuenta del servidor', async () => {
    const { json } = await setup();
    const { code, groups } = await (await json('/api/att')).json();
    await json('/api/att/count', 'PUT', { title: 'Santa Ceia', groups: [{ id: groups[1].id, n: 9 }] });
    const r = await (await json('/contagem-api/count', 'PUT', { code, name: 'Ana', groups: [{ id: groups[0].id, n: 4 }] })).json();
    expect(r.count.title).toBe('Santa Ceia');
    expect(r.count.groups.find((g: any) => g.id === groups[1].id).n).toBe(9);
    expect(r.count.groups.find((g: any) => g.id === groups[0].id).n).toBe(4);
  });

  it('el operador cambia los grupos y guarda su propia cuenta', async () => {
    const { json } = await setup();
    await json('/api/att/groups', 'PUT', { groups: [{ id: 'a', name: 'Adultos' }, { id: 'b', name: 'Jovens' }] });
    const r = await json('/api/att/count', 'PUT', { title: 'Culto', groups: [{ id: 'a', n: 10 }, { id: 'b', n: 5 }] });
    const s = await r.json();
    expect(s.today.groups).toEqual([{ id: 'a', name: 'Adultos', n: 10 }, { id: 'b', name: 'Jovens', n: 5 }]);
    expect(s.history.length).toBe(1);
  });
});
