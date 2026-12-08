import { useEffect, useRef, useState, useCallback, useSyncExternalStore } from 'react';
import { initialState } from '../shared/live';
import type { Command, LiveState } from '../shared/types';
import { parseAudioLevel } from '../shared/audioReactive';
import { setAudioSender, setRemoteLevel } from './backgrounds/audioLevel';
import { rememberServer, searchServer } from './lanFinder';
import type { ObsCmd, ObsInfo } from '../shared/obsBridge';
import { makeObsRequester, type ObsResult } from './obsRequester';

export { makeObsRequester };

const NO_OBS: ObsInfo = { connected: false, caps: [], state: null, autoOn: false };

/**
 * Estado de OBS fuera del estado en vivo: el plugin lo manda hasta 4 veces por segundo (el tiempo de transmisión).
 * Si viviera junto al resto, cada mensaje volvería a armar el Operador entero; así solo se redibuja lo que lo usa
 * (panel OBS, cámara, escenas automáticas) con useObs().
 */
let obsNow: ObsInfo = NO_OBS;
let obsKey = JSON.stringify(NO_OBS);
const obsSubs = new Set<() => void>();
function setObsInfo(o: ObsInfo) {
  const k = JSON.stringify(o);
  if (k === obsKey) return;
  obsKey = k;
  obsNow = o;
  for (const f of obsSubs) f();
}
const subscribeObs = (f: () => void) => { obsSubs.add(f); return () => { obsSubs.delete(f); }; };
/** Lo último que se sabe de OBS (para leerlo en un evento sin redibujar). */
export const getObs = () => obsNow;
/** Estado de OBS para un componente: se redibuja solo cuando OBS cambia. */
export function useObs(): ObsInfo { return useSyncExternalStore(subscribeObs, getObs, getObs); }

export type Role = 'operador' | 'proyector' | 'obs' | 'escenario' | 'remoto' | 'link';

/** Diferencia con el reloj del servidor (otra PC en la red puede tener la hora corrida). */
let skew = 0;
/** Hora del servidor según este cliente: la usan el video y los temporizadores. */
export const serverNow = () => Date.now() + skew;

/** Conexiones abiertas de esta ventana: por ahí sale el nivel de audio medido aquí (no es un comando). */
const sockets = new Set<WebSocket>();
setAudioSender(v => {
  for (const ws of sockets) if (ws.readyState === 1) { ws.send(JSON.stringify({ type: 'audioLevel', v })); return; }
});

/** Estado en vivo compartido. Reconecta solo (máx 2 s entre intentos). */
export function useLive(role: Role, pin?: string | null) {
  const [state, setState] = useState<LiveState>(initialState);
  const [connected, setConnected] = useState(false);
  const [rejected, setRejected] = useState(false);
  const wsRef = useRef<WebSocket | null>(null);
  const reqRef = useRef<ReturnType<typeof makeObsRequester> | null>(null);
  if (!reqRef.current) {
    reqRef.current = makeObsRequester(m => { const ws = wsRef.current; if (ws?.readyState === 1) ws.send(JSON.stringify(m)); });
  }

  useEffect(() => {
    if (role === 'remoto' && !pin) return;
    let stop = false, delay = 250, timer: number | undefined;
    // Pantallas (palco, links, proyector por la red): si se pierde Avivo más de 10 s, buscarlo en la red (IP nuevo).
    const screen = role !== 'operador' && role !== 'remoto';
    let lostAt = 0, up = false;
    const open = () => {
      const proto = location.protocol === 'https:' ? 'wss' : 'ws';
      const ws = new WebSocket(`${proto}://${location.host}/ws?role=${role}${pin ? `&pin=${pin}` : ''}`);
      wsRef.current = ws;
      sockets.add(ws);
      ws.onopen = () => { setConnected(true); setRejected(false); delay = 250; up = true; lostAt = 0; if (screen) void rememberServer(); };
      ws.onmessage = e => {
        const m = JSON.parse(e.data);
        if (m.type === 'audioLevel') { const v = parseAudioLevel(m); if (v !== null) setRemoteLevel(v); return; }
        if (m.type === 'obs.result') { reqRef.current!.onResult(m); return; }
        if (m.type === 'obs') { if (m.obs) setObsInfo(m.obs); return; }
        if (m.type !== 'state') return;
        if (typeof m.now === 'number') skew = m.now - Date.now();
        setState(m.state);
        if (m.obs) setObsInfo(m.obs);
      };
      ws.onclose = e => {
        sockets.delete(ws);
        reqRef.current!.closeAll();
        setConnected(false);
        setObsInfo(NO_OBS);
        up = false;
        if (e.code === 4001) { setRejected(true); return; }
        if (screen) {
          lostAt ||= Date.now();
          if (Date.now() - lostAt > 10_000) void searchServer(() => !up && !stop);
        }
        if (!stop) timer = window.setTimeout(open, (delay = Math.min(delay * 2, 2000)));
      };
    };
    open();
    return () => { stop = true; clearTimeout(timer); wsRef.current?.close(); };
  }, [role, pin]);

  const send = useCallback((cmd: Command) => {
    const ws = wsRef.current;
    if (ws?.readyState === 1) ws.send(JSON.stringify({ type: 'cmd', cmd }));
  }, []);

  const sendObs = useCallback((cmd: ObsCmd): Promise<ObsResult> => {
    if (wsRef.current?.readyState !== 1) return Promise.resolve({ ok: false, error: 'desconectado' });
    return reqRef.current!.request(cmd);
  }, []);

  return { state, send, connected, rejected, sendObs };
}

/** Reloj que se actualiza cada `ms` (para temporizador y hora). */
export function useNow(ms = 250) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => { const i = setInterval(() => setNow(Date.now()), ms); return () => clearInterval(i); }, [ms]);
  return now;
}

export function fmtMs(ms: number) {
  const neg = ms < 0;
  const s = Math.floor(Math.abs(ms) / 1000);
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
  const body = h ? `${h}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}` : `${m}:${String(sec).padStart(2, '0')}`;
  return (neg ? '-' : '') + body;
}
