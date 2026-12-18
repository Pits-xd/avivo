// Televisores con INJ TV: la última orden del Operador para cada uno y lo que cada uno cuenta de sí mismo.
// Cada televisor pregunta por GET /api/tv cada 2 s (ver src/shared/tv.ts). Estado y órdenes en memoria;
// solo los nombres que puso el Operador se guardan (app.json → tvNames), así esos televisores siguen en
// la lista aunque estén apagados.
import { cleanTvField, cleanTvId, nextOrder, TV_FORGET_MS, TV_ONLINE_MS, type TvCmd, type TvInfo, type TvOrder } from '../shared/tv';

/** Respuesta: la última orden arriba (INJ TV 0.7 lee solo seq y screen) y, si el televisor dice cuál vio
 * (`since`), todas las más nuevas en `orders`: así dos órdenes seguidas (link y volumen) no se pisan. */
export interface TvPoll { seq: number; screen: string | null; link?: string; vol?: string; orders?: TvOrder[] }

const KEEP_ORDERS = 10;

interface Entry { info: TvInfo; seen: number; orders: TvOrder[] }

export interface TvOptions {
  clock?: () => number;
  /** Nombres puestos por el Operador (id → nombre). */
  names?: Record<string, string>;
  saveNames?: (names: Record<string, string>) => void;
}

export function createTv(notify: (list: TvInfo[]) => void, o: TvOptions = {}) {
  const clock = o.clock ?? Date.now;
  const names: Record<string, string> = { ...(o.names ?? {}) };
  const tvs = new Map<string, Entry>();
  for (const [id, name] of Object.entries(names)) tvs.set(id, { info: { id, name, online: false }, seen: 0, orders: [] });
  let lastSent = '';

  const list = (): TvInfo[] => [...tvs.values()].map(e => e.info).sort((a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id));
  const publish = () => {
    const l = list();
    const s = JSON.stringify(l);
    if (s === lastSent) return;
    lastSent = s;
    notify(l);
  };
  const num = (v: unknown, lo: number, hi: number) => { const n = Number(v); return typeof v === 'string' && v !== '' && Number.isFinite(n) ? Math.min(hi, Math.max(lo, Math.round(n))) : undefined; };

  return {
    list,

    /** El Operador manda a un televisor. null si ese televisor no existe. */
    order(id: string, cmd: TvCmd): TvOrder | null {
      const e = tvs.get(id);
      if (!e) return null;
      const ord = nextOrder(e.orders.at(-1) ?? null, cmd, clock());
      e.orders = [...e.orders, ord].slice(-KEEP_ORDERS);
      return ord;
    },

    /** Un televisor pregunta (query: id, since, screen, link, v, name, vol, muted) y recibe sus órdenes. */
    poll(q: Record<string, unknown>): TvPoll {
      const id = cleanTvId(q.id);
      const e = tvs.get(id) ?? { info: { id, name: '', online: false }, seen: 0, orders: [] as TvOrder[] };
      tvs.set(id, e);
      e.seen = clock();
      const screen = cleanTvField(q.screen, 20);
      const info: TvInfo = {
        id, online: true,
        name: names[id] ?? cleanTvField(q.name) ?? 'Televisor',
        screen,
        link: screen === 'palco' ? cleanTvField(q.link, 40) : undefined,
        version: cleanTvField(q.v, 20),
        vol: num(q.vol, 0, 100),
        muted: q.muted === '1' ? true : q.muted === '0' ? false : undefined,
      };
      for (const k of Object.keys(info) as (keyof TvInfo)[]) if (info[k] === undefined) delete info[k];
      e.info = info;
      publish();
      const ord = e.orders.at(-1);
      const r: TvPoll = { seq: ord?.seq ?? 0, screen: ord?.screen ?? null };
      if (ord?.link) r.link = ord.link;
      if (ord?.vol) r.vol = ord.vol;
      const since = Number(q.since);
      if (typeof q.since === 'string' && Number.isFinite(since)) r.orders = e.orders.filter(x => x.seq > since);
      return r;
    },

    /** El Operador le pone nombre (queda guardado). Vacío: vuelve al nombre que manda el televisor. */
    rename(id: string, name: unknown) {
      const e = tvs.get(id);
      if (!e) return;
      const n = cleanTvField(name);
      if (n) names[id] = n; else delete names[id];
      o.saveNames?.({ ...names });
      e.info = { ...e.info, name: n ?? 'Televisor' };
      publish();
    },

    /** Quitar de la lista (si vuelve a preguntar, aparece de nuevo). */
    forget(id: string) {
      if (!tvs.delete(id)) return;
      if (names[id]) { delete names[id]; o.saveNames?.({ ...names }); }
      publish();
    },

    /** Cada tanto: apagados y olvidados. */
    tick() {
      const now = clock();
      let changed = false;
      for (const [id, e] of tvs) {
        if (e.info.online && now - e.seen > TV_ONLINE_MS) { e.info = { ...e.info, online: false }; changed = true; }
        if (!e.info.online && !names[id] && now - e.seen > TV_FORGET_MS) { tvs.delete(id); changed = true; }
      }
      if (changed) publish();
    },
  };
}
export type Tv = ReturnType<typeof createTv>;
