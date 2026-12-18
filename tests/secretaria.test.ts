import { afterEach, describe, expect, it } from 'vitest';
import { mkdtempSync, readFileSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { AddressInfo } from 'node:net';
import express from 'express';
import { createServer, registerRoutes } from '../src/server/server';
import { attendanceRoutes } from '../src/server/attendance';
import { DEFAULT_GROUPS, attSet, attSlide, attTotal, newCount } from '../src/shared/attendance';
import { cleanMarks, cleanPessoas, initials, isSecKey, orderPessoas, secTotals, type SecPessoa } from '../src/shared/secretaria';

registerRoutes(attendanceRoutes);

const P = (id: string, nome: string, o: Partial<SecPessoa> = {}): SecPessoa => ({ id, nome, foto: false, visitante: false, novo: false, ...o });

describe('Secretaría: lógica común', () => {
  it('clave: solo la forma avv_…', () => {
    expect(isSecKey('avv_abcdefgh1234')).toBe(true);
    expect(isSecKey(' avv_abcdefgh1234 ')).toBe(true);
    expect(isSecKey('abc')).toBe(false);
    expect(isSecKey('avv_x')).toBe(false);
    expect(isSecKey(undefined)).toBe(false);
  });
  it('limpia personas: sin id o nombre fuera, sin repetidos, solo los campos permitidos', () => {
    const l = cleanPessoas([{ id: 'a', nome: 'Ana', celular: '119999', foto: 1 }, { id: 'a', nome: 'Otra' }, { nome: 'Sin id' }, { id: 'b', nome: '' }, null]);
    expect(l).toEqual([{ id: 'a', nome: 'Ana', foto: true, visitante: false, novo: false }]);
    expect(cleanPessoas('x')).toEqual([]);
  });
  it('marcas: números sanos y nombres sin repetir', () => {
    expect(cleanMarks({ nomes: ['a', 'a', 'b', ''], pres: '7', vis: -2 })).toEqual({ nomes: ['a', 'b'], pres: 7, vis: 0 });
    expect(cleanMarks(null)).toEqual({ nomes: [], pres: 0, vis: 0 });
  });
  it('orden: visitantes NOVO primero, después por nombre; busca sin tildes', () => {
    const l = [P('1', 'Zélia'), P('2', 'Ana'), P('3', 'Lucas', { visitante: true, novo: true }), P('4', 'João Pedro')];
    expect(orderPessoas(l).map(p => p.nome)).toEqual(['Lucas', 'Ana', 'João Pedro', 'Zélia']);
    expect(orderPessoas(l, 'joao').map(p => p.id)).toEqual(['4']);
    expect(orderPessoas(l, 'pedro jo').map(p => p.id)).toEqual(['4']);
  });
  it('iniciales sin "da/de/dos"', () => {
    expect(initials('Maria da Silva')).toBe('MS');
    expect(initials('Lucas')).toBe('L');
  });
  it('el total suma las personas marcadas y el telão las muestra en su fila', () => {
    let c = attSet(newCount('2026-12-17', DEFAULT_GROUPS, 'Culto'), 'criancas', 5);
    c = { ...c, named: 12 };
    expect(attTotal(c)).toBe(17);
    expect(attSlide(c)).toEqual(['Culto', 'Crianças\t5', 'Com nome na lista\t12', '=\t17']);
  });
  it('totales: presentes = total de Avivo; visitantes = grupo + marcados que son visitantes', () => {
    let c = attSet(newCount('2026-12-17', DEFAULT_GROUPS, 'Culto de domingo'), 'visitantes', 3);
    c = { ...attSet(c, 'criancas', 4), named: 2, lead: 'Pr. Ana', preach: 'Pr. João' };
    const people = [P('v', 'Lucas', { visitante: true }), P('m', 'Maria')];
    expect(secTotals(c, ['v', 'm'], people)).toMatchObject({ pres: 9, vis: 4, dirige: 'Pr. Ana', predica: 'Pr. João', nota: 'Culto de domingo' });
    const g = secTotals(c, ['v', 'm'], people).grupos;
    expect(g.length).toBe(c.groups.length);
    expect(g.find(x => x.nombre === 'Crianças')).toEqual({ nombre: 'Crianças', cantidad: 4 });
  });
});

// Portal falso (/area/api/porta) para probar el puente sin tocar el de verdad.
function fakePortal() {
  const app = express();
  app.use(express.json());
  const KEY = 'avv_test_key_123456';
  const calls: { method: string; path: string; body?: any; auth?: string }[] = [];
  const marks = new Set<string>(['m']);
  const cultos: { id: string; tipo: string }[] = [];
  let totais: any = null;
  app.use('/area/api/porta', (q, res, next) => {
    calls.push({ method: q.method, path: q.path, body: q.body, auth: q.get('authorization') });
    if (q.get('authorization') !== `Bearer ${KEY}`) { res.status(401).json({ erro: 'clave' }); return; }
    next();
  });
  app.get('/area/api/porta', (_q, res) => res.json({
    cong: { id: 'c1', nome: 'Vila Ramos' }, data: '2026-12-17', cultos,
    pessoas: [{ id: 'm', nome: 'Maria', foto: true, visitante: false, novo: false, celular: '11999' }, { id: 'v', nome: 'Lucas Souza', foto: false, visitante: true, novo: true }],
  }));
  app.post('/area/api/porta', (q, res) => {
    let c = cultos.find(x => x.tipo === q.body.tipo);
    if (!c) { c = { id: `cu${cultos.length + 1}`, tipo: q.body.tipo }; cultos.push(c); }
    res.json({ ...c, data: q.body.data, pres: 0, vis: 0, nomes: [...marks] });
  });
  app.get('/area/api/porta/foto/:id', (_q, res) => res.type('image/jpeg').send(Buffer.from([0xff, 0xd8, 0xff])));
  app.get('/area/api/porta/:id', (_q, res) => res.json({ nomes: [...marks], pres: marks.size, vis: 0 }));
  app.post('/area/api/porta/:id/totais', (q, res) => { totais = q.body; res.json({ nomes: [...marks], pres: q.body.pres, vis: q.body.vis }); });
  app.post('/area/api/porta/:id', (q, res) => {
    const ja = marks.has(q.body.pessoa);
    if (q.body.sim) marks.add(q.body.pessoa); else marks.delete(q.body.pessoa);
    res.json({ nomes: [...marks], pres: marks.size, vis: 0, ja });
  });
  return new Promise<{ url: string; KEY: string; calls: typeof calls; cultos: typeof cultos; totais: () => any; close: () => void }>(ok => {
    const s = app.listen(0, '127.0.0.1', () => ok({ url: `http://127.0.0.1:${(s.address() as AddressInfo).port}`, KEY, calls, cultos, totais: () => totais, close: () => s.close() }));
  });
}

let closers: (() => unknown)[] = [];
afterEach(async () => { for (const c of closers) await c(); closers = []; });

async function setup() {
  const portal = await fakePortal();
  const root = mkdtempSync(join(tmpdir(), 'avivo-sec-'));
  const srv = await createServer({ root, port: 0, portalUrl: portal.url, secPushMs: 20 });
  closers.push(srv.close, portal.close);
  const base = `http://127.0.0.1:${srv.port}`;
  const json = async (path: string, method = 'GET', body?: unknown) => {
    const r = await fetch(base + path, { method, headers: { 'content-type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
    return { status: r.status, j: await r.json().catch(() => null) as any };
  };
  return { portal, srv, root, base, json };
}
/** secretaria.json del perfil, esté donde esté dentro de la carpeta de datos. */
const secFile = (root: string) => { const r = (readdirSync(root, { recursive: true }) as string[]).find(p => /secretaria\.json$/.test(p)); if (!r) throw new Error('sin secretaria.json'); return readFileSync(join(root, r), 'utf8'); };
const wait = (ms: number) => new Promise(r => setTimeout(r, ms));

describe('Secretaría: puente en el servidor', () => {
  it('sin clave todo sigue como antes y la lista avisa que está apagada', async () => {
    const { json } = await setup();
    expect((await json('/api/sec')).j).toEqual({ connected: false });
    const { code } = (await json('/api/att')).j;
    expect((await json('/contagem-api/sec/list', 'POST', { code })).j).toEqual({ off: true });
    expect((await json('/api/sec/list')).status).toBe(409);
  });

  it('clave mala no se guarda; la buena muestra la congregación y nunca vuelve al navegador', async () => {
    const { json, portal, root } = await setup();
    expect((await json('/api/sec', 'PUT', { key: 'nada' })).status).toBe(400);
    const bad = await json('/api/sec', 'PUT', { key: 'avv_otra_clave_999' });
    expect(bad.status).toBe(401);
    expect(bad.j.info.connected).toBe(false);
    const ok = await json('/api/sec', 'PUT', { key: portal.KEY });
    expect(ok.j).toMatchObject({ connected: true, cong: { nome: 'Vila Ramos' } });
    expect(JSON.stringify(ok.j)).not.toContain(portal.KEY);
    expect(JSON.stringify((await json('/api/sec')).j)).not.toContain(portal.KEY);
    expect(secFile(root)).toContain(portal.KEY);
  });

  it('lista: culto de hoy con el título, personas sin contacto, marcas que suman al total', async () => {
    const { json, portal } = await setup();
    await json('/api/sec', 'PUT', { key: portal.KEY });
    await json('/api/att/count', 'PUT', { title: 'Culto de domingo', groups: [{ id: 'criancas', n: 4 }] });
    const l = (await json('/api/sec/list')).j;
    expect(l.culto).toMatchObject({ id: 'cu1', tipo: 'Culto de domingo' });
    expect(l.people.map((p: SecPessoa) => p.nome)).toEqual(['Maria', 'Lucas Souza']);
    expect(JSON.stringify(l.people)).not.toContain('11999');
    expect(l.marks.nomes).toEqual(['m']);
    expect((await json('/api/att')).j.today).toMatchObject({ named: 1 });
    expect(attTotal((await json('/api/att')).j.today)).toBe(5);
  });

  it('el título escrito letra por letra no crea un culto por letra', async () => {
    const { json, portal } = await setup();
    await json('/api/sec', 'PUT', { key: portal.KEY });
    for (const t of ['C', 'Cu', 'Culto']) { await json('/api/att/count', 'PUT', { title: t }); await json('/api/sec/marks'); }
    expect(portal.cultos.length).toBe(1);
    await json('/api/sec/culto', 'POST', { tipo: 'Culto de jovens' });
    expect(portal.cultos.map(c => c.tipo)).toEqual(['C', 'Culto de jovens']);
  });

  it('marcar desde el celular (con el código) suma, y al guardar se mandan los totales', async () => {
    const { json, portal } = await setup();
    await json('/api/sec', 'PUT', { key: portal.KEY });
    const { code } = (await json('/api/att')).j;
    expect((await json('/contagem-api/sec/mark', 'POST', { code: '0000', pessoa: 'v' })).status).toBe(403);
    const r = (await json('/contagem-api/sec/mark', 'POST', { code, pessoa: 'v', sim: true })).j;
    expect(r.marks.nomes.sort()).toEqual(['m', 'v']);
    await json('/api/att/count', 'PUT', { title: 'Culto', lead: 'Pr. Ana', preach: 'Pr. João', groups: [{ id: 'visitantes', n: 2 }] });
    await wait(150);
    expect(portal.totais()).toMatchObject({ pres: 4, vis: 3, dirige: 'Pr. Ana', predica: 'Pr. João', nota: 'Culto' });
    expect(portal.totais().grupos).toContainEqual({ nombre: 'Amigos / visitantes', cantidad: 2 });
  });

  it('la foto pasa por Avivo (el celular nunca ve la clave)', async () => {
    const { json, portal, base } = await setup();
    await json('/api/sec', 'PUT', { key: portal.KEY });
    const { code } = (await json('/api/att')).j;
    const r = await fetch(`${base}/contagem-api/sec/foto/m?c=${code}`);
    expect(r.status).toBe(200);
    expect(r.headers.get('content-type')).toContain('image/jpeg');
    expect((await fetch(`${base}/contagem-api/sec/foto/m?c=0000`)).status).toBe(403);
  });

  it('desconectar borra la clave', async () => {
    const { json, portal, root } = await setup();
    await json('/api/sec', 'PUT', { key: portal.KEY });
    expect((await json('/api/sec', 'DELETE')).j).toEqual({ connected: false });
    expect(secFile(root)).not.toContain(portal.KEY);
  });
});
