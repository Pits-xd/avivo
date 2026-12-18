import { createHash, randomBytes } from 'node:crypto';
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
import { getPin, createPinLimiter, PIN_LOCK_MSG, getChatPin } from './pin';
import { createChat } from './chat';
import { stripKw } from '../shared/theme';
import { createDevices, cleanDevName } from './devices';
import { phoneChatName } from '../shared/chat';
import { DEV_RE, PROFILES, allowed, chatOnly, cleanPerms, type Device, type DeviceView, type PendingDevice } from '../shared/devices';
import { publishEdited } from './bank';
import { createTv } from './tv';
import { createObsPeers, type ObsPeer } from './obsPeers';
import { parseTvCmd } from '../shared/tv';
import { classifyOnAir, planAuto, isObsCmd, DEFAULT_OBS_AUTO, type ObsAutoSettings, type ObsCmd, type ObsInfo, type ObsState, type OnAirKind } from '../shared/obsBridge';
import { enableAdblock } from './adblock';

export interface ServerOptions { root: string; port: number; host?: string; now?: () => number; staticDir?: string; resourcesDir?: string; version?: string;
  /** Sala de asistencia por internet (src/server/attendance.ts). Vacío = solo red local. */
  attCloud?: string;
  /** Cada cuánto Avivo lee la sala de asistencia (ms). */
  attPollMs?: number;
  /** Portal de la iglesia (Secretaría) para la asistencia con nombres. Por defecto app.igrejadonomedejesus.com. */
  portalUrl?: string;
  /** Espera antes de mandar los totales a la Secretaría (ms). */
  secPushMs?: number;
  /** Cada cuánto se revisa que los plugins de OBS sigan vivos (ms). */
  obsPingMs?: number;
  /** Lo mismo, cuando vuelve a conectar uno desde la misma dirección (ms). */
  obsProbeMs?: number }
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
export type RouteModule = (app: express.Express, ctx: { store: Store; opts: ServerOptions;
  /** Manda un mensaje a las ventanas del Operador conectadas (avisos de un módulo, p. ej. la asistencia). */
  toOperators: (msg: object) => void }) => void;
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
  const chatPin = getChatPin(store);
  const chat = createChat(store, opts.now);
  const devices = createDevices(store, opts.now);
  const pinLimit = createPinLimiter(opts.now);
  /** Revisa un PIN: 'locked' si esa IP agotó sus intentos (aunque acierte), 'bad' suma un fallo, 'ok' lo reinicia. */
  const checkPin = (ip: string | undefined, given: string | null | undefined): 'ok' | 'chat' | 'bad' | 'locked' => {
    const k = ip ?? '?';
    if (pinLimit.lockedFor(k)) return 'locked';
    if (given === pin) { pinLimit.ok(k); return 'ok'; }
    // El PIN "só chat": vale solo para el chat del celular (en lo demás quien llama lo rechaza).
    if (given === chatPin) { pinLimit.ok(k); return 'chat'; }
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

  // Puente con OBS: los plugins conectados (role=obsplugin) y cuál es el principal. Su estado vive en memoria, no en live.json.
  const obsCfg = (): ObsAutoSettings => {
    const v = store.getSettings().obsAuto as Partial<ObsAutoSettings> | undefined;
    return { ...DEFAULT_OBS_AUTO, ...(v && typeof v === 'object' ? v : {}), rules: (v && typeof v.rules === 'object' && v.rules) || {} };
  };
  const OBS_OFF: Omit<ObsInfo, 'autoOn'> = { connected: false, caps: [], state: null };
  let obsInfo: ObsInfo = { ...OBS_OFF, autoOn: obsCfg().on };
  const obsPeers = createObsPeers({
    pingMs: opts.obsPingMs ?? 5000, probeMs: opts.obsProbeMs ?? 2000,
    onPrimary: left => {
      // Lo que esperaba al anterior se suelta. El nuevo entra con lo último que contó y no recibe ninguna orden por esto.
      obsFailAll(left ? 'OBS desconectado' : 'Mudou o OBS que recebe os comandos / Cambió el OBS que recibe las órdenes');
      if (sceneTimer) { clearTimeout(sceneTimer); sceneTimer = null; }
      refreshObs();
      broadcast();
    },
    onCount: () => { refreshObs(); sendObsInfo(); },
  });
  /** Arma lo que ve el Operador a partir del plugin principal. */
  const refreshObs = () => {
    const p = obsPeers.primary();
    obsInfo = p ? { connected: true, ...p.hello, state: p.state, autoOn: obsInfo.autoOn, count: obsPeers.count(), local: p.local } : { ...OBS_OFF, autoOn: obsInfo.autoOn };
  };
  /** Comandos enviados al plugin que esperan su obs.result: id → quién lo pidió. */
  const obsPending = new Map<string, { ws: WebSocket; timer: NodeJS.Timeout }>();
  const obsReply = (ws: WebSocket, id: string, ok: boolean, error?: string) =>
    sendJson(ws, error ? { type: 'obs.result', id, ok, error } : { type: 'obs.result', id, ok });
  const obsFailAll = (error: string) => {
    for (const [id, p] of obsPending) { clearTimeout(p.timer); obsReply(p.ws, id, false, error); }
    obsPending.clear();
  };
  let autoSeq = 0;
  const toPlugin = (cmd: ObsCmd, id = `auto-${++autoSeq}`) => { const p = obsPeers.primary(); if (p) sendJson(p.ws, { type: 'obs.cmd', id, cmd }); };
  // Escenas automáticas: el tipo de contenido al aire al arrancar no dispara nada; solo los cambios siguientes.
  let lastKind: OnAirKind = classifyOnAir(state);
  let sceneTimer: NodeJS.Timeout | null = null;
  const onAirChanged = () => {
    const k = classifyOnAir(state);
    if (k === lastKind) return;
    const prev = lastKind;
    lastKind = k;
    if (sceneTimer) { clearTimeout(sceneTimer); sceneTimer = null; }
    if (!obsInfo.state) return;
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
  // Televisor con INJ TV: pregunta por GET /api/tv; el Operador ve si está conectado y qué muestra.
  const tv = createTv(tvs => { const s = JSON.stringify({ type: 'tv', tvs }); for (const c of opSocks) if (c.readyState === 1) c.send(s); },
    { names: (store.app().tvNames as Record<string, string> | undefined) ?? {}, saveNames: tvNames => store.saveApp({ tvNames }) });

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
    tv.tick();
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

  /** Celular con el PIN "só chat": solo el chat, nada de la proyección. */
  function onChatOnly(ws: WebSocket, name?: string) {
    salaSocks.add(ws);
    sendJson(ws, { type: 'mode', chatOnly: true });
    const onChat = chat.attach(ws, 'phone', name);
    ws.on('message', raw => {
      let m: any;
      try { m = JSON.parse(String(raw)); } catch { return; }
      if (m?.type === 'ping') return sendJson(ws, { type: 'pong' });
      onChat(m);
    });
  }

  /** `dev`: el celular aprobado (con sus permisos); sin él es un celular viejo con el PIN (puede todo, como antes). */
  function onSala(ws: WebSocket, host: boolean, dev?: Device) {
    salaSocks.add(ws);
    // El celular conversa en el chat del culto (el Operador lo hace por su propia conexión role=operador).
    const onChat = host || (dev && !dev.perms.includes('chat')) ? null : chat.attach(ws, 'phone', dev?.name);
    (host ? salaHosts : salaRemotes).add(ws);
    if (!host) sendJson(ws, { type: 'state', state: salaState });
    salaPeers();
    ws.on('message', raw => {
      let m: any;
      try { m = JSON.parse(String(raw)); } catch { return; }
      if (m?.type === 'ping') return sendJson(ws, { type: 'pong' });
      if (onChat?.(m)) return;
      if (host && m?.type === 'state' && m.state && typeof m.state === 'object') {
        salaState = m.state;
        for (const c of salaRemotes) sendJson(c, { type: 'state', state: salaState });
      } else if (!host && m?.type === 'req') {
        const r = parseRequest(m.req);
        if (!r) return sendJson(ws, { type: 'error', error: 'Pedido inválido' });
        // Permisos del celular: se leen de nuevo en cada pedido (el operador puede cambiarlos con el celular conectado).
        const cur = dev ? devices.byId(dev.id) : undefined;
        if (dev && (!cur || cur.blocked || !allowed(cur.perms, r, state.item?.kind))) return sendJson(ws, { type: 'error', error: 'Sem permissão neste celular / Sin permiso en este celular' });
        if (!salaHosts.size) return sendJson(ws, { type: 'error', error: 'O Avivo (operador) não está aberto / Avivo (operador) no está abierto' });
        for (const c of salaHosts) sendJson(c, { type: 'req', req: r, from: 'lan' });
      }
    });
    ws.on('close', () => { (host ? salaHosts : salaRemotes).delete(ws); salaPeers(); });
  }

  // --- Celulares con permisos propios ---
  // Cada celular manda su llave (dev) y su nombre. Conocido: entra con sus permisos (bloqueado: se le cierra). Nuevo
  // con el PIN: queda aprobado como operador (o "só chat" con el PIN del chat). Nuevo sin PIN: espera conectado a que
  // el operador lo apruebe. Sin llave (celulares de antes): el PIN como siempre.
  const devSocks = new Map<string, Set<WebSocket>>();
  const pending = new Map<string, { ws: WebSocket; token: string; name: string; at: number }>();
  const now = () => (opts.now ?? Date.now)();
  const deviceViews = (): DeviceView[] => devices.list().map(({ key: _k, ...d }) => ({ ...d, online: devSocks.get(d.id)?.size ?? 0 }));
  const pendingViews = (): PendingDevice[] => [...pending].map(([id, p]) => ({ id, name: p.name, at: p.at }));
  const notifyDevices = () => { const s = JSON.stringify({ type: 'devices', devices: deviceViews(), pending: pendingViews() }); for (const c of opSocks) if (c.readyState === 1) c.send(s); };
  /**
   * Cierra las conexiones de un celular: 4003 = bloqueado (no reintenta), 4005 = cambiaron sus permisos (reconecta),
   * 4007 = lo quitaron (el celular olvida el PIN guardado y vuelve a pedir acceso).
   */
  const kickDevice = (id: string, code: 4003 | 4005 | 4007) => { for (const c of devSocks.get(id) ?? []) c.close(code, code === 4003 ? 'blocked' : code === 4007 ? 'removed' : 'reload'); };

  function startPhone(ws: WebSocket, d: Device) {
    devices.touch(d.id);
    const set = devSocks.get(d.id) ?? new Set<WebSocket>();
    set.add(ws);
    devSocks.set(d.id, set);
    ws.on('close', () => { set.delete(ws); if (!set.size) devSocks.delete(d.id); notifyDevices(); });
    sendJson(ws, { type: 'mode', perms: d.perms, name: d.name });
    if (chatOnly(d.perms)) onChatOnly(ws, d.name); else onSala(ws, false, d);
    notifyDevices();
  }

  function addPending(ws: WebSocket, token: string, name: string) {
    // El id sale de la llave: si el celular se reconecta mientras espera, el operador sigue aprobando el mismo.
    const id = createHash('sha256').update(token).digest('base64url').slice(0, 12);
    const old = pending.get(id);
    if (old) { pending.delete(id); if (old.ws !== ws) old.ws.close(4004, 'replaced'); }
    else if (pending.size >= 10) { ws.close(4006, 'busy'); return; }
    pending.set(id, { ws, token, name, at: now() });
    sendJson(ws, { type: 'mode', pending: true });
    ws.on('message', raw => { if (pending.get(id)?.ws === ws && String(raw).includes('"ping"')) sendJson(ws, { type: 'pong' }); });
    ws.on('close', () => { if (pending.get(id)?.ws === ws) { pending.delete(id); notifyDevices(); } });
    notifyDevices();
  }

  function onPhone(ws: WebSocket, url: URL, ip: string | undefined, given: string | null, refuse: (r: 'ok' | 'chat' | 'bad' | 'locked') => void) {
    const t = url.searchParams.get('dev');
    const token = t && DEV_RE.test(t) ? t : null;
    const name = cleanDevName(url.searchParams.get('name'));
    const known = token ? devices.find(token) : undefined;
    if (known) {
      if (known.blocked) { ws.close(4003, 'blocked'); return; }
      startPhone(ws, known);
      return;
    }
    if (given) {
      const r = checkPin(ip, given);
      if (r !== 'ok' && r !== 'chat') { refuse(r); return; }
      if (!token) { if (r === 'chat') onChatOnly(ws); else onSala(ws, false); return; }
      const d = devices.add(token, phoneChatName(name), r === 'chat' ? PROFILES.chat : PROFILES.operador);
      startPhone(ws, d);
      return;
    }
    if (token && name) { addPending(ws, token, name); return; }
    refuse('bad');
  }

  function onConnection(ws: WebSocket, req: IncomingMessage, url: URL) {
    const role = url.searchParams.get('role') ?? 'proyector';
    const local = isLocal(req.socket.remoteAddress);
    const given = url.searchParams.get('pin');
    const ip = req.socket.remoteAddress;
    const refuse = (r: 'ok' | 'chat' | 'bad' | 'locked') => { ws.close(4001, r === 'locked' ? PIN_LOCK_MSG : 'PIN incorreto / PIN incorrecto'); };
    if (role === 'sala') { onPhone(ws, url, ip, given, refuse); return; }
    if (role === 'salahost') {
      // El Operador desde esta máquina (o con PIN).
      if (!local) { const r = checkPin(ip, given); if (r !== 'ok') { refuse(r); return; } }
      onSala(ws, true);
      return;
    }
    // El remoto siempre pide PIN; los demás roles que pueden mandar (operador, plugin de OBS…), si vienen de otra máquina.
    if (needsPin(role, local)) { const r = checkPin(ip, given); if (r !== 'ok') { refuse(r); return; } }
    const canCommand = !DISPLAY_ROLES.has(role);
    let peer: ObsPeer | null = null;
    if (role === 'obsplugin') {
      peer = obsPeers.add(ws, local, ip ?? '');
      // 4002: el plugin espera 10 s y vuelve a probar, sin avisos (con otro código insistiría cada segundo).
      if (!peer) { ws.close(4002, 'Muitos OBS conectados / Demasiados OBS conectados'); return; }
    }
    if (role === 'operador') { opSocks.add(ws); ws.on('close', () => opSocks.delete(ws)); sendJson(ws, { type: 'tv', tvs: tv.list() }); }
    // Chat del culto: el Operador y Avivo Connect (OBS).
    const onChat = role === 'operador' ? chat.attach(ws, 'op') : role === 'obsplugin' ? chat.attach(ws, 'obs') : null;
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
        if (onChat?.(m)) return;
        if (m?.type === 'obs.cmd') return onObsCmd(ws, role, m);
        if (typeof m?.type === 'string' && m.type.startsWith('obs.')) {
          if (peer) onPluginMsg(peer, m);
          return;
        }
        if (!canCommand) return;
        // Televisores (INJ TV): pantalla (Palco con un link, HDMI, Início) o volumen; nombre; quitar. Cumple en ≤ 2 s.
        if (m?.type === 'tv.cmd') { const c = parseTvCmd(m); if (c && typeof m.id === 'string') tv.order(m.id, c); return; }
        if (m?.type === 'tv.rename') { if (typeof m.id === 'string') tv.rename(m.id, m.name); return; }
        if (m?.type === 'tv.forget') { if (typeof m.id === 'string') tv.forget(m.id); return; }
        if (m?.type === 'cmd' && m.cmd && typeof m.cmd.t === 'string') dispatch(m.cmd as Command);
      } catch { /* mensaje inválido: se ignora */ }
    });
  }

  /** De un plugin secundario solo se recuerda su hello y su estado; el Operador ve los del principal. */
  function onPluginMsg(peer: ObsPeer, m: any) {
    const main = peer === obsPeers.primary();
    if (m.type === 'obs.hello') {
      const caps = Array.isArray(m.caps) ? m.caps.filter((c: unknown): c is string => typeof c === 'string').slice(0, 32) : [];
      peer.hello = {
        caps,
        plugin: typeof m.plugin === 'string' ? m.plugin.slice(0, 40) : undefined,
        obs: typeof m.obs === 'string' ? m.obs.slice(0, 40) : undefined,
      };
      if (main) { refreshObs(); broadcast(); }
    } else if (m.type === 'obs.state') {
      const s = m.state as ObsState | null;
      if (s !== null && !(s && typeof s === 'object' && Array.isArray(s.scenes) && typeof s.current === 'string')) return;
      // Si alguien cambió la escena a mano mientras esperaba una automática, la automática no la deshace.
      if (main && sceneTimer && s?.current !== peer.state?.current) { clearTimeout(sceneTimer); sceneTimer = null; }
      obsPeers.setState(peer, s);
      if (main) { refreshObs(); sendObsInfo(); }
    } else if (m.type === 'obs.result') {
      const p = main && typeof m.id === 'string' ? obsPending.get(m.id) : undefined;
      if (!p) return;
      clearTimeout(p.timer);
      obsPending.delete(m.id);
      obsReply(p.ws, m.id, m.ok === true, typeof m.error === 'string' ? m.error.slice(0, 200) : undefined);
    } else if (m.type === 'obs.auto' && typeof m.on === 'boolean') {
      // Vale desde cualquier plugin: es el mismo interruptor en todos los OBS y en el Operador.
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
    if (obsPeers.primary()?.ws.readyState !== 1) return obsReply(ws, id, false, 'OBS no conectado');
    if (obsPending.has(id)) return obsReply(ws, id, false, 'id repetido');
    const timer = setTimeout(() => { obsPending.delete(id); obsReply(ws, id, false, 'timeout'); }, 10_000);
    obsPending.set(id, { ws, timer });
    toPlugin(cmd, id);
  }

  // Desde otra máquina, la API pide el PIN (cabecera x-avivo-pin o ?pin=), salvo lo que necesitan las pantallas.
  // /tv: el televisor (INJ TV) pregunta qué mostrar; solo lee.
  const PUBLIC = new Set(['/info', '/state', '/settings', '/tv']);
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
  // Televisor con INJ TV: solo lee la última orden (no manda nada), por eso no pide PIN.
  api.get('/tv', (q, res) => { res.set('Cache-Control', 'no-store').json(tv.poll(q.query)); });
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
      // PIN "só chat" y su QR: el celular entra al mismo /remoto pero solo ve el chat.
      chatPin: local ? chatPin : undefined,
      chatQr: local ? await QRCode.toDataURL(`${base}/remoto?pin=${chatPin}`, { margin: 1, width: 240 }) : undefined,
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
    if (q.body && 'adblock' in q.body) void enableAdblock(q.body.adblock !== false, opts.root);
    res.json(store.getSettings());
  });

  // API simple para Stream Deck / Companion: GET o POST /api/v1/<acción> (ver src/shared/httpApi.ts).
  api.get('/v1/state', (_q, res) => {
    const s = state, it = s.item;
    const sl = it?.slides[s.index];
    res.json({
      title: it?.title ?? null, kind: it?.kind ?? null,
      slide: it ? s.index + 1 : 0, total: it?.slides.length ?? 0,
      label: sl?.label ?? null, text: sl ? stripKw(sl.lines.join('\n')) : null,
      next: it?.slides[s.index + 1] ? stripKw(it.slides[s.index + 1].lines.join('\n')) : null,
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

  // Celulares (solo el operador: desde esta compu o con el PIN).
  api.get('/devices', (_q, res) => { res.json({ devices: deviceViews(), pending: pendingViews() }); });
  api.post('/devices/approve', (q, res) => {
    const id = String(q.body?.id ?? '');
    const p = pending.get(id);
    if (!p) { res.status(404).json({ error: 'O celular saiu / El celular salió' }); return; }
    pending.delete(id);
    const block = q.body?.block === true;
    if (!block && !cleanPerms(q.body?.perms).length) { pending.set(id, p); res.status(400).json({ error: 'Escolha o que pode fazer / Elige qué puede hacer' }); return; }
    const d = devices.add(p.token, cleanDevName(q.body?.name) || p.name, block ? [] : cleanPerms(q.body?.perms), block);
    if (block) p.ws.close(4003, 'blocked'); else startPhone(p.ws, d);
    notifyDevices();
    res.json({ ok: true });
  });
  api.put('/devices/:id', (q, res) => {
    const before = devices.byId(q.params.id);
    const d = devices.update(q.params.id, { name: q.body?.name, perms: q.body?.perms, blocked: q.body?.blocked });
    if (!before || !d) { res.status(404).json({ error: 'not found' }); return; }
    if (d.blocked) kickDevice(d.id, 4003);
    else if (d.perms.join() !== before.perms.join() || d.name !== before.name) kickDevice(d.id, 4005);
    notifyDevices();
    res.json({ ok: true });
  });
  api.delete('/devices/:id', (q, res) => {
    // Quitado: si vuelve, pide permiso de nuevo.
    if (devices.remove(q.params.id)) kickDevice(q.params.id, 4007);
    notifyDevices();
    res.json({ ok: true });
  });
  app.use('/api', api);
  app.use('/media', (q, res, next) => express.static(store.mediaDir())(q, res, next));
  // Modelos de voz (Lectura por voz), sin internet: resources/voice/<idioma>.tar.gz.
  app.use('/voice', express.static(join(opts.resourcesDir ?? 'resources', 'voice'), { maxAge: '30d' }));
  const toOperators = (msg: object) => { const s = JSON.stringify(msg); for (const c of opSocks) if (c.readyState === 1) c.send(s); };
  for (const m of modules) m(app, { store, opts, toOperators });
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
      obsPeers.close();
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
