// Estado compartido de columnas (orden + ocultas): lo usan el Operador, los encabezados y el menú Ventanas.
import { useSyncExternalStore } from 'react';
import { readLayoutGroup, writeLayoutGroup } from './Resizable';
import { DEFAULT_COLS, moveTo, normalizeCols, setHidden, shift, toggleHidden, type ColId, type ColState } from './columns';

const GROUP = 'columnas';
const saved = readLayoutGroup(GROUP) as Partial<ColState> | undefined;
let state: ColState = saved ? normalizeCols(saved) : DEFAULT_COLS;
// 1.8.9: una sola vez, la columna Temas pasa a ser pestaña del culto (quien quiera la columna la vuelve a prender).
try {
  if (saved && !localStorage.getItem('avivo.themesTab')) {
    state = setHidden(state, 'themes', true);
    writeLayoutGroup(GROUP, state);
    // La columna del culto (con rótulos arriba) se agranda con el espacio que dejan los temas.
    const w = readLayoutGroup('operador') as Record<string, number> | undefined;
    if (w && typeof w.playlist === 'number' && w.playlist < 300) writeLayoutGroup('operador', { ...w, playlist: 300 });
  }
  localStorage.setItem('avivo.themesTab', '1');
} catch { /* sin almacenamiento */ }
const subs = new Set<() => void>();

function set(next: ColState, persist = true) {
  state = next;
  if (persist) writeLayoutGroup(GROUP, next);
  subs.forEach(f => f());
}

// "Restablecer diseño" (Ventanas) borra el almacenamiento y avisa con este evento.
if (typeof window !== 'undefined') window.addEventListener('avivo:layout-reset', () => set(DEFAULT_COLS, false));

export const columnActions = {
  toggle: (id: ColId) => set(toggleHidden(state, id)),
  hide: (id: ColId) => set(setHidden(state, id, true)),
  moveTo: (id: ColId, visIndex: number) => set(moveTo(state, id, visIndex)),
  shift: (id: ColId, dir: -1 | 1) => set(shift(state, id, dir)),
};

/** Estado actual (sin suscribirse), para los menús. */
export const getColumns = (): ColState => state;

export function useColumns(): ColState {
  return useSyncExternalStore(f => { subs.add(f); return () => { subs.delete(f); }; }, () => state);
}
