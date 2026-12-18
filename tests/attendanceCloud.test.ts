import { afterEach, describe, expect, it } from 'vitest';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import http from 'node:http';
import WebSocket from 'ws';
import { createServer, registerRoutes } from '../src/server/server';
import { attendanceRoutes } from '../src/server/attendance';
// @ts-expect-error módulo JS del worker
import { att } from '../web/updates/att.js';

registerRoutes(attendanceRoutes);

/** R2 en memoria con etag, como el del worker. */
function fakeBucket() {
  const m = new Map<string, { body: string; etag: string }>();
  let n = 0;
  return {
    async get(k: string) { const o = m.get(k); return o ? { etag: o.etag, json: async () => JSON.parse(o.body) } : null; },
    async put(k: string, body: string, opt?: any) {
      const o = m.get(k);
      if (opt?.onlyIf?.etagMatches && o?.etag !== opt.onlyIf.etagMatches) return null;
      if (opt?.onlyIf?.etagDoesNotMatch === '*' && o) return null;
      m.set(k, { body, etag: String(++n) });
      return {};
    },
  };
}

/** La nube falsa: un servidor http que pasa todo a att() del worker. */
async function fakeCloud() {
  const env = { DESCARGAS: fakeBucket() };
  const s = http.createServer(async (q, r) => {
    const chunks: Buffer[] = [];
    for await (const c of q) chunks.push(c as Buffer);
    const body = chunks.length ? Buffer.concat(chunks) : undefined;
    const req = new Request(`http://x${q.url}`, { method: q.method, headers: q.headers as any, body: q.method === 'GET' ? undefined : body });
    const res: Response = await att(req, env, new URL(req.url));
    r.writeHead(res.status, { 'content-type': 'application/json' });
    r.end(await res.text());
  });
  await new Promise<void>(ok => s.listen(0, '127.0.0.1', ok));
  return { url: `http://127.0.0.1:${(s.address() as any).port}`, close: () => new Promise<void>(ok => s.close(() => ok())) };
}

const closers: (() => Promise<void>)[] = [];
afterEach(async () => { while (closers.length) await closers.pop()!(); });
const wait = (ms: number) => new Promise(r => setTimeout(r, ms));
async function until(f: () => boolean | Promise<boolean>, ms = 4000) {
  const t = Date.now();
  while (!(await f())) { if (Date.now() - t > ms) throw new Error('timeout'); await wait(20); }
}

describe('asistencia por internet', () => {
  it('el link es de la nube; el celular cuenta y termina allá; el operador recibe la cuenta y el aviso', async () => {
    const cloud = await fakeCloud();
    closers.push(cloud.close);
    const srv = await createServer({ root: mkdtempSync(join(tmpdir(), 'avivo-attc-')), port: 0, attCloud: cloud.url, attPollMs: 50 });
    closers.push(srv.close);
    const base = `http://127.0.0.1:${srv.port}`;
    const msgs: any[] = [];
    const ws = new WebSocket(`ws://127.0.0.1:${srv.port}/ws?role=operador`);
    ws.on('message', d => msgs.push(JSON.parse(String(d))));
    closers.push(async () => ws.close());

    // Al abrir la ventana, Avivo crea la sala y el link pasa a ser de internet.
    let st: any;
    await until(async () => { st = await (await fetch(base + '/api/att')).json(); return st.net === 'internet'; });
    const u = new URL(st.url);
    expect(u.pathname).toBe('/contagem');
    const room = u.searchParams.get('s')!;
    expect(u.searchParams.get('c')).toBe(st.code);

    const phone = (path: string, method: string, body: object) =>
      fetch(`${cloud.url}/att/v1/${room}/${path}`, { method, headers: { 'content-type': 'application/json' }, body: JSON.stringify({ code: st.code, name: 'Ana', ...body }) });
    expect((await phone('join', 'POST', { code: '0000' })).status).toBe(403);
    expect((await phone('join', 'POST', {})).status).toBe(200);
    await phone('count', 'PUT', { groups: [{ id: 'homens', n: 12 }] });
    await phone('done', 'POST', {});

    await until(() => msgs.some(m => m.type === 'att' && m.event === 'done'));
    expect(msgs.find(m => m.event === 'done')).toMatchObject({ by: 'Ana', total: 12 });
    expect(msgs.some(m => m.event === 'join' && m.by === 'Ana')).toBe(true);
    const after = await (await fetch(base + '/api/att')).json();
    expect(after.today.done).toBe(true);
    expect(after.today.groups.find((g: any) => g.id === 'homens').n).toBe(12);

    // El operador corrige: la nube recibe su cuenta (el celular la ve al ponerse al día).
    await fetch(base + '/api/att/count', { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ title: 'Santa Ceia', groups: [{ id: 'mulheres', n: 5 }] }) });
    await until(async () => (await (await phone('state', 'POST', {})).json()).count.title === 'Santa Ceia');
    const seen = (await (await phone('state', 'POST', {})).json()).count;
    expect(seen.groups.find((g: any) => g.id === 'mulheres').n).toBe(5);
    expect(seen.groups.find((g: any) => g.id === 'homens').n).toBe(12);
  });

  it('sin internet (la nube no responde): sigue el link de la red local', async () => {
    const srv = await createServer({ root: mkdtempSync(join(tmpdir(), 'avivo-attc-')), port: 0, attCloud: 'http://127.0.0.1:1', attPollMs: 50 });
    closers.push(srv.close);
    await wait(300);
    const st = await (await fetch(`http://127.0.0.1:${srv.port}/api/att`)).json();
    expect(st.net).toBe('wifi');
    expect(st.url).toMatch(/\/contagem\?c=\d{4}$/);
  });
});
