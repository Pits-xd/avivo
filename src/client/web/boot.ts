// Versión web: arranque. Prepara el navegador y después abre la misma app de siempre (main.tsx).
// - Service worker (sw.ts): app sin internet + /api/* y /media/* guardados en el navegador.
// - SharedWorker (live.ts): reemplaza el WebSocket /ws del servidor entre las ventanas.

import { getLang } from '../i18n';

const L = (ptText: string, esText: string) => (getLang() === 'es' ? esText : ptText); // antes do React: sem `tr`
const BASE = import.meta.env.BASE_URL; // "/area/avivo/"

function show(msg: string) {
  const root = document.getElementById('root');
  if (root) root.innerHTML = `<div style="font:16px/1.5 system-ui,sans-serif;color:#fff;background:#111;height:100vh;display:grid;place-items:center;text-align:center;padding:24px">${msg}</div>`;
}

/** WebSocket de mentira: habla con el SharedWorker. ws.ts no cambia. */
class LiveSocket {
  static CONNECTING = 0; static OPEN = 1; static CLOSING = 2; static CLOSED = 3;
  readyState = 0;
  onopen: ((e: Event) => void) | null = null;
  onmessage: ((e: MessageEvent) => void) | null = null;
  onclose: ((e: CloseEvent) => void) | null = null;
  onerror: ((e: Event) => void) | null = null;
  private port: MessagePort;

  constructor(url: string) {
    const role = new URL(url, location.href).searchParams.get('role') ?? 'proyector';
    const w = new SharedWorker(new URL('./live.ts', import.meta.url), { type: 'module', name: 'avivo-live' });
    this.port = w.port;
    this.port.onmessage = e => this.onmessage?.(new MessageEvent('message', { data: JSON.stringify(e.data) }));
    this.port.start();
    this.port.postMessage({ type: 'hello', role });
    queueMicrotask(() => { this.readyState = 1; this.onopen?.(new Event('open')); });
    addEventListener('pagehide', () => this.port.postMessage({ type: 'bye' }));
  }
  send(data: string) { if (this.readyState === 1) this.port.postMessage(JSON.parse(data)); }
  close() {
    if (this.readyState >= 2) return;
    this.readyState = 3;
    this.port.postMessage({ type: 'bye' });
    this.port.close();
    this.onclose?.(new CloseEvent('close', { code: 1000 }));
  }
}

async function start() {
  if (!('serviceWorker' in navigator) || typeof SharedWorker === 'undefined' || !('indexedDB' in window)) {
    show(L('Este navegador não serve para o projetor.<br>Abra esta página no <b>Google Chrome</b> ou no <b>Microsoft Edge</b>.', 'Este navegador no sirve para el proyector.<br>Abre esta página en <b>Google Chrome</b> o <b>Microsoft Edge</b>.'));
    return;
  }
  try {
    const reg = await navigator.serviceWorker.register(BASE + 'sw.js', { scope: BASE });
    // Recarga forzada (Ctrl+Shift+R): ya hay service worker pero no controla esta página.
    if (!navigator.serviceWorker.controller && reg.active && !sessionStorage.getItem('avivo.sw-reload')) {
      sessionStorage.setItem('avivo.sw-reload', '1');
      location.reload();
      return;
    }
    sessionStorage.removeItem('avivo.sw-reload');
    if (!navigator.serviceWorker.controller) {
      show(L('Preparando o projetor para usar sem internet…', 'Preparando el proyector para usar sin internet…'));
      await new Promise<void>(res => navigator.serviceWorker.addEventListener('controllerchange', () => res(), { once: true }));
    }
  } catch (e) {
    console.error(e);
    show(L('Não foi possível preparar o projetor. Verifique a conexão e recarregue a página.', 'No se pudo preparar el proyector. Revisa la conexión y recarga la página.'));
    return;
  }
  navigator.storage?.persist?.().catch(() => {});
  (window as any).__RealWebSocket = window.WebSocket; // la sala del portal (src/client/sala) necesita el WebSocket real
  (window as any).WebSocket = LiveSocket;
  await import('../main');
}

start();
