// Varios OBS conectados a la vez: todos siguen conectados y uno solo (el principal) recibe las órdenes.
import { describe, it, expect, afterEach } from 'vitest';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import WebSocket from 'ws';
import { createServer, type AvivoServer } from '../src/server/server';
import type { ObsInfo, ObsState } from '../src/shared/obsBridge';

let close: (() => Promise<void>) | undefined;
let opened: WebSocket[] = [];
afterEach(async () => {
  for (const ws of opened) ws.terminate();
  opened = [];
  await close?.();
  close = undefined;
});

/** Pings lentos por defecto: las pruebas que no son de conexión muerta no dependen de ellos. */
async function start(o: { obsPingMs?: number; obsProbeMs?: number } = {}) {
  const srv = await createServer({ root: mkdtempSync(join(tmpdir(), 'avivo-')), port: 0, obsPingMs: 60_000, obsProbeMs: 60_000, ...o });
  close = srv.close;
  return srv;
}

/** `from`: dirección de salida. 127.0.0.2, 127.0.0.3… llegan al servidor como "otra máquina" (isLocal solo acepta 127.0.0.1). */
function connect(srv: AvivoServer, role: string, from?: string) {
  const ws = new WebSocket(`ws://127.0.0.1:${srv.port}/ws?role=${role}${from ? `&pin=${srv.pin}` : ''}`, from ? { localAddress: from } : {});
  opened.push(ws);
  const msgs: any[] = [];
  const obs: ObsInfo[] = [];
  let closeCode: number | null = null;
  ws.on('message', d => {
    const m = JSON.parse(String(d));
    msgs.push(m);
    if ((m.type === 'state' || m.type === 'obs') && m.obs) obs.push(m.obs);
  });
  ws.on('error', () => {});
  ws.on('close', c => { closeCode = c; });
  return {
    ws, msgs, obs,
    send: (m: unknown) => ws.send(JSON.stringify(m)),
    of: (type: string) => msgs.filter(m => m.type === type),
    code: () => closeCode,
    last: () => obs.at(-1),
    /** Corte de red: el socket sigue abierto, pero ya no lee ni contesta (tampoco los pings). */
    freeze: () => { (ws as any)._socket.pause(); },
  };
}
type Conn = ReturnType<typeof connect>;
const wait = (ms: number) => new Promise(r => setTimeout(r, ms));
async function until(f: () => boolean, ms = 2000) {
  const t = Date.now();
  while (!f()) { if (Date.now() - t > ms) throw new Error('timeout'); await wait(5); }
}

const obsState = (current: string, over: Partial<ObsState> = {}): ObsState => ({
  scenes: ['CAMERA', 'LETRAS', current], current, preview: null, studioMode: false,
  streaming: false, recording: false, streamTimeMs: 0, recordTimeMs: 0, ...over,
});
async function operator(srv: AvivoServer) {
  const op = connect(srv, 'operador');
  await until(() => op.msgs.length > 0);
  return op;
}
/** Plugin conectado, con su hello y su estado ya procesados por el servidor. */
async function plugin(srv: AvivoServer, name: string, from?: string) {
  const pl = connect(srv, 'obsplugin', from);
  await until(() => pl.of('state').length > 0);
  pl.send({ type: 'obs.hello', plugin: name, obs: '32', caps: [name] });
  pl.send({ type: 'obs.state', state: obsState(`escena ${name}`) });
  await sync(pl);
  return pl;
}
/** Espera a que el servidor haya leído todo lo que mandó esta conexión (el pong vuelve en orden). */
async function sync(c: Conn) {
  let ok = false;
  c.ws.once('pong', () => { ok = true; });
  c.ws.ping();
  await until(() => ok);
}
const MAC = '127.0.0.2', MAC2 = '127.0.0.3';
const song = { kind: 'song', title: 'Santo', slides: [{ label: 'a', lines: ['x'] }] };
const autoOn = (delayMs: number) => ({ obsAuto: { on: true, delayMs, rules: { song: { scene: 'LETRAS', ptz: { camera: 1, preset: 2 } } } } });
let seq = 0;
/** Manda una orden del Operador y dice qué plugins la recibieron. */
async function whoGets(op: Conn, ...pls: Conn[]) {
  const id = `w${++seq}`;
  op.send({ type: 'obs.cmd', id, cmd: { t: 'scene', name: 'CAMERA' } });
  await until(() => pls.some(p => p.of('obs.cmd').some(m => m.id === id)));
  await wait(30);
  const got = pls.map(p => p.of('obs.cmd').some(m => m.id === id));
  pls[got.indexOf(true)].send({ type: 'obs.result', id, ok: true });
  await until(() => op.of('obs.result').some(m => m.id === id));
  return got;
}

// macOS no trae 127.0.0.2 como dirección propia.
describe.skipIf(process.platform === 'darwin')('server: varios OBS a la vez', () => {
  it('los dos siguen conectados y reciben el estado y las órdenes comunes funcionan', async () => {
    const srv = await start();
    const a = await plugin(srv, 'A');
    const b = await plugin(srv, 'B', MAC);
    const [na, nb] = [a.of('state').length, b.of('state').length];
    b.send({ type: 'cmd', cmd: { t: 'mode', mode: 'black' } });
    await until(() => a.of('state').length > na && b.of('state').length > nb);
    expect(a.of('state').at(-1).state.mode).toBe('black');
    expect(b.of('state').at(-1).state.mode).toBe('black');
    expect([a.code(), b.code()]).toEqual([null, null]);
  });

  it('el OBS de esta PC manda aunque conecte después', async () => {
    const srv = await start();
    const op = await operator(srv);
    const mac = await plugin(srv, 'mac', MAC);
    await until(() => op.last()?.state?.current === 'escena mac');
    const pc = await plugin(srv, 'pc');
    await until(() => op.last()?.state?.current === 'escena pc');
    expect(op.last()).toMatchObject({ connected: true, plugin: 'pc', caps: ['pc'], count: 2, local: true });
    expect(await whoGets(op, mac, pc)).toEqual([false, true]);
    expect(mac.code()).toBeNull();
  });

  it('el OBS de esta PC, mientras todavía abre (sin estado), no le quita el lugar al que está trabajando', async () => {
    const srv = await start();
    const op = await operator(srv);
    const mac = await plugin(srv, 'mac', MAC);
    const pc = connect(srv, 'obsplugin');
    await until(() => pc.of('state').length > 0);
    pc.send({ type: 'obs.hello', plugin: 'pc', obs: '32', caps: [] });
    await sync(pc);
    expect(await whoGets(op, mac, pc)).toEqual([true, false]);
    pc.send({ type: 'obs.state', state: obsState('lista') });
    await until(() => op.last()?.plugin === 'pc' && op.last()?.state?.current === 'lista');
    expect(await whoGets(op, mac, pc)).toEqual([false, true]);
  });

  it('el OBS de esta PC sigue mandando cuando conecta uno de otra máquina', async () => {
    const srv = await start();
    const op = await operator(srv);
    const pc = await plugin(srv, 'pc');
    const mac = await plugin(srv, 'mac', MAC);
    await until(() => op.last()?.count === 2);
    expect(op.last()?.plugin).toBe('pc');
    expect(await whoGets(op, mac, pc)).toEqual([false, true]);
  });

  it('entre iguales, el segundo no le quita el lugar al primero', async () => {
    const srv = await start();
    const op = await operator(srv);
    const a = await plugin(srv, 'A', MAC);
    const b = await plugin(srv, 'B', MAC2);
    expect(await whoGets(op, a, b)).toEqual([true, false]);
    const c = await plugin(srv, 'C');
    const d = await plugin(srv, 'D');
    expect(await whoGets(op, a, b, c, d)).toEqual([false, false, true, false]);
  });

  it('las escenas automáticas y las cámaras van solo al principal', async () => {
    const srv = await start();
    srv.store.saveSettings(autoOn(0));
    const op = await operator(srv);
    const pc = await plugin(srv, 'pc');
    const mac = await plugin(srv, 'mac', MAC);
    op.send({ type: 'cmd', cmd: { t: 'show', item: song, index: 0 } });
    await until(() => pc.of('obs.cmd').length === 2);
    await wait(50);
    expect(mac.of('obs.cmd')).toHaveLength(0);
  });

  it('hello, state y result del secundario no llegan al Operador, pero se recuerdan', async () => {
    const srv = await start();
    const op = await operator(srv);
    const pc = await plugin(srv, 'pc');
    const mac = await plugin(srv, 'mac', MAC);
    op.send({ type: 'obs.cmd', id: 'x', cmd: { t: 'record', on: true } });
    await until(() => pc.of('obs.cmd').length === 1);
    const n = op.msgs.length;
    mac.send({ type: 'obs.state', state: obsState('nueva mac', { streaming: true }) });
    mac.send({ type: 'obs.result', id: 'x', ok: false, error: 'soy el otro' });
    await sync(mac);
    await wait(30);
    expect(op.msgs.length).toBe(n);
    pc.send({ type: 'obs.result', id: 'x', ok: true });
    await until(() => op.of('obs.result').length === 1);
    expect(op.of('obs.result')[0]).toMatchObject({ id: 'x', ok: true });
    pc.ws.close();
    await until(() => op.last()?.plugin === 'mac');
    expect(op.last()).toMatchObject({ connected: true, caps: ['mac'], count: 1, local: false, state: { current: 'nueva mac', streaming: true } });
  });

  it('al irse el principal sigue primero el de esta PC y después el más antiguo, sin estado vacío en medio', async () => {
    const srv = await start();
    const op = await operator(srv);
    const pc = await plugin(srv, 'pc');
    const a = await plugin(srv, 'A', MAC);
    const b = await plugin(srv, 'B', MAC2);
    const pc2 = await plugin(srv, 'pc2');
    const from = op.obs.length;
    pc.ws.close();
    await until(() => op.last()?.plugin === 'pc2');
    pc2.ws.close();
    await until(() => op.last()?.plugin === 'A');
    expect(op.obs.slice(from).every(o => o.connected && o.state)).toBe(true);
    expect(await whoGets(op, a, b)).toEqual([true, false]);
    a.ws.close();
    await until(() => op.last()?.plugin === 'B');
    b.ws.close();
    await until(() => op.last()?.connected === false);
    expect(op.last()).toMatchObject({ state: null, caps: [] });
  });

  it('cambio de principal: la orden pendiente falla, la escena automática se cancela y ningún OBS cambia de escena', async () => {
    const srv = await start();
    srv.store.saveSettings(autoOn(120));
    const op = await operator(srv);
    const mac = await plugin(srv, 'mac', MAC);
    op.send({ type: 'cmd', cmd: { t: 'show', item: song, index: 0 } }); // deja la escena LETRAS esperando 120 ms
    op.send({ type: 'obs.cmd', id: 'p1', cmd: { t: 'record', on: true } });
    await until(() => mac.of('obs.cmd').length === 2); // posición de cámara + grabar
    const pc = await plugin(srv, 'pc');
    await until(() => op.of('obs.result').length === 1);
    expect(op.of('obs.result')[0]).toMatchObject({ id: 'p1', ok: false });
    mac.send({ type: 'obs.result', id: 'p1', ok: true }); // tarde: ya no cuenta
    await wait(250);
    expect(op.of('obs.result')).toHaveLength(1);
    expect(mac.of('obs.cmd')).toHaveLength(2);
    expect(pc.of('obs.cmd')).toHaveLength(0);
    // Y al irse, lo mismo.
    op.send({ type: 'obs.cmd', id: 'p2', cmd: { t: 'record', on: true } });
    await until(() => pc.of('obs.cmd').length === 1);
    pc.ws.close();
    await until(() => op.of('obs.result').length === 2);
    expect(op.of('obs.result')[1]).toMatchObject({ id: 'p2', ok: false, error: 'OBS desconectado' });
    await wait(200);
    expect(mac.of('obs.cmd')).toHaveLength(2);
  });

  it('conexión muerta: los pings la sacan y sigue el otro', async () => {
    const srv = await start({ obsPingMs: 60 });
    const op = await operator(srv);
    const pc = await plugin(srv, 'pc');
    const mac = await plugin(srv, 'mac', MAC);
    await wait(400); // los que contestan no se caen
    expect([pc.code(), mac.code(), op.last()?.plugin]).toEqual([null, null, 'pc']);
    pc.freeze();
    await until(() => op.last()?.plugin === 'mac');
    expect(op.last()?.count).toBe(1);
  });

  it('un secundario dormido no afecta al principal y se saca solo', async () => {
    const srv = await start({ obsPingMs: 60 });
    const op = await operator(srv);
    const pc = await plugin(srv, 'pc');
    const mac = await plugin(srv, 'mac', MAC);
    mac.freeze();
    expect(await whoGets(op, pc, mac)).toEqual([true, false]);
    await until(() => op.last()?.count === 1);
    expect(op.last()?.plugin).toBe('pc');
    expect(pc.code()).toBeNull();
  });

  it('el mismo OBS vuelve tras un corte con el socket viejo a medio abrir: recupera su lugar antes que los demás', async () => {
    const srv = await start({ obsProbeMs: 50 });
    const op = await operator(srv);
    const old = await plugin(srv, 'A viejo', MAC);
    const other = await plugin(srv, 'B', MAC2);
    old.freeze();
    const back = await plugin(srv, 'A nuevo', MAC);
    await until(() => op.last()?.plugin === 'A nuevo');
    expect(op.last()?.count).toBe(2);
    expect(await whoGets(op, other, back)).toEqual([false, true]);
  });

  it('dos OBS detrás de la misma dirección conviven', async () => {
    const srv = await start({ obsProbeMs: 40 });
    const op = await operator(srv);
    const a = await plugin(srv, 'A', MAC);
    const b = await plugin(srv, 'B', MAC);
    await wait(250);
    expect([a.code(), b.code()]).toEqual([null, null]);
    expect(await whoGets(op, a, b)).toEqual([true, false]);
    a.ws.close();
    await until(() => op.last()?.plugin === 'B');
  });

  it('chat con dos plugins: cada uno recibe cada mensaje una sola vez', async () => {
    const srv = await start();
    const op = await operator(srv);
    const a = await plugin(srv, 'A');
    const b = await plugin(srv, 'B', MAC);
    a.send({ type: 'chat.send', text: 'uno' });
    await until(() => b.of('chat.msg').length === 1);
    b.send({ type: 'chat.send', text: 'dos' });
    op.send({ type: 'chat.send', text: 'tres' });
    await until(() => [op, a, b].every(c => c.of('chat.msg').length >= 3));
    await wait(50);
    for (const c of [op, a, b]) {
      expect(c.of('chat.msg').map(m => m.msg.text).sort()).toEqual(['dos', 'tres', 'uno']);
      expect(c.of('chat.history')).toHaveLength(1);
    }
    a.ws.close();
    await until(() => op.last()?.plugin === 'B');
    op.send({ type: 'chat.send', text: 'cuatro' });
    await until(() => b.of('chat.msg').length === 4);
  });

  it('obs.auto de un secundario sigue valiendo (es el mismo interruptor) y llega a todos', async () => {
    const srv = await start();
    const op = await operator(srv);
    const pc = await plugin(srv, 'pc');
    const mac = await plugin(srv, 'mac', MAC);
    mac.send({ type: 'obs.auto', on: true });
    await until(() => [op, pc, mac].every(c => c.last()?.autoOn === true));
    expect(op.last()?.plugin).toBe('pc');
  });

  it('tope por tipo: el de más se cierra con 4002 sin recibir nada, y el de esta PC siempre entra', async () => {
    const srv = await start();
    const op = await operator(srv);
    for (let i = 0; i < 8; i++) await plugin(srv, `r${i}`, MAC);
    const extra = connect(srv, 'obsplugin', MAC2);
    await until(() => extra.code() !== null);
    expect(extra.code()).toBe(4002);
    expect(extra.msgs).toHaveLength(0); // sin estado, el plugin no llega a decir "conectado"
    const pc = await plugin(srv, 'pc');
    expect(pc.code()).toBeNull();
    await until(() => op.last()?.plugin === 'pc' && op.last()?.count === 9);
  });
});
