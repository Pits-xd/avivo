// Estado chico del control remoto que cambia seguido (chat, aviso flotante, no leídos) fuera del árbol de React:
// así un mensaje nuevo o un "Enviado" no vuelven a dibujar la pestaña abierta, solo el componente que los muestra.
import { useSyncExternalStore } from 'react';
import type { ChatMsg } from '../../shared/chat';
import type { ChatLine } from '../chat/ChatView';

export interface Store<T> { get(): T; set(v: T | ((p: T) => T)): void; sub(l: () => void): () => void }

export function store<T>(init: T): Store<T> {
  let v = init;
  const ls = new Set<() => void>();
  return {
    get: () => v,
    set(n) { const nv = typeof n === 'function' ? (n as (p: T) => T)(v) : n; if (nv === v) return; v = nv; ls.forEach(l => l()); },
    sub(l) { ls.add(l); return () => { ls.delete(l); }; },
  };
}
export const useStore = <T,>(s: Store<T>): T => useSyncExternalStore(s.sub, s.get, s.get);

/** Id corto para reconocer el eco de un mensaje propio. */
export const newCid = () => {
  const a = 'abcdefghijkmnopqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const b = new Uint8Array(8);
  crypto.getRandomValues(b);
  return Array.from(b, x => a[x % a.length]).join('');
};

/** Historial del día: los del servidor + los propios que aún no confirmó (los que quedaron "enviando" pasan a fallidos). */
export function mergeHistory(server: ChatMsg[], local: ChatLine[]): ChatLine[] {
  const got = new Set(server.map(m => m.cid).filter(Boolean));
  const mine = local.filter(m => m.st && m.cid && !got.has(m.cid)).map(m => ({ ...m, st: 'failed' as const }));
  return [...server, ...mine].slice(-200);
}

/** Llega un mensaje: si es el eco de uno propio, lo reemplaza (confirmado); si no, se agrega. */
export function addIncoming(list: ChatLine[], msg: ChatMsg): ChatLine[] {
  if (msg.cid) {
    const i = list.findIndex(m => m.st && m.cid === msg.cid);
    if (i >= 0) { const n = list.slice(); n[i] = msg; return n; }
  }
  if (list.some(m => m.id === msg.id)) return list;
  return [...list, msg].slice(-200);
}
