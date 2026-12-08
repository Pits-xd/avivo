// WebSocket hacia la sala del portal: reconecta solo (espera 0,5 s → 10 s) y manda un ping cada 25 s.
import type { FromRoom, ToRoom } from '../../shared/sala';

export type RoomStatus = 'off' | 'connecting' | 'on';

/** En la versión web boot.ts reemplaza window.WebSocket por uno de mentira (SharedWorker): aquí se usa el real. */
const Real: typeof WebSocket = (typeof window !== 'undefined' && (window as any).__RealWebSocket) || WebSocket;

export interface RoomSocket { send(m: ToRoom): boolean; close(): void }

export function openRoom(opts: {
  url: () => string;
  onMessage: (m: FromRoom) => void;
  onStatus: (s: RoomStatus) => void;
}): RoomSocket {
  let ws: WebSocket | null = null, stop = false, delay = 500;
  let retry: ReturnType<typeof setTimeout> | undefined, beat: ReturnType<typeof setInterval> | undefined;

  const open = () => {
    if (stop) return;
    opts.onStatus('connecting');
    let sock: WebSocket;
    try { sock = new Real(opts.url()); } catch { schedule(); return; }
    ws = sock;
    sock.onopen = () => {
      delay = 500;
      opts.onStatus('on');
      beat = setInterval(() => { if (sock.readyState === 1) sock.send(JSON.stringify({ type: 'ping' })); }, 25000);
    };
    sock.onmessage = e => {
      try { const m = JSON.parse(String(e.data)) as FromRoom; if (m && typeof m.type === 'string') opts.onMessage(m); } catch { /* mensaje roto: se ignora */ }
    };
    sock.onclose = () => { clearInterval(beat); if (ws === sock) ws = null; if (!stop) { opts.onStatus('connecting'); schedule(); } };
    sock.onerror = () => { try { sock.close(); } catch { /* ya cerrado */ } };
  };
  const schedule = () => { retry = setTimeout(open, delay); delay = Math.min(delay * 2, 10000); };

  open();
  return {
    send(m) { if (ws?.readyState === 1) { ws.send(JSON.stringify(m)); return true; } return false; },
    close() { stop = true; clearTimeout(retry); clearInterval(beat); opts.onStatus('off'); try { ws?.close(); } catch { /* ya cerrado */ } ws = null; },
  };
}

/** http(s)://host → ws(s)://host (para la URL del portal). */
export const wsBase = (origin: string) => origin.replace(/^http/i, 'ws').replace(/\/+$/, '');
