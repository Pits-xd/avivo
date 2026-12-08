import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { DEFAULT_ALERT, marqueeSeconds, resolveAlert, type AlertStyle } from '../../shared/alert';
import './alert.css';

/** Estilo de la alerta: se lee de los ajustes cada vez que llega un mensaje nuevo (así un cambio vale al instante). */
export function useAlertStyle(key: string): AlertStyle {
  const [style, setStyle] = useState<AlertStyle>(DEFAULT_ALERT);
  useEffect(() => {
    if (!key) return;
    let off = false;
    fetch('/api/settings').then(r => r.json()).then(s => { if (!off) setStyle(resolveAlert(s?.alertStyle)); }).catch(() => {});
    return () => { off = true; };
  }, [key]);
  return style;
}

/**
 * Barra de alerta de una sola línea: si el texto cabe queda centrado; si es largo corre de derecha a izquierda,
 * así nunca crece hacia arriba ni tapa la letra. `fontSize` en cualquier unidad CSS (px en el lienzo 1920×1080, vh en el escenario).
 */
export function AlertBar({ text, style, fontSize, padX = 60, className = '', box }: { text: string; style: AlertStyle; fontSize: number | string; padX?: number | string; className?: string; box?: CSSProperties }) {
  const wrap = useRef<HTMLDivElement>(null);
  const span = useRef<HTMLSpanElement>(null);
  const [anim, setAnim] = useState<{ secs: number; from: number; to: number } | null>(null);

  useLayoutEffect(() => {
    const w = wrap.current, s = span.current;
    if (!w || !s) return;
    const measure = () => {
      // offsetWidth no se ve afectado por el escalado (transform) del lienzo.
      const boxW = w.clientWidth, textW = s.offsetWidth;
      const secs = marqueeSeconds(textW, boxW, style.speed);
      setAnim(secs ? { secs, from: boxW, to: -textW } : null);
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(w);
    return () => ro.disconnect();
  }, [text, style.speed, fontSize]);

  return (
    <div ref={wrap} className={`alert-bar ${className}`} style={{ background: style.bg, color: style.color, fontSize, height: typeof fontSize === 'number' ? Math.round(fontSize * 1.7) : `calc(${fontSize} * 1.7)`, padding: `0 ${typeof padX === 'number' ? padX + 'px' : padX}`, ...box }}>
      <span ref={span} className={anim ? 'alert-run' : ''}
        style={anim ? ({ '--from': `${anim.from}px`, '--to': `${anim.to}px`, animationDuration: `${anim.secs}s` } as CSSProperties) : undefined}>{text}</span>
    </div>
  );
}

/** Mensaje a pantalla completa (modo "Pantalla cheia"): el texto grande y centrado sobre el fondo del estilo. */
export function FullMessage({ text, style, scale = 1 }: { text: string; style: AlertStyle; scale?: number }) {
  const n = text.length;
  const size = (n < 60 ? 150 : n < 120 ? 112 : n < 220 ? 84 : 60) * scale;
  return (
    <div className="msg-full msg-in" style={{ background: style.bg, color: style.color, fontSize: size }}>
      <div>{text}</div>
    </div>
  );
}
