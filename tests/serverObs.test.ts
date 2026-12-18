import { describe, it, expect, afterEach } from 'vitest';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import WebSocket from 'ws';
import { createServer, needsPin } from '../src/server/server';
import type { ObsInfo, ObsState } from '../src/shared/obsBridge';

let close: (() => Promise<void>) | undefined;
afterEach(async () => { await close?.(); close = undefined; });

async function start() {
  const srv = await createServer({ root: mkdtempSync(join(tmpdir(), 'avivo-')), port: 0 });
  close = srv.close;
  return srv;
}

function connect(port: number, q: string) {
  const ws = new WebSocket(`ws://127.0.0.1:${port}/ws?${q}`);
  const msgs: any[] = [];
  const obs: ObsInfo[] = [];
  let closeCode: number | null = null;
  ws.on('message', d => {
    const m = JSON.parse(String(d));
    msgs.push({ ...m, at: Date.now() });
    if ((m.type === 'state' || m.type === 'obs') && m.obs) obs.push(m.obs);
  });
  ws.on('close', c => { closeCode = c; });
  const send = (m: unknown) => ws.send(JSON.stringify(m));
  const of = (type: string) => msgs.filter(m => m.type === type);
  return { ws, msgs, obs, send, of, code: () => closeCode };
}
const wait = (ms: number) => new Promise(r => setTimeout(r, ms));
async function until(f: () => boolean, ms = 1000) {
  const t = Date.now();
  while (!f()) { if (Date.now() - t > ms) throw new Error('timeout'); await wait(5); }
}

const obsState = (over: Partial<ObsState> = {}): ObsState => ({
  scenes: ['CAMERA', 'CAMERA COM LETRAS', 'Oração'], current: 'CAMERA', preview: null, studioMode: false,
  streaming: false, recording: false, streamTimeMs: 0, recordTimeMs: 0, ...over,
});

async function withPlugin(port: number, state: ObsState = obsState()) {
  const op = connect(port, 'role=operador');
  const pl = connect(port, 'role=obsplugin');
  await until(() => op.msgs.length > 0 && pl.msgs.length > 0);
  pl.send({ type: 'obs.hello', plugin: '0.1.0', obs: '31.0.0', caps: ['scenes', 'ptz'] });
  pl.send({ type: 'obs.state', state });
  await until(() => op.obs.at(-1)?.state?.current === state.current);
  return { op, pl };
}

const song = { kind: 'song', title: 'Santo', slides: [{ label: 'a', lines: ['x'] }, { label: 'b', lines: ['y'] }] };

describe('server: plugin de OBS', () => {
  it('plugin local entra sin PIN y su obs.hello/obs.state llega al operador', async () => {
    const { port } = await start();
    const { op, pl } = await withPlugin(port, obsState({ current: 'Oração' }));
    const last = op.obs.at(-1)!;
    expect(last.connected).toBe(true);
    expect(last.state?.current).toBe('Oração');
    expect(last.caps).toEqual(['scenes', 'ptz']);
    expect(pl.code()).toBeNull();
  });

  it('obs.state va aparte: solo al operador, sin eco al plugin ni a las pantallas, y sin repetir', async () => {
    const { port } = await start();
    const { op, pl } = await withPlugin(port);
    const proj = connect(port, 'role=proyector');
    await until(() => proj.msgs.length > 0);
    const [opState, plMsgs, projMsgs, opObs] = [op.of('state').length, pl.msgs.length, proj.msgs.length, op.of('obs').length];
    pl.send({ type: 'obs.state', state: obsState({ streaming: true, streamTimeMs: 1000 }) });
    pl.send({ type: 'obs.state', state: obsState({ streaming: true, streamTimeMs: 1000 }) }); // igual: no se reenvía
    pl.send({ type: 'obs.state', state: obsState({ streaming: true, streamTimeMs: 2000 }) });
    await until(() => op.obs.at(-1)?.state?.streamTimeMs === 2000);
    await wait(50);
    expect(op.of('obs').length - opObs).toBe(2);
    expect(op.of('state').length).toBe(opState);
    expect(pl.msgs.length).toBe(plMsgs);
    expect(proj.msgs.length).toBe(projMsgs);
  });

  it('obs.auto sigue llegando al plugin en el state completo (el dock lee autoOn)', async () => {
    const { port } = await start();
    const { pl } = await withPlugin(port);
    pl.send({ type: 'obs.auto', on: true });
    await until(() => pl.of('state').some(m => m.obs?.autoOn === true));
  });

  it('el campo obs no cambia state.rev', async () => {
    const { port } = await start();
    const op = connect(port, 'role=operador');
    await until(() => op.of('state').length > 0);
    const pl = connect(port, 'role=obsplugin');
    await until(() => pl.msgs.length > 0);
    pl.send({ type: 'obs.state', state: obsState() });
    await until(() => op.obs.at(-1)?.state != null);
    expect(op.of('state').every(m => m.state.rev === 0)).toBe(true);
  });

  it('al cerrar el plugin, obs.connected vuelve a false', async () => {
    const { port } = await start();
    const { op, pl } = await withPlugin(port);
    pl.ws.close();
    await until(() => op.obs.at(-1)?.connected === false);
    expect(op.obs.at(-1)?.state).toBeNull();
  });

  it('un plugin nuevo no cierra al anterior ni le quita las órdenes', async () => {
    const { port } = await start();
    const { op, pl } = await withPlugin(port);
    const pl2 = connect(port, 'role=obsplugin');
    await until(() => pl2.msgs.length > 0);
    op.send({ type: 'obs.cmd', id: 'x1', cmd: { t: 'scene', name: 'CAMERA' } });
    await until(() => pl.of('obs.cmd').length === 1);
    await wait(50);
    expect(pl2.of('obs.cmd')).toHaveLength(0);
    expect([pl.code(), pl2.code()]).toEqual([null, null]);
    expect(op.obs.at(-1)?.connected).toBe(true);
  });

  it('obs.cmd del operador llega al plugin con id y el resultado vuelve al operador', async () => {
    const { port } = await start();
    const { op, pl } = await withPlugin(port);
    op.send({ type: 'obs.cmd', id: 'c1', cmd: { t: 'scene', name: 'Oração' } });
    await until(() => pl.of('obs.cmd').length === 1);
    const got = pl.of('obs.cmd')[0];
    expect(got.id).toBe('c1');
    expect(got.cmd).toEqual({ t: 'scene', name: 'Oração' });
    pl.send({ type: 'obs.result', id: 'c1', ok: true });
    await until(() => op.of('obs.result').length === 1);
    expect(op.of('obs.result')[0]).toMatchObject({ id: 'c1', ok: true });
  });

  it('obs.cmd ptzFocus del operador llega al plugin', async () => {
    const { port } = await start();
    const { op, pl } = await withPlugin(port);
    const cmd = { t: 'ptzFocus', camera: 1, dir: 1, speed: 3 };
    op.send({ type: 'obs.cmd', id: 'f1', cmd });
    await until(() => pl.of('obs.cmd').length === 1);
    expect(pl.of('obs.cmd')[0].cmd).toEqual(cmd);
  });

  it('obs.cmd de role=remoto con PIN se rechaza', async () => {
    const srv = await start();
    const { pl } = await withPlugin(srv.port);
    const rem = connect(srv.port, `role=remoto&pin=${srv.pin}`);
    await until(() => rem.msgs.length > 0);
    rem.send({ type: 'obs.cmd', id: 'r1', cmd: { t: 'scene', name: 'Oração' } });
    await until(() => rem.of('obs.result').length === 1);
    expect(rem.of('obs.result')[0]).toMatchObject({ id: 'r1', ok: false });
    await wait(100);
    expect(pl.of('obs.cmd')).toHaveLength(0);
  });

  it('obs.cmd de una pantalla (proyector) se rechaza', async () => {
    const { port } = await start();
    const { pl } = await withPlugin(port);
    const pr = connect(port, 'role=proyector');
    await until(() => pr.msgs.length > 0);
    pr.send({ type: 'obs.cmd', id: 'p1', cmd: { t: 'stream', on: false, confirm: true } });
    await until(() => pr.of('obs.result').length === 1);
    expect(pr.of('obs.result')[0].ok).toBe(false);
    await wait(50);
    expect(pl.of('obs.cmd')).toHaveLength(0);
  });

  it('obs.cmd inválido se rechaza', async () => {
    const { port } = await start();
    const { op, pl } = await withPlugin(port);
    op.send({ type: 'obs.cmd', id: 'b1', cmd: { t: 'rm -rf' } });
    await until(() => op.of('obs.result').length === 1);
    expect(op.of('obs.result')[0]).toMatchObject({ id: 'b1', ok: false });
    expect(pl.of('obs.cmd')).toHaveLength(0);
  });

  it('stream off sin confirm se rechaza; con confirm:true pasa', async () => {
    const { port } = await start();
    const { op, pl } = await withPlugin(port);
    op.send({ type: 'obs.cmd', id: 's1', cmd: { t: 'stream', on: false } });
    await until(() => op.of('obs.result').length === 1);
    expect(op.of('obs.result')[0]).toMatchObject({ id: 's1', ok: false });
    expect(pl.of('obs.cmd')).toHaveLength(0);
    op.send({ type: 'obs.cmd', id: 's2', cmd: { t: 'stream', on: false, confirm: true } });
    await until(() => pl.of('obs.cmd').length === 1);
    expect(pl.of('obs.cmd')[0]).toMatchObject({ id: 's2', cmd: { t: 'stream', on: false, confirm: true } });
  });

  it("sin plugin conectado, obs.cmd → ok:false, error 'OBS no conectado'", async () => {
    const { port } = await start();
    const op = connect(port, 'role=operador');
    await until(() => op.msgs.length > 0);
    expect(op.obs.at(-1)?.connected).toBe(false);
    op.send({ type: 'obs.cmd', id: 'n1', cmd: { t: 'scene', name: 'CAMERA' } });
    await until(() => op.of('obs.result').length === 1);
    expect(op.of('obs.result')[0]).toMatchObject({ id: 'n1', ok: false, error: 'OBS no conectado' });
  });

  it('escenas automáticas: show de canción cambia la escena; next del mismo tipo no', async () => {
    const srv = await start();
    srv.store.saveSettings({ obsAuto: { on: true, delayMs: 0, rules: { song: { scene: 'CAMERA COM LETRAS' } } } });
    const { op, pl } = await withPlugin(srv.port, obsState({ current: 'CAMERA', scenes: ['CAMERA', 'CAMERA COM LETRAS'] }));
    op.send({ type: 'cmd', cmd: { t: 'show', item: song, index: 0 } });
    await until(() => pl.of('obs.cmd').length === 1);
    expect(pl.of('obs.cmd')[0].cmd).toEqual({ t: 'scene', name: 'CAMERA COM LETRAS' });
    op.send({ type: 'cmd', cmd: { t: 'next' } });
    await wait(200);
    expect(pl.of('obs.cmd')).toHaveLength(1);
  });

  it('escenas automáticas: no actúan si obsAuto.on es false', async () => {
    const srv = await start();
    srv.store.saveSettings({ obsAuto: { on: false, delayMs: 0, rules: { song: { scene: 'CAMERA COM LETRAS' } } } });
    const { op, pl } = await withPlugin(srv.port);
    op.send({ type: 'cmd', cmd: { t: 'show', item: song, index: 0 } });
    await wait(150);
    expect(pl.of('obs.cmd')).toHaveLength(0);
  });

  it('ptz va antes que la escena con delayMs', async () => {
    const srv = await start();
    srv.store.saveSettings({ obsAuto: { on: true, delayMs: 100, rules: { song: { scene: 'CAMERA COM LETRAS', ptz: { camera: 1, preset: 2 } } } } });
    const { op, pl } = await withPlugin(srv.port);
    op.send({ type: 'cmd', cmd: { t: 'show', item: song, index: 0 } });
    await until(() => pl.of('obs.cmd').length === 2, 1000);
    const [a, b] = pl.of('obs.cmd');
    expect(a.cmd).toEqual({ t: 'ptzPreset', camera: 1, preset: 2 });
    expect(b.cmd).toEqual({ t: 'scene', name: 'CAMERA COM LETRAS' });
    expect(b.at - a.at).toBeGreaterThanOrEqual(90);
  });

  it('un cambio de tipo cancela la escena pendiente', async () => {
    const srv = await start();
    srv.store.saveSettings({ obsAuto: { on: true, delayMs: 150, rules: { song: { scene: 'CAMERA COM LETRAS' } } } });
    const { op, pl } = await withPlugin(srv.port);
    op.send({ type: 'cmd', cmd: { t: 'show', item: song, index: 0 } });
    await wait(20);
    op.send({ type: 'cmd', cmd: { t: 'mode', mode: 'black' } });
    await wait(250);
    expect(pl.of('obs.cmd')).toHaveLength(0);
  });

  it('un cambio manual de escena durante delayMs cancela la escena automática', async () => {
    const srv = await start();
    srv.store.saveSettings({ obsAuto: { on: true, delayMs: 150, rules: { song: { scene: 'CAMERA COM LETRAS' } } } });
    const { op, pl } = await withPlugin(srv.port);
    op.send({ type: 'cmd', cmd: { t: 'show', item: song, index: 0 } });
    await wait(20);
    pl.send({ type: 'obs.state', state: obsState({ current: 'Oração' }) });
    await wait(250);
    expect(pl.of('obs.cmd')).toHaveLength(0);
  });

  it('obs.state con la misma escena no cancela la escena automática', async () => {
    const srv = await start();
    srv.store.saveSettings({ obsAuto: { on: true, delayMs: 100, rules: { song: { scene: 'CAMERA COM LETRAS' } } } });
    const { op, pl } = await withPlugin(srv.port);
    op.send({ type: 'cmd', cmd: { t: 'show', item: song, index: 0 } });
    await wait(20);
    pl.send({ type: 'obs.state', state: obsState({ streaming: true }) });
    await until(() => pl.of('obs.cmd').length === 1, 1000);
    expect(pl.of('obs.cmd')[0].cmd).toEqual({ t: 'scene', name: 'CAMERA COM LETRAS' });
  });

  it('obs.auto del plugin guarda settings.obsAuto.on y el operador recibe obs.autoOn===true', async () => {
    const srv = await start();
    const { op, pl } = await withPlugin(srv.port);
    expect(op.obs.at(-1)?.autoOn).toBe(false);
    pl.send({ type: 'obs.auto', on: true });
    await until(() => op.obs.at(-1)?.autoOn === true);
    expect((srv.store.getSettings().obsAuto as { on: boolean }).on).toBe(true);
  });

  it('obs.auto de otro rol (operador) no cambia nada', async () => {
    const srv = await start();
    const { op } = await withPlugin(srv.port);
    op.send({ type: 'obs.auto', on: true });
    op.send({ type: 'obs.state', state: obsState({ current: 'falso' }) });
    await wait(100);
    expect(srv.store.getSettings().obsAuto).toBeUndefined();
    expect(op.obs.at(-1)?.state?.current).toBe('CAMERA');
  });

  it('obs.state con destinations llega igual al operador y no cambia lo demás', async () => {
    const { port } = await start();
    const { op } = await withPlugin(port, obsState({
      streaming: true,
      destinations: [{ id: 'mrtmp-1', name: 'YOUTUBE NACIONAL', platform: 'youtube', state: 'live', attempt: 0, error: '' }],
    }));
    expect(op.obs.at(-1)?.state?.destinations?.[0]?.state).toBe('live');
    expect(op.obs.at(-1)?.state?.current).toBe('CAMERA');
    expect(op.obs.at(-1)?.connected).toBe(true);
  });
});

describe('needsPin', () => {
  it('pide PIN a roles desconocidos desde otra máquina', () => {
    expect(needsPin('hacker', false)).toBe(true);
    expect(needsPin('obsplugin', false)).toBe(true);
    expect(needsPin('obsplugin', true)).toBe(false);
    expect(needsPin('proyector', false)).toBe(false);
    expect(needsPin('remoto', true)).toBe(true);
    expect(needsPin('operador', true)).toBe(false);
    expect(needsPin('operador', false)).toBe(true);
  });
});
