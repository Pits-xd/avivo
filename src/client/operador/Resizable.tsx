// Paneles ajustables: el operador arrastra la línea entre dos columnas para agrandar o achicar.
// Los tamaños se guardan en este navegador (localStorage). Doble clic en una línea: vuelve al tamaño original.
import { useCallback, useEffect, useRef, useState } from 'react';
import { tr } from '../i18n';
import { toPage } from '../perf';

export type Sizes = Record<string, number>;
const KEY = 'avivo.layout';

function readAll(): Record<string, Sizes> {
  try { return JSON.parse(localStorage.getItem(KEY) ?? '{}'); } catch { return {}; }
}

/** Otros datos del diseño (orden/visibilidad de columnas) viven en el mismo JSON, bajo su propio nombre. */
export function readLayoutGroup(group: string): unknown {
  return (readAll() as Record<string, unknown>)[group];
}
export function writeLayoutGroup(group: string, value: unknown) {
  try { localStorage.setItem(KEY, JSON.stringify({ ...readAll(), [group]: value })); } catch { /* sin almacenamiento */ }
}

/** Tamaños en px de un grupo de paneles, guardados con el nombre `group`. */
export function useSizes(group: string, defaults: Sizes) {
  const [sizes, setSizes] = useState<Sizes>(() => ({ ...defaults, ...(readAll()[group] ?? {}) }));
  const save = useCallback((next: Sizes) => {
    setSizes(next);
    try { localStorage.setItem(KEY, JSON.stringify({ ...readAll(), [group]: next })); } catch { /* sin almacenamiento */ }
  }, [group]);
  const reset = useCallback(() => save({ ...defaults }), [save, defaults]);
  // "Restablecer diseño" desde el menú Ventanas.
  useEffect(() => {
    const on = () => setSizes({ ...defaults });
    window.addEventListener('avivo:layout-reset', on);
    return () => window.removeEventListener('avivo:layout-reset', on);
  }, [defaults]);
  return { sizes, save, reset };
}

/** Borra todos los tamaños guardados y avisa a los paneles abiertos. */
export function resetAllLayouts() {
  try { localStorage.removeItem(KEY); } catch { /* sin almacenamiento */ }
  window.dispatchEvent(new Event('avivo:layout-reset'));
}

/**
 * Línea arrastrable. `onDrag(dx)` recibe cuánto se movió el mouse desde que se apretó (px)
 * y devuelve los tamaños nuevos; al soltar se guardan.
 */
export function Splitter({ style, onDrag, onEnd, onReset, title = tr('Arraste para mudar o tamanho · duplo clique para voltar ao original', 'Arrastra para cambiar el tamaño · doble clic para volver al original') }: {
  style: React.CSSProperties;
  onDrag: (dx: number) => void;
  onEnd: () => void;
  onReset: () => void;
  title?: string;
}) {
  const start = useRef<number | null>(null);
  const [active, setActive] = useState(false);
  useEffect(() => {
    if (!active) return;
    const move = (e: PointerEvent) => { if (start.current !== null) onDrag(toPage(e.clientX) - start.current); };
    const up = () => { start.current = null; setActive(false); onEnd(); };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up, { once: true });
    document.body.classList.add('resizing');
    return () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); document.body.classList.remove('resizing'); };
  }, [active, onDrag, onEnd]);
  return (
    <div
      className={`splitter ${active ? 'on' : ''}`}
      style={style}
      title={title}
      onPointerDown={e => { e.preventDefault(); start.current = toPage(e.clientX); setActive(true); }}
      onDoubleClick={onReset}
    />
  );
}

export const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));
