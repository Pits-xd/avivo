// Sala de asistencia en la nube (avivo.igrejadonomedejesus.com/att/v1/<sala>): para quien cuenta sin el Wi-Fi de la iglesia.
// Avivo sube el código, los grupos y la cuenta de hoy; el celular cuenta ahí; Avivo lee los cambios y los avisos.
// Funciones puras: las usa el worker de Cloudflare (web/updates/worker.js) y las pruebas.
import { attFromInput, attMerge, attTotal, newCount, type AttCount, type AttGroup } from './attendance';

export interface AttEvent { seq: number; event: 'join' | 'update' | 'done'; by: string; total?: number }
export interface AttRoom {
  keyHash: string;
  code: string;
  date: string;
  groups: AttGroup[];
  count: AttCount | null;
  /** Sube con cada cambio. */
  rev: number;
  /** Quién hizo el último cambio de la cuenta: Avivo no vuelve a tomar lo que él mismo subió. */
  last: 'host' | 'phone';
  events: AttEvent[];
  seq: number;
}

const EVENTS_MAX = 50;
export const ROOM_RE = /^[A-Za-z0-9_-]{22,64}$/;
const clean = (s: unknown, max: number) => String(s ?? '').replace(/[\u0000-\u001f]/g, '').trim().slice(0, max);

export function emptyRoom(keyHash: string): AttRoom {
  return { keyHash, code: '', date: '', groups: [], count: null, rev: 0, last: 'host', events: [], seq: 0 };
}

/** Avivo sube su estado. La cuenta de Avivo reemplaza la de la nube (el operador manda). */
export function roomHostPut(r: AttRoom, body: any): AttRoom {
  const groups: AttGroup[] = Array.isArray(body?.groups)
    ? body.groups.slice(0, 30).filter((g: any) => g && typeof g.id === 'string' && typeof g.name === 'string')
      .map((g: any) => ({ id: clean(g.id, 40), name: clean(g.name, 60) }))
    : r.groups;
  const date = /^\d{4}-\d{2}-\d{2}$/.test(String(body?.date ?? '')) ? String(body.date) : r.date;
  const code = /^\d{4}$/.test(String(body?.code ?? '')) ? String(body.code) : r.code;
  let count = r.count;
  if (body && 'count' in body) {
    count = body.count && typeof body.count === 'object'
      ? attMerge(attFromInput(newCount(date, groups, clean(body.count.title, 80)), body.count.groups), groups)
      : null;
    if (count && body.count) count = { ...count, by: clean(body.count.by, 60) || undefined, done: !!body.count.done, at: Number(body.count.at) || 0 };
  } else if (count) count = attMerge(count, groups);
  // Un día nuevo empieza sin avisos viejos.
  const events = date !== r.date ? [] : r.events;
  return { ...r, groups, date, code, count, events, rev: r.rev + 1, last: body && 'count' in body ? 'host' : r.last };
}

const push = (r: AttRoom, e: Omit<AttEvent, 'seq'>): AttRoom => {
  const seq = r.seq + 1;
  return { ...r, seq, events: [...r.events, { ...e, seq }].slice(-EVENTS_MAX) };
};
const today = (r: AttRoom) => r.count ?? newCount(r.date, r.groups);

export type PhoneAction = 'join' | 'state' | 'count' | 'done';

/** Lo que pide el celular. Devuelve la sala nueva (o null si no cambia) y la respuesta. */
export function roomPhone(r: AttRoom, action: PhoneAction, body: any, now: number): { room: AttRoom | null; status: number; res: any } {
  if (!r.code || String(body?.code ?? '') !== r.code) return { room: null, status: 403, res: { error: 'código' } };
  const name = clean(body?.name, 60) || 'Contador';
  if (action === 'state') return { room: null, status: 200, res: { count: attMerge(today(r), r.groups) } };
  if (action === 'join') {
    const room = push(r, { event: 'join', by: name });
    return { room, status: 200, res: { groups: r.groups, count: attMerge(today(r), r.groups), date: r.date } };
  }
  if (action === 'count') {
    let c = attFromInput(attMerge(today(r), r.groups), body?.groups);
    if (typeof body?.title === 'string') c = { ...c, title: clean(body.title, 80) };
    c = { ...c, at: now, by: name };
    const room = push({ ...r, count: c, rev: r.rev + 1, last: 'phone' }, { event: 'update', by: name, total: attTotal(c) });
    return { room, status: 200, res: { count: c } };
  }
  if (!r.count) return { room: null, status: 400, res: { error: 'nada contado' } };
  const c = { ...r.count, done: true, at: now, by: name };
  const room = push({ ...r, count: c, rev: r.rev + 1, last: 'phone' }, { event: 'done', by: name, total: attTotal(c) });
  return { room, status: 200, res: { count: c } };
}

/** Lo que lee Avivo: avisos nuevos desde `since` y la cuenta si la cambió el celular. */
export function roomHostGet(r: AttRoom, since: number) {
  return { rev: r.rev, seq: r.seq, last: r.last, count: r.count, events: r.events.filter(e => e.seq > since) };
}
