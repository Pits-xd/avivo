// Lista virtual: de una lista larga (1000+ canciones) solo se dibujan las filas que se ven, más un margen.
// Cada fila tiene un alto fijo en CSS (el que dice `heights`); dos espaciadores ocupan el lugar del resto.
import { useCallback, useEffect, useLayoutEffect, useMemo, useState, type RefObject } from 'react';

export interface VirtualRange { start: number; end: number; top: number; bottom: number; scrollToIndex: (i: number) => void }

/**
 * `heights[i]` = alto en px CSS de la fila i (debe coincidir con el CSS). Devuelve qué filas dibujar y el alto de los
 * espaciadores de arriba y de abajo. Mide la escala real (zoom de la interfaz) con el alto del contenedor.
 */
export function useVirtual(ref: RefObject<HTMLElement | null>, heights: number[], overscan = 10): VirtualRange {
  const offsets = useMemo(() => {
    const o = new Array<number>(heights.length + 1);
    o[0] = 0;
    for (let i = 0; i < heights.length; i++) o[i + 1] = o[i] + heights[i];
    return o;
  }, [heights]);
  const total = offsets[heights.length];
  const [view, setView] = useState({ top: 0, h: 800 });

  // scrollTop y clientHeight van en las mismas unidades: no hace falta saber el zoom.
  const read = useCallback(() => {
    const el = ref.current;
    if (el) setView(v => (v.top === el.scrollTop && v.h === el.clientHeight ? v : { top: el.scrollTop, h: el.clientHeight }));
  }, [ref]);
  useLayoutEffect(read, [read, total]);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let raf = 0;
    const on = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(read); };
    el.addEventListener('scroll', on, { passive: true });
    const ro = new ResizeObserver(on);
    ro.observe(el);
    return () => { cancelAnimationFrame(raf); el.removeEventListener('scroll', on); ro.disconnect(); };
  }, [ref, read]);

  // Primera fila cuyo final pasa de y (búsqueda binaria en los desplazamientos).
  const find = (y: number) => {
    let lo = 0, hi = heights.length;
    while (lo < hi) { const mid = (lo + hi) >> 1; if (offsets[mid + 1] <= y) lo = mid + 1; else hi = mid; }
    return lo;
  };
  const start = Math.max(0, find(view.top) - overscan);
  const end = Math.min(heights.length, find(view.top + view.h) + 1 + overscan);

  const scrollToIndex = useCallback((i: number) => {
    const el = ref.current;
    if (!el || i < 0 || i >= heights.length) return;
    const a = offsets[i], b = offsets[i + 1];
    if (a < el.scrollTop) el.scrollTop = a;
    else if (b > el.scrollTop + el.clientHeight) el.scrollTop = b - el.clientHeight;
  }, [ref, offsets, heights.length]);

  return { start, end, top: offsets[start], bottom: total - offsets[end], scrollToIndex };
}
