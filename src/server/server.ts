import { randomBytes } from 'node:crypto';
import express from 'express';
import { createServer as httpServer, type IncomingMessage } from 'node:http';
import { networkInterfaces, hostname } from 'node:os';
import { startMdns, cleanName, type Mdns } from './mdns';
import { existsSync, readFileSync, writeFile } from 'node:fs';
import { join } from 'node:path';
import { parseAudioLevel } from '../shared/audioReactive';
import { WebSocketServer, type WebSocket } from 'ws';
import QRCode from 'qrcode';
import { parseRequest, type SalaState } from '../shared/sala';
import { apiAction } from '../shared/httpApi';
import { initialState, reduce, timerDisplayMs } from '../shared/live';
import { hasOnAir } from '../shared/screen';
import { mediaShouldEnd } from '../shared/media';
import type { Command, LiveState } from '../shared/types';
import { Store, newId } from './store';
import { getPin, createPinLimiter, PIN_LOCK_MSG } from './pin';
import { publishEdited } from './bank';
import { classifyOnAir, planAuto, isObsCmd, DEFAULT_OBS_AUTO, type ObsAutoSettings, type ObsCmd, type ObsInfo, type ObsState, type OnAirKind } from '../shared/obsBridge';

export interface ServerOptions { root: string; port: number; host?: string; now?: () => number; staticDir?: string; resourcesDir?: string; version?: string }
export interface AvivoServer {
  port: number;
  pin: string;
  store: Store;
  lanUrl: string;
  getState(): LiveState;
  dispatch(cmd: Command): void;
  close(): Promise<void>;
}
/** Módulos que agregan rutas (Biblia, importadores…). */
export type RouteModule = (app: express.Express, ctx: { store: Store; opts: ServerOptions }) => void;
const modules: RouteModule[] = [];
export function registerRoutes(m: RouteModule) { modules.push(m); }
/** Otras conexiones WebSocket propias de un módulo (p. ej. el sonido de las salidas NDI: /ndi-audio). */
type UpgradeHandler = (req: IncomingMessage, socket: import('node:stream').Duplex, head: Buffer) => void;
const upgrades = new Map<string, UpgradeHandler>();
export function registerUpgrade(path: string, h: UpgradeHandler) { upgrades.set(path, h); }

const DISPLAY_ROLES = new Set(['proyector', 'obs', 'escenario', 'link']);

/** ¿Esta conexión necesita el PIN? El remoto siempre; cualquier rol que pueda mandar (no es una pantalla), si viene de otra máquina. */
export function needsPin(role: string, local: boolean): boolean {
  if (role === 'remoto') return true;
  return !DISPLAY_ROLES.has(role) && !local;
}

export function isLocal(addr?: string | null) {
  return !!addr && (addr === '127.0.0.1' || addr === '::1' || addr === '::ffff:127.0.0.1');
}
/** IPs de esta máquina en la red (Wi-Fi o cable). Primero las de red de casa/iglesia; las virtuales (WSL, VirtualBox…) al final. */
export function lanIps(): string[] {
  const out: { ip: string; score: number }[] = [];
  for (const [name, list] of Object.entries(networkInterfaces())) {
    for (const i of list ?? []) {
      if (i.family !== 'IPv4' || i.internal || i.address.startsWith('169.254.')) continue;
      const virtual = /vethernet|virtual|vmware|vbox|wsl|hyper-v|docker|loopback|tailscale|zerotier|hamachi|radmin|vpn|openvpn|wireguard|nordlynx/i.test(name);
      const priv = /^(192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)/.test(i.address);
      out.push({ ip: i.address, score: (virtual ? 0 : 2) + (priv ? 1 : 0) + (i.address.startsWith('192.168.') ? 1 : 0) });
    }
  }
  return out.sort((a, b) => b.score - a.score).map(x => x.ip);
}
export function lanIp(): string {
  return lanIps()[0] ?? '127.0.0.1';
}

export async function createServer(opts: ServerOptions): Promise<AvivoServer> {
  const store = new Store(opts.root);
  const pin = getPin(store);
  const pinLimit = createPinLimiter(opts.now);
  /** Revisa un PIN: 'locked' si esa IP agotó sus intentos (aunque acierte), 'bad' suma un fallo, 'ok' lo reinicia. */
  const checkPin = (ip: string | undefined, given: string | null | undefined): 'ok' | 'bad' | 'locked' => {
    const k = ip ?? '?';
    if (pinLimit.lockedFor(k)) return 'locked';
    if (given === pin) { pinLimit.ok(k); return 'ok'; }
    pinLimit.fail(k);
    return 'bad';
  };
  // Identidad fija de este Avivo: las pantallas la usan para volver a encontrarlo en la red si cambia el IP.
  let serverId = String(store.app().serverId ?? '');
  if (!/^[a-z0-9]{12}$/.test(serverId)) { serverId = randomBytes(9).toString('base64url').toLowerCase().replace(/[^a-z0-9]/g, 'x').slice(0, 12); store.saveApp({ serverId }); }
  let mdns: Mdns | null = null;
  const lanNameOf = () => cleanName(process.env.AVIVO_LAN_NAME || (store.getSettings() as { lanName?: string }).lanName || 'avivo');
  let state = initialState();
  // Recuperación tras un cierre: lo que estaba al aire se guarda en disco y, si Avivo se cierra o se reinicia
  // (corte de luz, cuelgue, actualización), al volver sigue en el mismo lugar. Solo si pasaron menos de 3 horas.
  const liveFile = join(store.root, 'live.json');
  let recovered: { at: number; title: string } | null = null;
  try {
    const saved = JSON.parse(readFileSync(liveFile, 'utf8')) as { savedAt: number; state: LiveState };
    if (saved?.state && Date.now() - saved.savedAt < 3 * 3600_000 && hasOnAir(saved.state)) {
      state = { ...initialState(), ...saved.state, rev: 0 };
      const a = state.announcements;
      recovered = { at: saved.savedAt, title: state.item?.title ?? (a.running ? 'Avisos' : '') };
    }
  } catch { /* no hay nada guardado */ }
  let saveTimer: NodeJS.Timeout | null = null;
  const saveLive = () => {
    if (saveTimer) return;
    saveTimer = setTimeout(() => {
      saveTimer = null;
      writeFile(liveFile, JSON.stringify({ savedAt: Date.now(), state }), () => {});
    }, 400);
  };

  const app = express();
  app.use(express.json({ limit: '20mb' }));
  const server = httpServer(app);
  const wss = new WebSocketServer({ noServer: true });

  // Conexiones del control remoto de la red local (sala): hablan otro idioma, no reciben el estado de las pantallas.
  const salaSocks = new WeakSet<WebSocket>();
  const sendJson = (c: WebSocket, m: unknown) => { if (c.readyState === 1) c.send(JSON.stringify(m)); };

  // Puente con OBS: un solo plugin conectado (role=obsplugin). Su estado vive en memoria, no en live.json.
  const obsCfg = (): ObsAutoSettings => {
    const v = store.getSettings().obsAuto as Partial<ObsAutoSettings> | undefined;
    return { ...DEFAULT_OBS_AUTO, ...(v && typeof v === 'object' ? v : {}), rules: (v && typeof v.rules === 'object' && v.rules) || {} };
  };
  const OBS_OFF: Omit<ObsInfo, 'autoOn'> = { connected: false, caps: [], state: null };
  let obsInfo: ObsInfo = { ...OBS_OFF, autoOn: obsCfg().on };
  let pluginSock: WebSocket | null = null;
  /** Comandos enviados al plugin que esperan su obs.result: id → quién lo pidió. */
  const obsPending = new Map<string, { ws: WebSocket; timer: NodeJS.Timeout }>();
  const obsReply = (ws: WebSocket, id: string, ok: boolean, error?: string) =>
    sendJson(ws, error ? { type: 'obs.result', id, ok, error } : { type: 'obs.result', id, ok });
  const obsFailAll = (error: string) => {
    for (const [id, p] of obsPending) { clearTimeout(p.timer); obsReply(p.ws, id, false, error); }
    obsPending.clear();
  };
  let autoSeq = 0;
  const toPlugin = (cmd: ObsCmd, id = `auto-${++autoSeq}`) => { if (pluginSock) sendJson(pluginSock, { type: 'obs.cmd', id, cmd }); };
  // Escenas automáticas: el tipo de contenido al aire al arrancar no dispara nada; solo los cambios siguientes.
  let lastKind: OnAirKind = classifyOnAir(state);
  let sceneTimer: NodeJS.Timeout | null = null;
  const onAirChanged = () => {
    const k = classifyOnAir(state);
    if (k === lastKind) return;
    const prev = lastKind;
    lastKind = k;
    if (sceneTimer) { clearTimeout(sceneTimer); sceneTimer = null; }
    if (!pluginSock || !obsInfo.state) return;
    const cfg = obsCfg();
    const cmds = planAuto(prev, k, cfg, obsInfo.state);
    for (const c of cmds) if (c.t === 'ptzPreset') toPlugin(c);
    const scenes = cmds.filter(c => c.t === 'scene');
    if (!scenes.length) return;
    if (cfg.delayMs > 0) sceneTimer = setTimeout(() => { sceneTimer = null; scenes.forEach(c => toPlugin(c)); }, cfg.delayMs);
    else scenes.forEach(c => toPlugin(c));
  };

  const stateMsg = () => JSON.stringify({ type: 'state', state, now: Date.now(), obs: obsInfo });
  /**
   * Estado de OBS solo: el plugin lo manda hasta 4 veces por segundo. Antes cada uno reenviaba el estado completo a
   * todas las pantallas (y de vuelta al plugin), y el Operador entero se volvía a armar. Ahora va aparte, solo a los
   * Operadores y solo si cambió. Lo demás de OBS (conexión, hello, escenas automáticas) sigue yendo en el `state`
   * completo: el plugin lee `obs.autoOn` de ahí.
   */
  const opSocks = new Set<WebSocket>();
  let lastObsMsg = '';
  const broadcast = () => {
    const msg = stateMsg();
    lastObsMsg = JSON.stringify({ type: 'obs', obs: obsInfo });
    for (const c of wss.clients) if (c.readyState === 1 && !salaSocks.has(c)) c.send(msg);
  };
  const sendObsInfo = () => {
    const msg = JSON.stringify({ type: 'obs', obs: obsInfo });
    if (msg === lastObsMsg) return;
    lastObsMsg = msg;
    for (const c of opSocks) if (c.readyState === 1) c.send(msg);
  };
  let lastAuto = Date.now();
  const dispatch = (cmd: Command) => {
    state = reduce(state, cmd, Date.now());
    onAirChanged();
    if (cmd.t === 'show' || cmd.t === 'auto' || cmd.t === 'next' || cmd.t === 'prev' || cmd.t === 'goto') lastAuto = Date.now();
    if (cmd.t === 'show' && cmd.item.kind === 'song' && cmd.item.refId && !cmd.item.refId.startsWith('multi:')) {
      try { store.logPlay(cmd.item.refId, cmd.item.title); } catch (e) { console.warn('[plays]', e); }
    }
    broadcast();
    saveLive();
  };

  // Reloj del servidor: avanza anuncios y quita mensajes vencidos.
  let lastTick = Date.now();
  const loop = setInterval(() => {
    const now = Date.now();
    if (state.message?.until && state.message.until <= now) dispatch({ t: 'message', text: null });
    if (state.lowerThird?.until && state.lowerThird.until <= now) dispatch({ t: 'lowerThird', lt: null });
    // Video en vivo: al llegar al fin, termina, repite o deja que el operador pase al siguiente.
    if (mediaShouldEnd(state.media, now)) dispatch({ t: 'media', m: { a: 'ended' } });
    if (state.stream && !state.stream.sync && mediaShouldEnd(state.stream.media, now)) dispatch({ t: 'stream', cmd: { t: 'media', m: { a: 'ended' } } });
    const a = state.announcements;
    if (a.running && a.auto !== false && a.items.length > 1 && now - lastTick >= a.intervalMs) {
      lastTick = now;
      dispatch({ t: 'announcements', action: 'tick' });
    } else if (!a.running) lastTick = now;
    // Presentación automática: avanza y se detiene en la última diapositiva.
    if (state.auto.running && state.item && now - lastAuto >= state.auto.intervalMs) {
      if (state.index >= state.item.slides.length - 1) dispatch({ t: 'auto', action: 'stop' });
      else dispatch({ t: 'next' });
    }
  }, 250);

  server.on('upgrade', (req: IncomingMessage, socket, head) => {
    const url = new URL(req.url ?? '/', 'http://x');
    const extra = upgrades.get(url.pathname);
    if (extra) return extra(req, socket, head);
    if (url.pathname !== '/ws') return socket.destroy();
    wss.handleUpgrade(req, socket, head, ws => onConnection(ws, req, url));
  });

  // Control remoto por la red local (celular): la misma "sala" que por internet, pero dentro de este servidor.
  // El celular (role=sala, con PIN) manda pedidos; el Operador (role=salahost) los resuelve y publica lo que hay en vivo.
  let salaState: unknown = null;
  const salaHosts = new Set<WebSocket>(), salaRemotes = new Set<WebSocket>();
  const salaPeers = () => {
    const m = { type: 'peers', host: salaHosts.size > 0, remotes: salaRemotes.size };
    for (const c of [...salaHosts, ...salaRemotes]) sendJson(c, m);
  };

  function onSala(ws: WebSocket, host: boolean) {
    salaSocks.add(ws);
    (host ? salaHosts : salaRemotes).add(ws);
    if (!host) sendJson(ws, { type: 'state', state: salaState });
    salaPeers();
    ws.on('message', raw => {
      let m: any;
      try { m = JSON.parse(String(raw)); } catch { return; }
      if (m?.type === 'ping') return sendJson(ws, { type: 'pong' });
      if (host && m?.type === 'state' && m.state && typeof m.state === 'object') {
        salaState = m.state;
        for (const c of salaRemotes) sendJson(c, { type: 'state', state: salaState });
      } else if (!host && m?.type === 'req') {
        const r = parseRequest(m.req);
        if (!r) return sendJson(ws, { type: 'error', error: 'Pedido inválido' });
        if (!salaHosts.size) return sendJson(ws, { type: 'error', error: 'O Avivo (operador) não está aberto / Avivo (operador) no está abierto' });
        for (const c of salaHosts) sendJson(c, { type: 'req', req: r, from: 'lan' });
      }
    });
    ws.on('close', () => { (host ? salaHosts : salaRemotes).delete(ws); salaPeers(); });
  }

  function onConnection(ws: WebSocket, req: IncomingMessage, url: URL) {
    const role = url.searchParams.get('role') ?? 'proyector';
    const local = isLocal(req.socket.remoteAddress);
    const given = url.searchParams.get('pin');
    const ip = req.socket.remoteAddress;
    const refuse = (r: 'ok' | 'bad' | 'locked') => { ws.close(4001, r === 'locked' ? PIN_LOCK_MSG : 'PIN incorreto / PIN incorrecto'); };
    if (role === 'sala' || role === 'salahost') {
      // El celular siempre con PIN; el Operador desde esta máquina (o con PIN).
      if (role === 'sala' || !local) { const r = checkPin(ip, given); if (r !== 'ok') { refuse(r); return; } }
      onSala(ws, role === 'salahost');
      return;
    }
    // El remoto siempre pide PIN; los demás roles que pueden mandar (operador, plugin de OBS…), si vienen de otra máquina.
    if (needsPin(role, local)) { const r = checkPin(ip, given); if (r !== 'ok') { refuse(r); return; } }
    const canCommand = !DISPLAY_ROLES.has(role);
    if (role === 'obsplugin') onPlugin(ws);
    if (role === 'operador') { opSocks.add(ws); ws.on('close', () => opSocks.delete(ws)); }
    ws.send(stateMsg());
    let lastLevelAt = 0;
    ws.on('message', raw => {
      try {
        const m = JSON.parse(String(raw));
        // Nivel de audio para los generadores áudio-reativos: se reenvía a los demás, no toca el estado ni la revisión.
        const lv = parseAudioLevel(m);
        if (lv !== null) {
          const now = Date.now();
          if (now - lastLevelAt < 25) return; // tope ~40 mensajes/s por conexión
          lastLevelAt = now;
          const out = JSON.stringify({ type: 'audioLevel', v: lv });
          for (const c of wss.clients) if (c !== ws && c.readyState === 1 && !salaSocks.has(c)) c.send(out);
          return;
        }
        if (m?.type === 'obs.cmd') return onObsCmd(ws, role, m);
        if (typeof m?.type === 'string' && m.type.startsWith('obs.')) {
          if (ws === pluginSock) onPluginMsg(m);
          return;
        }
        if (!canCommand) return;
        if (m?.type === 'cmd' && m.cmd && typeof m.cmd.t === 'string') dispatch(m.cmd as Command);
      } catch { /* mensaje inválido: se ignora */ }
    });
  }

  function onPlugin(ws: WebSocket) {
    // El último plugin que conecta reemplaza al anterior.
    const old = pluginSock;
    pluginSock = ws;
    if (old) { obsFailAll('OBS desconectado'); old.close(4002, 'Otro plugin de OBS conectado'); }
    obsInfo = { ...OBS_OFF, connected: true, autoOn: obsInfo.autoOn };
    ws.on('close', () => {
      if (pluginSock !== ws) return;
      pluginSock = null;
      obsFailAll('OBS desconectado');
      if (sceneTimer) { clearTimeout(sceneTimer); sceneTimer = null; }
      obsInfo = { ...OBS_OFF, autoOn: obsInfo.autoOn };
      broadcast();
    });
    broadcast();
  }

  function onPluginMsg(m: any) {
    if (m.type === 'obs.hello') {
      const caps = Array.isArray(m.caps) ? m.caps.filter((c: unknown): c is string => typeof c === 'string').slice(0, 32) : [];
      obsInfo = {
        ...obsInfo, caps,
        plugin: typeof m.plugin === 'string' ? m.plugin.slice(0, 40) : undefined,
        obs: typeof m.obs === 'string' ? m.obs.slice(0, 40) : undefined,
      };
      broadcast();
    } else if (m.type === 'obs.state') {
      const s = m.state as ObsState | null;
      if (s !== null && !(s && typeof s === 'object' && Array.isArray(s.scenes) && typeof s.current === 'string')) return;
      // Si alguien cambió la escena a mano mientras esperaba una automática, la automática no la deshace.
      if (sceneTimer && s?.current !== obsInfo.state?.current) { clearTimeout(sceneTimer); sceneTimer = null; }
      obsInfo = { ...obsInfo, state: s };
      sendObsInfo();
    } else if (m.type === 'obs.result') {
      const p = typeof m.id === 'string' ? obsPending.get(m.id) : undefined;
      if (!p) return;
      clearTimeout(p.timer);
      obsPending.delete(m.id);
      obsReply(p.ws, m.id, m.ok === true, typeof m.error === 'string' ? m.error.slice(0, 200) : undefined);
    } else if (m.type === 'obs.auto' && typeof m.on === 'boolean') {
      store.saveSettings({ obsAuto: { ...obsCfg(), on: m.on } });
      obsInfo = { ...obsInfo, autoOn: m.on };
      broadcast();
    }
  }

  /** Comando para OBS: solo del Operador; se reenvía al plugin y su resultado vuelve a quien lo pidió. */
  function onObsCmd(ws: WebSocket, role: string, m: any) {
    const id = typeof m.id === 'string' ? m.id.slice(0, 64) : '';
    if (role !== 'operador') return obsReply(ws, id, false, 'No autorizado');
    if (!id || !isObsCmd(m.cmd)) return obsReply(ws, id, false, 'Comando inválido');
    const cmd = m.cmd as ObsCmd;
    // Cortar la transmisión exige confirmación explícita.
    if (cmd.t === 'stream' && !cmd.on && cmd.confirm !== true) return obsReply(ws, id, false, 'Falta confirmar');
    if (!pluginSock || pluginSock.readyState !== 1) return obsReply(ws, id, false, 'OBS no conectado');
    if (obsPending.has(id)) return obsReply(ws, id, false, 'id repetido');
    const timer = setTimeout(() => { obsPending.delete(id); obsReply(ws, id, false, 'timeout'); }, 10_000);
    obsPending.set(id, { ws, timer });
    toPlugin(cmd, id);
  }

  // Desde otra máquina, la API pide el PIN (cabecera x-avivo-pin o ?pin=), salvo lo que necesitan las pantallas.
  const PUBLIC = new Set(['/info', '/state', '/settings']);
  app.use('/api', (req, res, next) => {
    if (isLocal(req.socket.remoteAddress)) return next();
    if (req.method === 'GET' && PUBLIC.has(req.path)) return next();
    const r = checkPin(req.socket.remoteAddress, req.get('x-avivo-pin') ?? (typeof req.query.pin === 'string' ? req.query.pin : null));
    if (r === 'ok') return next();
    if (r === 'locked') return res.status(429).json({ error: PIN_LOCK_MSG });
    res.status(401).json({ error: 'PIN necessário / PIN requerido' });
  });

  // --- API ---
  const api = express.Router();
  api.get('/info', async (req, res) => {
    // Abierto a otras direcciones: la pantalla que busca a Avivo en la red (IP nuevo) lo consulta desde la dirección vieja.
    res.setHeader('Access-Control-Allow-Origin', '*');
    const local = isLocal(req.socket.remoteAddress);
    const base = `http://${lanIp()}:${(server.address() as any).port}`;
    res.json({
      lanUrl: base,
      ips: lanIps(),
      // Nombre fijo en la red (no cambia si el router cambia el IP) y el nombre del computador.
      host: mdns?.host() || undefined,
      id: serverId,
      pcName: hostname(),
      port: (server.address() as any).port,
      remoteUrl: `${base}/remoto`,
      pin: local ? pin : undefined,
      // El QR ya lleva el PIN: al escanearlo el celular entra directo (y lo recuerda).
      qr: local ? await QRCode.toDataURL(`${base}/remoto?pin=${pin}`, { margin: 1, width: 240 }) : undefined,
    });
  });
  api.get('/state', (_q, res) => { res.json(state); });
  // QR de cualquier link (los links de salida por la red).
  api.get('/qr', async (q, res) => { res.json({ qr: await QRCode.toDataURL(String(q.query.text ?? '').slice(0, 500), { margin: 1, width: 220 }) }); });

  api.get('/profiles', (_q, res) => { res.json({ list: store.profiles(), active: store.activeProfile() }); });
  api.post('/profiles', (q, res) => { res.json({ id: store.createProfile(String(q.body?.name || 'Nueva congregación')) }); });
  api.put('/profiles/:id', (q, res) => { store.renameProfile(q.params.id, String(q.body?.name)); res.json({ ok: true }); });
  api.post('/profiles/:id/activate', (q, res) => { store.setActiveProfile(q.params.id); res.json({ ok: true }); });
  api.get('/profiles/:id/export', async (q, res) => {
    const buf = await store.exportProfile(q.params.id);
    res.setHeader('content-type', 'application/zip');
    res.setHeader('content-disposition', `attachment; filename="perfil-${q.params.id}.zip"`);
    res.end(buf);
  });
  api.post('/profiles/import', express.raw({ type: '*/*', limit: '2gb' }), async (q, res) => {
    res.json({ id: await store.importProfile(q.body as Buffer, String(q.query.name || 'Perfil importado')) });
  });

  /** Lo que se recuperó al arrancar (para avisar al operador). Una sola vez. */
  api.get('/live/recovered', (_q, res) => { const r = recovered; recovered = null; res.json(r); });
  api.get('/songs', (_q, res) => { res.json(store.listSongs()); });
  api.get('/songs/:id', (q, res) => { const s = store.getSong(q.params.id); s ? res.json(s) : res.sendStatus(404); });
  api.post('/songs', async (q, res) => {
    const song = { ...q.body, id: q.body?.id || newId('s') };
    // Modo administrador del banco: editar una letra del banco la publica para todas las iglesias (src/server/bank.ts).
    const pub = await publishEdited(store, song);
    if (pub.published) { res.json({ ...song, bank: true, bankPublished: true }); return; }
    store.saveSong(song);
    res.json(pub.warn ? { ...song, bankWarn: pub.warn } : song);
  });
  api.delete('/songs/:id', (q, res) => { store.deleteSong(q.params.id); res.json({ ok: true }); });

  api.get('/playlists', (_q, res) => { res.json(store.listPlaylists()); });
  api.post('/playlists', (q, res) => {
    const p = { ...q.body, id: q.body?.id || newId('pl') };
    store.savePlaylist(p);
    res.json(p);
  });
  api.delete('/playlists/:id', (q, res) => { store.deletePlaylist(q.params.id); res.json({ ok: true }); });

  api.get('/settings', (_q, res) => { res.json(store.getSettings()); });
  api.get('/plays', (q, res) => { res.json(store.plays(q.query.song ? String(q.query.song) : undefined)); });
  api.put('/settings', (q, res) => {
    store.saveSettings(q.body ?? {});
    if (q.body && 'lanName' in q.body) mdns?.setName(lanNameOf());
    if (q.body && 'obsAuto' in q.body) { obsInfo = { ...obsInfo, autoOn: obsCfg().on }; broadcast(); }
    res.json(store.getSettings());
  });

  // API simple para Stream Deck / Companion: GET o POST /api/v1/<acción> (ver src/shared/httpApi.ts).
  api.get('/v1/state', (_q, res) => {
    const s = state, it = s.item;
    const sl = it?.slides[s.index];
    res.json({
      title: it?.title ?? null, kind: it?.kind ?? null,
      slide: it ? s.index + 1 : 0, total: it?.slides.length ?? 0,
      label: sl?.label ?? null, text: sl?.lines.join('\n') ?? null,
      next: it?.slides[s.index + 1]?.lines.join('\n') ?? null,
      mode: s.mode, onAir: hasOnAir(s),
      announcing: s.announcements.running,
      countdown: s.timer.onScreen ? Math.max(0, Math.round(timerDisplayMs(s, Date.now()) / 1000)) : null,
      lowerThird: s.lowerThird ? (s.lowerThird.line2 || s.lowerThird.line1) : null,
      message: s.message?.text ?? null,
      playlist: ((salaState as SalaState | null)?.playlist ?? []).map((e, i) => `${i + 1}. ${e.title}`),
      operator: salaHosts.size > 0,
    });
  });
  const v1 = (q: express.Request, res: express.Response) => {
    const r = apiAction(q.params[0] ?? '', { ...(q.query as Record<string, unknown>), ...(q.body && typeof q.body === 'object' ? q.body : {}) },
      { settings: store.getSettings() as Record<string, any>, sala: salaState as SalaState | null, now: Date.now() });
    if ('error' in r) { res.status(r.status ?? 400).json({ ok: false, error: r.error }); return; }
    if ('cmds' in r) { for (const c of r.cmds) dispatch(c); res.json({ ok: true }); return; }
    if (!salaHosts.size) { res.status(503).json({ ok: false, error: 'O Avivo (operador) não está aberto / Avivo (operador) no está abierto' }); return; }
    for (const c of salaHosts) sendJson(c, { type: 'req', req: r.req, from: 'api' });
    res.json({ ok: true, sent: true });
  };
  api.get(/^\/v1\/(.+)$/, v1);
  api.post(/^\/v1\/(.+)$/, v1);

  app.use('/api', api);
  app.use('/media', (q, res, next) => express.static(store.mediaDir())(q, res, next));
  // Modelos de voz (Lectura por voz), sin internet: resources/voice/<idioma>.tar.gz.
  app.use('/voice', express.static(join(opts.resourcesDir ?? 'resources', 'voice'), { maxAge: '30d' }));
  for (const m of modules) m(app, { store, opts });
  // Errores de la API: respuesta JSON en vez de tumbar el proceso.
  app.use('/api', (err: any, _q: express.Request, res: express.Response, _n: express.NextFunction) => {
    console.error('[api]', err);
    res.status(400).json({ error: String(err?.message ?? err) });
  });

  if (opts.staticDir && existsSync(opts.staticDir)) {
    app.use(express.static(opts.staticDir));
    app.get(/^\/(?!api|media|voice|ws).*/, (_q, res) => res.sendFile(join(opts.staticDir!, 'index.html')));
  }

  await new Promise<void>((res, rej) => {
    server.once('error', rej);
    server.listen(opts.port, opts.host ?? '0.0.0.0', () => res());
  });
  const port = (server.address() as any).port as number;
  // Nombre fijo "avivo.local" en la red local (AVIVO_MDNS=0 lo apaga; AVIVO_LAN_NAME lo cambia, p. ej. en pruebas).
  mdns = process.env.AVIVO_MDNS === '0' ? null : startMdns(lanNameOf(), (...a) => console.log(...a), { id: serverId, pc: hostname(), port, v: opts.version || process.env.npm_package_version || '0' });

  return {
    port, pin, store, lanUrl: `http://${lanIp()}:${port}`,
    getState: () => state,
    dispatch,
    close: () => new Promise(res => {
      clearInterval(loop);
      if (sceneTimer) { clearTimeout(sceneTimer); sceneTimer = null; }
      for (const p of obsPending.values()) clearTimeout(p.timer);
      obsPending.clear();
      mdns?.close();
      for (const c of wss.clients) c.terminate();
      wss.close();
      server.close(() => res());
    }),
  };
}
