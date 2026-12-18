// Hub del chat del culto: cada conexión (celular, operador, OBS) se engancha y recibe el historial de hoy y los
// mensajes nuevos. El historial vive en chat.json del perfil y se vacía al cambiar el día.
import { randomBytes } from 'node:crypto';
import { join } from 'node:path';
import type { WebSocket } from 'ws';
import { localDate } from '../shared/attendance';
import { chatAdd, chatToday, cleanCid, cleanChatText, phoneChatName, type ChatDay, type ChatMsg, type ChatRole } from '../shared/chat';
import { readJson, writeJson, type Store } from './store';

const FIXED: Record<ChatRole, string | null> = { op: 'Operador', obs: 'OBS', phone: null };

export function createChat(store: Store, now: () => number = Date.now) {
  const socks = new Set<WebSocket>();
  const file = () => join(store.profileDir(), 'chat.json');
  const today = () => localDate(now());
  const send = (c: WebSocket, m: unknown) => { if (c.readyState === 1) c.send(JSON.stringify(m)); };

  function post(role: ChatRole, name: unknown, text: unknown, cid?: unknown): ChatMsg | null {
    const t = cleanChatText(text);
    if (!t) return null;
    const msg: ChatMsg = { id: randomBytes(6).toString('base64url'), at: now(), from: FIXED[role] ?? phoneChatName(name), role, text: t };
    const c = cleanCid(cid);
    if (c) msg.cid = c;
    writeJson(file(), chatAdd(readJson<ChatDay>(file()), today(), msg));
    for (const c of socks) send(c, { type: 'chat.msg', msg });
    return msg;
  }

  /**
   * Engancha una conexión: le manda el historial y atiende sus `chat.send`. Devuelve true si el mensaje era del chat.
   * `fixedName`: el nombre aprobado del celular (manda sobre el que venga en el mensaje).
   * Límite: ráfagas de hasta 5 mensajes y después uno cada 300 ms; lo que se pasa vuelve como `chat.error` con su `cid`.
   */
  function attach(ws: WebSocket, role: ChatRole, fixedName?: string) {
    socks.add(ws);
    send(ws, { type: 'chat.history', msgs: chatToday(readJson<ChatDay>(file()), today()) });
    let tokens = 5, refill = now();
    ws.on('close', () => socks.delete(ws));
    return (m: any): boolean => {
      if (m?.type !== 'chat.send') return false;
      if (!cleanChatText(m.text)) return true; // vacío: no cuenta para el límite
      const t = now();
      tokens = Math.min(5, tokens + (t - refill) / 300);
      refill = t;
      if (tokens < 1) { send(ws, { type: 'chat.error', reason: 'rate', cid: cleanCid(m.cid) }); return true; }
      tokens -= 1;
      post(role, fixedName ?? m.name, m.text, m.cid);
      return true;
    };
  }

  return { attach, post, history: () => chatToday(readJson<ChatDay>(file()), today()) };
}
