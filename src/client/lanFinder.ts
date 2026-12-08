// Búsqueda de Avivo en la red: para teles y aparatos que no abren "avivo.local" y usan el link con número (IP).
// Si el router le cambia el IP al computador de Avivo, la pantalla (palco, link, proyector por la red…) deja de
// conectarse. Con la opción "Busca automática" (Links na rede) prendida, la pantalla recorre su red local, encuentra
// el MISMO Avivo (por su id) en el IP nuevo y se pasa sola a esa dirección. No usa internet.

import { tr } from './i18n';

const KEY = 'avivo.lanFind';
interface Saved { id: string; on: boolean }
const read = (): Saved | null => { try { return JSON.parse(localStorage.getItem(KEY) || 'null'); } catch { return null; } };
const write = (v: Saved) => { try { localStorage.setItem(KEY, JSON.stringify(v)); } catch { /* sin almacenamiento */ } };

/** ¿La página se abrió con un número (IP) de red local? Con nombre (avivo.local) o en el mismo PC no hace falta buscar. */
export function ipv4Host(h = location.hostname): number[] | null {
  const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(h);
  if (!m) return null;
  const n = m.slice(1).map(Number);
  return n[0] === 127 || n.some(x => x > 255) ? null : n;
}

/** Direcciones a probar: toda la red /24 empezando por las vecinas del IP viejo (el router suele dar uno cercano). */
export function candidates(old: number[], ports: number[]): { host: string; port: number }[] {
  const order: number[] = [old[3]]; // el mismo IP primero (por si solo cambió la puerta)
  for (let d = 1; d < 255; d++) for (const x of [old[3] + d, old[3] - d]) if (x >= 1 && x <= 254 && !order.includes(x)) order.push(x);
  const ip = (x: number) => `${old[0]}.${old[1]}.${old[2]}.${x}`;
  // 1) el mismo computador en las otras puertas; 2) la red entera en la puerta de siempre; 3) la red en las otras.
  const out = ports.map(port => ({ host: ip(old[3]), port }));
  for (const port of ports) for (const x of order.slice(1)) out.push({ host: ip(x), port });
  return out;
}

/** Al conectar: recuerda qué Avivo es y si la búsqueda está prendida (se lee ahora, porque sin conexión no se puede). */
export async function rememberServer() {
  if (!ipv4Host()) return;
  try {
    const [info, settings] = await Promise.all([fetch('/api/info').then(r => r.json()), fetch('/api/settings').then(r => r.json())]);
    if (info?.id) write({ id: String(info.id), on: settings?.lanSearch !== false });
  } catch { /* se intenta en la próxima conexión */ }
}

let searching = false, lastTry = 0;
let badge: HTMLDivElement | null = null;
const showBadge = (text: string | null) => {
  if (!text) { badge?.remove(); badge = null; return; }
  if (!badge) {
    badge = document.createElement('div');
    badge.style.cssText = 'position:fixed;left:12px;bottom:10px;z-index:99999;font:13px system-ui,sans-serif;color:#fff;background:rgba(0,0,0,.6);padding:5px 10px;border-radius:6px;pointer-events:none';
    document.body.appendChild(badge);
  }
  badge.textContent = text;
};

async function probe(host: string, port: number, id: string, ms = 1200): Promise<boolean> {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), ms);
  try {
    const r = await fetch(`http://${host}:${port}/api/info`, { signal: ctl.signal, cache: 'no-store' });
    const j = await r.json();
    return j?.id === id;
  } catch { return false; } finally { clearTimeout(t); }
}

/**
 * Sin conexión hace rato: busca el mismo Avivo en la red y, si lo encuentra, abre la misma página en su IP nuevo.
 * `stillLost` dice si se sigue sin conexión (si volvió sola, se deja de buscar).
 */
export async function searchServer(stillLost: () => boolean) {
  const saved = read();
  const old = ipv4Host();
  // Entre una vuelta completa y la siguiente, 30 s de descanso (la tele no queda consultando la red sin parar).
  if (searching || !saved?.on || !saved.id || !old || Date.now() - lastTry < 30_000) return;
  searching = true;
  lastTry = Date.now();
  let found = false;
  showBadge(tr('Avivo: procurando o computador na rede…', 'Avivo: buscando el computador en la red…'));
  try {
    const cur = Number(location.port || 80);
    const ports = [...new Set([cur, 3000, 3001, 3002])];
    const list = candidates(old, ports);
    for (let i = 0; i < list.length && stillLost(); i += 48) {
      const batch = list.slice(i, i + 48);
      const hits = await Promise.all(batch.map(c => probe(c.host, c.port, saved.id).then(ok => (ok ? c : null))));
      const hit = hits.find(Boolean);
      if (hit) {
        showBadge(tr('Avivo encontrado: reconectando…', 'Avivo encontrado: reconectando…'));
        found = true;
        location.replace(`http://${hit.host}:${hit.port}${location.pathname}${location.search}${location.hash}`);
        return;
      }
    }
  } finally {
    searching = false;
    lastTry = Date.now();
    if (!found) showBadge(null);
  }
}
