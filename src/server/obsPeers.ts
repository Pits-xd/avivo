// Plugins de OBS conectados a la vez (role=obsplugin). Todos siguen conectados; uno solo es el principal: recibe las
// órdenes y es el que ve el Operador. De los demás se recuerda su hello y su estado, por si les toca.
import type { WebSocket } from 'ws';
import type { ObsState } from '../shared/obsBridge';

export interface ObsPeer {
  ws: WebSocket;
  /** Está en la misma PC que Avivo. */
  local: boolean;
  addr: string;
  hello: { caps: string[]; plugin?: string; obs?: string };
  state: ObsState | null;
  /** Se le mandó un ping y todavía no se sabe nada de él. */
  waiting: boolean;
  /** Pings seguidos sin respuesta. */
  missed: number;
  /** Conectó otro desde la misma dirección: si este resulta muerto, es el mismo OBS que volvió y hereda su lugar. */
  heir?: ObsPeer;
  probe?: NodeJS.Timeout;
}

/** Tope por tipo (esta PC / otras): los de otras máquinas nunca dejan afuera al OBS de esta. */
const MAX_PER_KIND = 8;
/** Pings seguidos sin respuesta para dar por muerta una conexión. */
const MAX_MISSED = 3;
/** Al volver alguien desde la misma dirección se pregunta más rápido, con un ping menos. */
const MAX_PROBES = 2;

export function createObsPeers(o: {
  pingMs: number; probeMs: number;
  /** Cambió el principal (o ya no hay). `left`: el anterior se fue; si no, otro le quitó el lugar. */
  onPrimary: (left: boolean) => void;
  /** Entró o salió un secundario. */
  onCount: () => void;
}) {
  /** Por antigüedad. */
  const peers: ObsPeer[] = [];
  let primary: ObsPeer | null = null;

  /**
   * Elige el principal: el de esta PC gana, apenas cuenta su estado (mientras OBS abre no puede cumplir órdenes);
   * entre iguales se queda el que está. Si el principal se fue, sigue el de esta PC,
   * `heir`, o el más antiguo. Uno que no está contestando solo se elige si no hay otro. true si cambió.
   */
  function elect(heir?: ObsPeer): boolean {
    const ok = peers.filter(p => !p.missed);
    const okLocal = ok.find(p => p.local && p.state);
    const here = !!primary && peers.includes(primary);
    if (here && (primary!.local || !okLocal)) return false;
    const next = okLocal ?? (heir && peers.includes(heir) ? heir : undefined) ?? ok.find(p => p.state) ?? ok[0] ?? peers.find(p => p.local) ?? peers[0] ?? null;
    if (next === primary) return false;
    primary = next;
    o.onPrimary(!here);
    return true;
  }

  /** Llegó algo de él: está vivo. */
  function heard(p: ObsPeer) {
    p.waiting = false;
    p.heir = undefined;
    clearInterval(p.probe);
    p.probe = undefined;
    if (!p.missed) return;
    p.missed = 0;
    elect();
  }

  function ping(p: ObsPeer) {
    p.waiting = true;
    if (p.ws.readyState === 1) p.ws.ping();
  }

  /** Pregunta ya mismo si sigue vivo, sin esperar la ronda normal. */
  function probe(p: ObsPeer) {
    if (p.probe) return;
    let sent = 1;
    ping(p);
    p.probe = setInterval(() => {
      if (sent++ >= MAX_PROBES) p.ws.terminate(); // terminate dispara 'close'
      else ping(p);
    }, o.probeMs);
  }

  // Cuenta rondas, no tiempo: si Avivo se traba o la PC se suspende, al volver nadie pasa por muerto de golpe.
  const beat = setInterval(() => {
    for (const p of [...peers]) {
      if (p.waiting && ++p.missed >= MAX_MISSED) p.ws.terminate();
      else ping(p);
    }
  }, o.pingMs);

  /** null si ya hay demasiados. */
  function add(ws: WebSocket, local: boolean, addr: string): ObsPeer | null {
    if (peers.filter(p => p.local === local).length >= MAX_PER_KIND) return null;
    const p: ObsPeer = { ws, local, addr, hello: { caps: [] }, state: null, waiting: false, missed: 0 };
    for (const old of peers) if (old.addr === addr) { old.heir = p; probe(old); }
    peers.push(p);
    for (const ev of ['message', 'ping', 'pong'] as const) ws.on(ev, () => heard(p));
    ws.on('error', () => { /* sigue un 'close' */ });
    ws.on('close', () => {
      clearInterval(p.probe);
      const i = peers.indexOf(p);
      if (i < 0) return;
      peers.splice(i, 1);
      const heir = p.heir && peers.includes(p.heir) ? p.heir : undefined;
      if (heir) { peers.splice(peers.indexOf(heir), 1); peers.splice(i, 0, heir); }
      if (!elect(heir)) o.onCount();
    });
    if (!elect()) o.onCount();
    return p;
  }

  return {
    add,
    /** Guarda el estado de un plugin; con el primero puede tocarle ser el principal. */
    setState: (p: ObsPeer, s: ObsState | null) => { p.state = s; elect(); },
    primary: () => primary,
    count: () => peers.length,
    close: () => { clearInterval(beat); for (const p of peers) clearInterval(p.probe); },
  };
}
