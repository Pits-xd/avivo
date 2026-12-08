import { useSharedSettings } from './useSettings';
import { createContext, useContext, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';

/** Lienzo base 16:9. Con otra forma de pantalla el lado corto sigue midiendo 1080 y el largo crece o se acorta. */
export const W = 1920, H = 1080;

/** Tamaño del lienzo virtual para una forma de pantalla (ancho / alto): 4:3 → 1440×1080, vertical 9:16 → 1080×1920. */
export function stageSize(aspect?: number): { w: number; h: number } {
  if (!aspect || !isFinite(aspect) || aspect <= 0) return { w: W, h: H };
  const a = Math.min(4, Math.max(0.25, aspect));
  return a >= 1 ? { w: Math.round(H * a), h: H } : { w: H, h: Math.round(H / a) };
}

const StageCtx = createContext<{ w: number; h: number }>({ w: W, h: H });
/** Medidas del lienzo donde se dibuja la pantalla (Screen las usa para cajas y márgenes). */
export const useStage = () => useContext(StageCtx);

/**
 * Lienzo virtual escalado al contenedor: el texto se ve igual en la vista previa y en el proyector.
 * aspect: forma del lienzo (ancho/alto); 'fit' = la del contenedor (el proyector se adapta a su pantalla).
 */
export function Stage1080({ children, className, style, aspect }: { children: ReactNode; className?: string; style?: React.CSSProperties; aspect?: number | 'fit' }) {
  const ref = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState({ cw: 0, ch: 0 });
  useLayoutEffect(() => {
    const el = ref.current!;
    const fit = () => setBox({ cw: el.clientWidth, ch: el.clientHeight });
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const size = stageSize(aspect === 'fit' ? (box.ch ? box.cw / box.ch : undefined) : aspect);
  const scale = box.cw && box.ch ? Math.min(box.cw / size.w, box.ch / size.h) : 0;
  return (
    <div ref={ref} className={className} style={{ position: 'relative', overflow: 'hidden', ...style }}>
      <div style={{
        position: 'absolute', width: size.w, height: size.h, left: '50%', top: '50%',
        transform: `translate(-50%, -50%) scale(${scale})`, transformOrigin: 'center', visibility: scale ? 'visible' : 'hidden',
      }}><StageCtx.Provider value={size}>{children}</StageCtx.Provider></div>
    </div>
  );
}

/** Forma de la pantalla del proyector (la avisa el proyector en settings.outputAspect), para que las vistas previas la copien. */
export function useOutputAspect(): number | undefined {
  const s = useSharedSettings();
  return typeof s.outputAspect === 'number' ? s.outputAspect : undefined;
}
