// Lista de música del operador (audios del PC y links de YouTube). Solo la lógica: sin audio ni React, para probarla.

export type QItem = {
  id: string;
  kind: 'file' | 'yt';
  title: string;
  /** Archivo del PC (kind 'file'). */
  url?: string;
  /** YouTube: video suelto y/o lista. */
  video?: string;
  list?: string;
  startS?: number;
  /** YouTube: ver el video en el panel (y poder proyectarlo) o solo escucharlo. */
  mode: 'audio' | 'video';
  /** No se pudo reproducir (archivo borrado, sin internet, video bloqueado). No se guarda. */
  error?: boolean;
};

export type QState = { items: QItem[]; cur: number; repeat: boolean; shuffle: boolean; duck: boolean; volume: number };

export const emptyQueue = (): QState => ({ items: [], cur: 0, repeat: false, shuffle: false, duck: true, volume: 1 });

const newId = () => (typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : Math.random().toString(36).slice(2));

export function qAdd(s: QState, it: Omit<QItem, 'id'>): QState {
  return { ...s, items: [...s.items, { ...it, id: newId() }] };
}

/** Índice del audio del PC con esta url, o -1. */
export function qFindUrl(s: QState, url: string): number {
  return s.items.findIndex(x => x.kind === 'file' && x.url === url);
}

export function qRemove(s: QState, id: string): QState {
  const i = s.items.findIndex(x => x.id === id);
  if (i < 0) return s;
  const items = s.items.filter(x => x.id !== id);
  let cur = s.cur;
  if (i < cur) cur--;
  if (cur >= items.length) cur = Math.max(0, items.length - 1);
  return { ...s, items, cur };
}

export function qMove(s: QState, from: number, to: number): QState {
  if (from === to || from < 0 || from >= s.items.length || to < 0 || to >= s.items.length) return s;
  const items = [...s.items];
  const [it] = items.splice(from, 1);
  items.splice(to, 0, it);
  const curId = s.items[s.cur]?.id;
  const cur = curId ? items.findIndex(x => x.id === curId) : s.cur;
  return { ...s, items, cur };
}

/** Índice de la pista siguiente (dir 1) o anterior (dir -1). -1 = se acabó la lista. Salta las que tienen error. */
export function qStep(s: QState, dir: 1 | -1, rand: () => number = Math.random): number {
  const n = s.items.length;
  if (!n) return -1;
  const ok = (i: number) => !s.items[i].error;
  if (s.shuffle && dir === 1) {
    const pool = s.items.map((_, i) => i).filter(i => i !== s.cur && ok(i));
    if (!pool.length) return s.repeat && ok(s.cur) ? s.cur : -1;
    return pool[Math.min(pool.length - 1, Math.floor(rand() * pool.length))];
  }
  for (let k = 1; k <= n; k++) {
    let i = s.cur + dir * k;
    if (i >= n || i < 0) {
      if (dir === -1) return s.cur;
      if (!s.repeat) return -1;
      i = ((i % n) + n) % n;
    }
    if (ok(i)) return i;
  }
  return -1;
}

export function qSave(s: QState): string {
  return JSON.stringify({ ...s, items: s.items.map(({ error: _e, ...it }) => it) });
}

export function qLoad(raw: string | null): QState {
  const base = emptyQueue();
  if (!raw) return base;
  try {
    const o = JSON.parse(raw);
    if (!o || !Array.isArray(o.items)) return base;
    const items: QItem[] = o.items.filter((x: QItem) => x && typeof x.id === 'string' && (x.kind === 'file' || x.kind === 'yt') && typeof x.title === 'string')
      .map((x: QItem) => ({ ...x, mode: x.mode === 'video' ? 'video' : 'audio', error: undefined }));
    for (const it of items) delete it.error;
    return {
      items,
      cur: Number.isInteger(o.cur) && o.cur >= 0 && o.cur < items.length ? o.cur : 0,
      repeat: !!o.repeat, shuffle: !!o.shuffle, duck: o.duck !== false,
      volume: typeof o.volume === 'number' && o.volume >= 0 && o.volume <= 1 ? o.volume : 1,
    };
  } catch { return base; }
}
