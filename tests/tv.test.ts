import { describe, it, expect, afterEach } from 'vitest';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import WebSocket from 'ws';
import { createServer } from '../src/server/server';
import { createTv } from '../src/server/tv';
import { cleanTvField, cleanTvId, nextOrder, parseTvCmd, tvScreenLabel, TV_FORGET_MS, TV_ONLINE_MS, type TvInfo } from '../src/shared/tv';

const tr = (pt: string) => pt;

describe('tv: ayudas', () => {
  it('acepta solo órdenes válidas', () => {
    expect(parseTvCmd({ screen: 'palco', link: 'proyeccion' })).toEqual({ screen: 'palco', link: 'proyeccion' });
    expect(parseTvCmd({ screen: 'palco', link: '../x' })).toEqual({ screen: 'palco' });
    expect(parseTvCmd({ screen: 'hdmi', link: 'texto' })).toEqual({ screen: 'hdmi' });
    expect(parseTvCmd({ vol: 'up' })).toEqual({ vol: 'up' });
    expect(parseTvCmd({ vol: 'max' })).toBeNull();
    expect(parseTvCmd({ screen: 'youtube' })).toBeNull();
    expect(parseTvCmd(null)).toBeNull();
  });

  it('id del televisor; sin id es el de INJ TV 0.7', () => {
    expect(cleanTvId('a1b2c3d4e5f6')).toBe('a1b2c3d4e5f6');
    expect(cleanTvId('A1')).toBe('tv');
    expect(cleanTvId(undefined)).toBe('tv');
  });

  it('limpia lo que manda el televisor', () => {
    expect(cleanTvField('Aiwa <script>')).toBe('Aiwa script');
    expect(cleanTvField('x'.repeat(80))?.length).toBe(40);
    expect(cleanTvField('   ')).toBeUndefined();
    expect(cleanTvField(5)).toBeUndefined();
  });

  it('seq siempre crece, aunque el reloj no avance', () => {
    const a = nextOrder(null, { screen: 'palco' }, 1000);
    const b = nextOrder(a, { screen: 'hdmi' }, 1000);
    const c = nextOrder(b, { vol: 'mute' }, 500);
    expect([a.seq, b.seq, c.seq]).toEqual([1000, 1001, 1002]);
    expect(c).toEqual({ vol: 'mute', seq: 1002 });
  });

  it('nombra la pantalla', () => {
    expect(tvScreenLabel('palco', tr)).toBe('Palco');
    expect(tvScreenLabel('hdmi', tr)).toBe('HDMI');
    expect(tvScreenLabel('netflix', tr)).toBe('Outra tela');
    expect(tvScreenLabel(undefined, tr)).toBe('');
  });
});

describe('tv: varios televisores en el servidor', () => {
  it('cada uno con su estado; desconectado tras el silencio; avisa solo si cambia', () => {
    let now = 10_000;
    const seen: TvInfo[][] = [];
    const tv = createTv(l => seen.push(l), { clock: () => now });
    expect(tv.poll({ id: 'aaaa1111', screen: 'palco', link: 'texto', v: '0.8', name: 'Aiwa', vol: '40', muted: '0' })).toEqual({ seq: 0, screen: null });
    tv.poll({ id: 'bbbb2222', screen: 'hdmi', name: 'Sala' });
    expect(tv.list()).toEqual([
      { id: 'aaaa1111', name: 'Aiwa', online: true, screen: 'palco', link: 'texto', version: '0.8', vol: 40, muted: false },
      { id: 'bbbb2222', name: 'Sala', online: true, screen: 'hdmi' },
    ]);
    const n = seen.length;
    tv.poll({ id: 'bbbb2222', screen: 'hdmi', name: 'Sala' });
    expect(seen.length).toBe(n);
    now += TV_ONLINE_MS + 1;
    tv.poll({ id: 'aaaa1111', screen: 'palco', link: 'texto', v: '0.8', name: 'Aiwa', vol: '40', muted: '0' });
    tv.tick();
    expect(tv.list().map(t => t.online)).toEqual([true, false]);
  });

  it('la orden va solo al televisor elegido, con link o volumen', () => {
    let now = 5000;
    const tv = createTv(() => {}, { clock: () => now });
    tv.poll({ id: 'aaaa1111' });
    tv.poll({ id: 'bbbb2222' });
    expect(tv.order('zzzz9999', { screen: 'hdmi' })).toBeNull();
    const o = tv.order('aaaa1111', { screen: 'palco', link: 'proyeccion' })!;
    now += 10;
    expect(tv.poll({ id: 'aaaa1111' })).toEqual({ seq: o.seq, screen: 'palco', link: 'proyeccion' });
    expect(tv.poll({ id: 'bbbb2222' })).toEqual({ seq: 0, screen: null });
    tv.order('aaaa1111', { vol: 'down' });
    expect(tv.poll({ id: 'aaaa1111' })).toMatchObject({ screen: null, vol: 'down' });
  });

  it('con since: todas las órdenes nuevas, sin que se pisen', () => {
    const now = 5000;
    const tv = createTv(() => {}, { clock: () => now });
    tv.poll({ id: 'aaaa1111' });
    const a = tv.order('aaaa1111', { screen: 'palco', link: 'texto' })!;
    const b = tv.order('aaaa1111', { vol: 'up' })!;
    const r = tv.poll({ id: 'aaaa1111', since: '0' });
    expect(r.seq).toBe(b.seq);
    expect(r.orders).toEqual([a, b]);
    expect(tv.poll({ id: 'aaaa1111', since: String(a.seq) }).orders).toEqual([b]);
    expect(tv.poll({ id: 'aaaa1111', since: String(b.seq) }).orders).toEqual([]);
  });

  it('el nombre del Operador se guarda y gana; sin nombre propio se olvida tras un rato', () => {
    let now = 1000;
    let saved: Record<string, string> = {};
    const tv = createTv(() => {}, { clock: () => now, saveNames: n => { saved = n; } });
    tv.poll({ id: 'aaaa1111', name: 'Televisor' });
    tv.poll({ id: 'bbbb2222', name: 'Televisor' });
    tv.rename('aaaa1111', 'Entrada');
    expect(saved).toEqual({ aaaa1111: 'Entrada' });
    tv.poll({ id: 'aaaa1111', name: 'Televisor' });
    expect(tv.list()[0].name).toBe('Entrada');
    now += TV_FORGET_MS + 1;
    tv.tick();
    expect(tv.list().map(t => t.id)).toEqual(['aaaa1111']); // apagado pero con nombre: sigue
    tv.forget('aaaa1111');
    expect(tv.list()).toEqual([]);
    expect(saved).toEqual({});

    const again = createTv(() => {}, { names: { cccc3333: 'Crianças' } });
    expect(again.list()).toEqual([{ id: 'cccc3333', name: 'Crianças', online: false }]);
  });

  it('INJ TV 0.7 (sin id) entra como "tv"', () => {
    const tv = createTv(() => {});
    tv.poll({ screen: 'inicio', v: '0.7' });
    expect(tv.list()[0]).toMatchObject({ id: 'tv', online: true, version: '0.7' });
  });
});

let close: (() => Promise<void>) | undefined;
afterEach(async () => { await close?.(); close = undefined; });

function connect(port: number, role: string) {
  const ws = new WebSocket(`ws://127.0.0.1:${port}/ws?role=${role}`);
  const msgs: any[] = [];
  ws.on('message', d => msgs.push(JSON.parse(String(d))));
  return { ws, msgs, tv: () => msgs.filter(m => m.type === 'tv'), states: () => msgs.filter(m => m.type === 'state') };
}
const wait = (ms: number) => new Promise(r => setTimeout(r, ms));
async function until(f: () => boolean, ms = 1500) {
  const t = Date.now();
  while (!f()) { if (Date.now() - t > ms) throw new Error('timeout'); await wait(5); }
}

describe('tv: por la red', () => {
  it('el televisor pregunta, el Operador lo ve, le pone nombre y le manda órdenes', async () => {
    const root = mkdtempSync(join(tmpdir(), 'avivo-'));
    const srv = await createServer({ root, port: 0 });
    close = srv.close;
    const base = `http://127.0.0.1:${srv.port}/api/tv`;
    const op = connect(srv.port, 'operador');
    await until(() => op.tv().length > 0);
    expect(op.tv()[0].tvs).toEqual([]);

    expect(await (await fetch(`${base}?id=aaaa1111&screen=inicio&v=0.8&name=Aiwa&vol=30&muted=0`)).json()).toEqual({ seq: 0, screen: null });
    await until(() => op.tv().some(m => m.tvs.length === 1));
    expect(op.tv().at(-1).tvs[0]).toMatchObject({ id: 'aaaa1111', online: true, screen: 'inicio', vol: 30 });

    op.ws.send(JSON.stringify({ type: 'tv.rename', id: 'aaaa1111', name: 'Entrada' }));
    op.ws.send(JSON.stringify({ type: 'tv.cmd', id: 'aaaa1111', screen: 'palco', link: 'texto' }));
    await until(() => op.tv().some(m => m.tvs[0]?.name === 'Entrada'));
    const next = await (await fetch(`${base}?id=aaaa1111&screen=inicio`)).json();
    expect(next).toMatchObject({ screen: 'palco', link: 'texto' });
    expect(next.seq).toBeGreaterThan(0);
    expect(srv.store.app().tvNames).toEqual({ aaaa1111: 'Entrada' });
  });

  it('una pantalla (proyector) no puede mandar órdenes y lo inválido se ignora', async () => {
    const srv = await createServer({ root: mkdtempSync(join(tmpdir(), 'avivo-')), port: 0 });
    close = srv.close;
    const base = `http://127.0.0.1:${srv.port}/api/tv?id=aaaa1111`;
    await fetch(base);
    const pr = connect(srv.port, 'proyector');
    const op = connect(srv.port, 'operador');
    await until(() => pr.states().length > 0 && op.tv().length > 0);
    expect(pr.tv().length).toBe(0); // solo el Operador recibe los televisores
    pr.ws.send(JSON.stringify({ type: 'tv.cmd', id: 'aaaa1111', screen: 'hdmi' }));
    op.ws.send(JSON.stringify({ type: 'tv.cmd', id: 'aaaa1111', screen: 'netflix' }));
    op.ws.send(JSON.stringify({ type: 'tv.cmd', screen: 'hdmi' }));
    await wait(80);
    expect(await (await fetch(base)).json()).toEqual({ seq: 0, screen: null });
  });
});
