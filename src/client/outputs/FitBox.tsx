import { useLayoutEffect, useRef, type ReactNode } from 'react';

/** Ajusta el tamaño de letra para que el contenido llene la caja sin desbordar. */
export function FitBox({ children, max = 140, min = 16, deps, style }: { children: ReactNode; max?: number; min?: number; deps: unknown[]; style?: React.CSSProperties }) {
  const outer = useRef<HTMLDivElement>(null);
  const inner = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const fit = () => {
      const o = outer.current!, i = inner.current!;
      let lo = min, hi = max;
      while (hi - lo > 1) {
        const mid = (lo + hi) >> 1;
        i.style.fontSize = `${mid}px`;
        if (i.scrollHeight <= o.clientHeight && i.scrollWidth <= o.clientWidth) lo = mid; else hi = mid;
      }
      i.style.fontSize = `${lo}px`;
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(outer.current!);
    return () => ro.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  return <div ref={outer} style={{ overflow: 'hidden', minHeight: 0, ...style }}><div ref={inner} style={{ width: 'max-content', maxWidth: '100%' }}>{children}</div></div>;
}
