import { tr } from '../i18n';
// Columnas del operador: orden, visibilidad y bordes arrastrables. Solo funciones puras (con pruebas).
export type ColId = 'left' | 'slides' | 'live' | 'playlist' | 'themes';
export type FixedId = Exclude<ColId, 'live'>;
export type Widths = Record<FixedId, number>;

export const COL_IDS: ColId[] = ['left', 'slides', 'live', 'playlist', 'themes'];
export const COL_LABEL: Record<ColId, string> = { left: tr('Músicas', 'Canciones'), slides: tr('Slides', 'Diapositivas'), live: tr('Ao vivo', 'En vivo'), playlist: tr('Culto', 'Culto'), themes: tr('Temas', 'Temas') };
export const DEFAULT_WIDTHS: Widths = { left: 260, slides: 380, playlist: 300, themes: 132 };
export const MIN_W: Widths = { left: 180, slides: 220, playlist: 140, themes: 90 };
export const MAX_W: Widths = { left: 640, slides: 1000, playlist: 520, themes: 320 };
export const MIN_LIVE = 300;

export interface ColState { order: ColId[]; hidden: ColId[] }
// Temas va como pestaña junto al culto (1.8.9); la columna aparte se puede prender en Ventanas.
export const DEFAULT_COLS: ColState = { order: [...COL_IDS], hidden: ['themes'] };

const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));

/** Deja el estado válido: cada columna una sola vez, ids desconocidos fuera, "en vivo" nunca oculta. */
export function normalizeCols(s: Partial<ColState> | null | undefined): ColState {
  const seen = new Set<ColId>();
  const order: ColId[] = [];
  for (const id of (Array.isArray(s?.order) ? s!.order : []) as ColId[]) {
    if (COL_IDS.includes(id) && !seen.has(id)) { seen.add(id); order.push(id); }
  }
  for (const id of COL_IDS) if (!seen.has(id)) order.push(id);
  const hidden = [...new Set((Array.isArray(s?.hidden) ? s!.hidden : []) as ColId[])].filter(id => COL_IDS.includes(id) && id !== 'live');
  return { order, hidden };
}

export const visibleOrder = (s: ColState): ColId[] => s.order.filter(id => !s.hidden.includes(id));

export function setHidden(s: ColState, id: ColId, hide: boolean): ColState {
  if (id === 'live') return s;
  const rest = s.hidden.filter(x => x !== id);
  return { ...s, hidden: hide ? [...rest, id] : rest };
}
export const toggleHidden = (s: ColState, id: ColId) => setHidden(s, id, !s.hidden.includes(id));

/** Mueve `id` a la posición `visIndex` dentro de las columnas visibles; las ocultas conservan su sitio. */
export function moveTo(s: ColState, id: ColId, visIndex: number): ColState {
  const vis = visibleOrder(s);
  if (!vis.includes(id)) return s;
  const next = vis.filter(x => x !== id);
  next.splice(clamp(visIndex, 0, next.length), 0, id);
  let k = 0;
  return { ...s, order: s.order.map(x => (s.hidden.includes(x) ? x : next[k++])) };
}

/** Una posición a la izquierda (-1) o a la derecha (+1) entre las visibles. */
export function shift(s: ColState, id: ColId, dir: -1 | 1): ColState {
  const vis = visibleOrder(s);
  const i = vis.indexOf(id);
  if (i < 0 || i + dir < 0 || i + dir >= vis.length) return s;
  return moveTo(s, id, i + dir);
}

/** Entre qué columnas visibles cae un punto soltado en `x`: devuelve el índice de destino (0..n). */
export function dropIndex(x: number, rects: { left: number; width: number }[]): number {
  const i = rects.findIndex(r => x < r.left + r.width / 2);
  return i < 0 ? rects.length : i;
}

export const gridTemplate = (vis: ColId[], w: Widths) =>
  vis.map(id => (id === 'live' ? `minmax(${MIN_LIVE}px, 1fr)` : `${w[id]}px`)).join(' ');

export interface Edge { style: { left: number } | { right: number }; apply: (b: Widths, dx: number) => Widths }

/**
 * Un borde por cada par de columnas visibles vecinas (hay 1px de separación entre columnas).
 * Antes de "en vivo" el borde cambia el ancho de la columna de su izquierda; después, el de la derecha
 * (y la vecina compensa para que no se mueva el resto). "En vivo" absorbe la diferencia.
 */
export function computeEdges(vis: ColId[], w: Widths): Edge[] {
  const live = vis.indexOf('live');
  const wid = (id: ColId) => (id === 'live' ? 0 : w[id]);
  const edges: Edge[] = [];
  for (let i = 0; i < vis.length - 1; i++) {
    const a = vis[i], b = vis[i + 1];
    const afterLive = i >= live; // el borde está a la derecha de "en vivo" (o es su borde derecho)
    let style: Edge['style'];
    if (!afterLive) style = { left: vis.slice(0, i + 1).reduce((n, id) => n + wid(id), 0) + i };
    else { const after = vis.slice(i + 1); style = { right: after.reduce((n, id) => n + wid(id), 0) + after.length }; }
    let apply: Edge['apply'];
    if (!afterLive) {
      const f = a as FixedId;
      apply = (base, dx) => ({ ...base, [f]: clamp(base[f] + dx, MIN_W[f], MAX_W[f]) });
    } else {
      const g = b as FixedId;
      apply = (base, dx) => {
        const nb = clamp(base[g] - dx, MIN_W[g], MAX_W[g]);
        const out = { ...base, [g]: nb };
        if (a !== 'live') { const f = a as FixedId; out[f] = clamp(base[f] + (base[g] - nb), MIN_W[f], MAX_W[f]); }
        return out;
      };
    }
    edges.push({ style, apply });
  }
  return edges;
}
