// WebSocket hacia la sala (portal o este mismo Avivo): reconecta solo (espera 0,5 s → 10 s) y manda un ping cada 25 s.
// Si el pong no llega en 10 s, la conexión se da por muerta (wifi del celular que se durmió) y se abre otra.
import type { FromRoom, ToRoom } from '../../shared/sala';

export type RoomStatus = 'off' | 'connecting' | 'on';

/** En la versión web boot.ts reemplaza window.WebSocket por uno de mentira (SharedWorker): aquí se usa el real. */
const Real: typeof WebSocket = (typeof window !== 'undefined' && (window as any).__RealWebSocket) || WebSocket;

export interface RoomSocket {
  send(m: ToRoom | Record<string, unknown>): boolean;
  close(): void;
  /** Al volver a la pantalla: ping ya (y reconecta si la conexión no está abierta). */
  wake(): void;
}

const PING_MS = 25000;
const PONG_MS = 10000;

export function openRoom(opts: {
  url: () => string;
  onMessage: (m: FromRoom) => void;
  onStatus: (s: RoomStatus) => void;
  /** Al cerrarse con un código propio (p. ej. 4003 = celular bloqueado): devolver true para no reintentar. */
  onClose?: (code: number, reason: string) => boolean | void;
}): RoomSocket {
  let ws: WebSocket | null = null, stop = false, delay = 500;
  let retry: ReturnType<typeof setTimeout> | undefined, beat: ReturnType<typeof setInterval> | undefined;
  let pongWait: ReturnType<typeof setTimeout> | undefined;

  const clearTimers = () => { clearInterval(beat); clearTimeout(pongWait); beat = undefined; pongWait = undefined; };
  /** Manda un ping y espera respuesta; sin respuesta en PONG_MS, la conexión está muerta. */
  const ping = () => {
    const s = ws;
    if (!s || s.readyState !== 1) return;
    try { s.send(JSON.stringify({ type: 'ping' })); } catch { /* se cierra abajo */ }
    if (!pongWait) pongWait = setTimeout(() => { pongWait = undefined; if (ws === s) kill(); }, PONG_MS);
  };
  /** Abandona la conexión actual (sin esperar su cierre) y abre otra. */
  const kill = () => {
    const s = ws;
    ws = null;
    clearTimers();
    try { s?.close(); } catch { /* ya cerrado */ }
    if (stop) return;
    opts.onStatus('connecting');
    clearTimeout(retry);
    delay = 500;
    schedule();
  };

  const open = () => {
    if (stop) return;
    opts.onStatus('connecting');
    let sock: WebSocket;
    try { sock = new Real(opts.url()); } catch { schedule(); return; }
    ws = sock;
    sock.onopen = () => {
      if (ws !== sock) return;
      delay = 500;
      opts.onStatus('on');
      clearTimers();
      beat = setInterval(ping, PING_MS);
    };
    sock.onmessage = e => {
      if (ws !== sock) return;
      // Cualquier mensaje prueba que la conexión vive.
      clearTimeout(pongWait); pongWait = undefined;
      try { const m = JSON.parse(String(e.data)) as FromRoom; if (m && typeof m.type === 'string') opts.onMessage(m); } catch { /* mensaje roto: se ignora */ }
    };
    sock.onclose = e => {
      if (ws !== sock) return; // una conexión abandonada (kill) o reemplazada: no cuenta
      ws = null;
      clearTimers();
      if (!stop && opts.onClose?.(e.code, e.reason ?? '')) { stop = true; clearTimeout(retry); opts.onStatus('off'); return; }
      if (!stop) { opts.onStatus('connecting'); schedule(); }
    };
    sock.onerror = () => { try { sock.close(); } catch { /* ya cerrado */ } };
  };
  const schedule = () => { clearTimeout(retry); retry = setTimeout(open, delay); delay = Math.min(delay * 2, 10000); };

  open();
  return {
    send(m) { if (ws?.readyState === 1) { ws.send(JSON.stringify(m)); return true; } return false; },
    close() { stop = true; clearTimeout(retry); clearTimers(); opts.onStatus('off'); const s = ws; ws = null; try { s?.close(); } catch { /* ya cerrado */ } },
    wake() {
      if (stop) return;
      if (ws?.readyState === 1) { ping(); return; }
      if (ws?.readyState === 0) return; // ya está conectando
      clearTimeout(retry); delay = 500; open();
    },
  };
}

/** http(s)://host → ws(s)://host (para la URL del portal). */
export const wsBase = (origin: string) => origin.replace(/^http/i, 'ws').replace(/\/+$/, '');
