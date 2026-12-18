import { afterEach, describe, expect, it } from 'vitest';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import WebSocket from 'ws';
import { createServer } from '../src/server/server';

const closers: (() => unknown)[] = [];
afterEach(async () => { while (closers.length) await closers.pop()!(); });
const wait = (ms: number) => new Promise(r => setTimeout(r, ms));
async function until(f: () => boolean, ms = 3000) {
  const t = Date.now();
  while (!f()) { if (Date.now() - t > ms) throw new Error('timeout'); await wait(10); }
}
function client(port: number, q: string) {
  const ws = new WebSocket(`ws://127.0.0.1:${port}/ws?${q}`);
  const msgs: any[] = [];
  let closed = 0;
  ws.on('message', d => msgs.push(JSON.parse(String(d))));
  ws.on('close', code => { closed = code || 1; });
  closers.push(() => ws.close());
  return { ws, msgs, closed: () => closed, req: (req: unknown) => ws.send(JSON.stringify({ type: 'req', req })) };
}
const TOKEN = 'celular-do-pastor-123456';

describe('celulares con permisos propios', () => {
  it('pide acceso, el operador lo aprueba como pastor y solo hace lo suyo', async () => {
    const srv = await createServer({ root: mkdtempSync(join(tmpdir(), 'avivo-dev-')), port: 0 });
    closers.push(() => srv.close());
    const base = `http://127.0.0.1:${srv.port}/api`;
    const op = client(srv.port, 'role=operador');
    const host = client(srv.port, 'role=salahost');
    await until(() => op.ws.readyState === 1 && host.ws.readyState === 1);

    // Sin PIN: queda esperando y el operador se entera.
    const phone = client(srv.port, `role=sala&dev=${TOKEN}&name=${encodeURIComponent('Pr. João')}`);
    await until(() => phone.msgs.some(m => m.type === 'mode' && m.pending));
    await until(() => op.msgs.some(m => m.type === 'devices' && m.pending.length === 1));
    const pend = (await (await fetch(`${base}/devices`)).json()).pending[0];
    expect(pend.name).toBe('Pr. João');

    await fetch(`${base}/devices/approve`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id: pend.id, perms: ['bible', 'messages', 'chat'] }) });
    await until(() => phone.msgs.some(m => m.type === 'mode' && Array.isArray(m.perms)));
    expect(phone.msgs.find(m => m.type === 'mode' && m.perms).perms).toEqual(['view', 'bible', 'messages', 'chat']); // con la Biblia también ve la letra

    // Canción: no. Versículo: sí (le llega al operador).
    phone.req({ t: 'song', query: 'Grande é o Senhor' });
    await until(() => phone.msgs.some(m => m.type === 'error' && /permiss/i.test(m.error)));
    phone.req({ t: 'verse', ref: 'jo 3 16' });
    await until(() => host.msgs.some(m => m.type === 'req' && m.req.t === 'verse'));
    expect(host.msgs.some(m => m.type === 'req' && m.req.t === 'song')).toBe(false);

    // Vuelve a entrar con su llave: directo, sin esperar.
    phone.ws.close();
    const again = client(srv.port, `role=sala&dev=${TOKEN}&name=x`);
    await until(() => again.msgs.some(m => m.type === 'mode' && m.perms));
    expect(again.msgs.some(m => m.pending)).toBe(false);

    // Bloqueado: se le cierra y no puede volver.
    const dev = (await (await fetch(`${base}/devices`)).json()).devices[0];
    expect(dev.name).toBe('Pr. João');
    expect(dev).not.toHaveProperty('key');
    await fetch(`${base}/devices/${dev.id}`, { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ blocked: true }) });
    await until(() => again.closed() === 4003);
    const third = client(srv.port, `role=sala&dev=${TOKEN}&name=x`);
    await until(() => third.closed() === 4003);
  });

  it('con el PIN queda aprobado como operador; sin llave sigue como antes', async () => {
    const srv = await createServer({ root: mkdtempSync(join(tmpdir(), 'avivo-dev-')), port: 0 });
    closers.push(() => srv.close());
    const info = await (await fetch(`http://127.0.0.1:${srv.port}/api/info`)).json();
    const withKey = client(srv.port, `role=sala&pin=${info.pin}&dev=llave-del-operador-0001&name=Camilo`);
    await until(() => withKey.msgs.some(m => m.type === 'mode' && m.perms));
    expect(withKey.msgs.find(m => m.perms).perms).toContain('live');
    const old = client(srv.port, `role=sala&pin=${info.pin}`);
    await until(() => old.msgs.some(m => m.type === 'state'));
    const bad = client(srv.port, 'role=sala&pin=0000');
    await until(() => bad.closed() === 4001);
    const list = (await (await fetch(`http://127.0.0.1:${srv.port}/api/devices`)).json()).devices;
    expect(list.map((d: { name: string }) => d.name)).toEqual(['Camilo']);
  });
});
