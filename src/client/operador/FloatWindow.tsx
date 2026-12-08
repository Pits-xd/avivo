import { useEffect, useRef, useState, type ReactNode } from 'react';
import { pageH, pageW, toPage } from '../perf';

type Box = { x: number; y: number; w: number; h: number };
const KEY = (id: string) => `avivo.float.${id}`;
const listeners = new Set<() => void>();

/** Ventanas sueltas abiertas (se recuerdan al reabrir el Avivo). */
export function isFloatOpen(id: string): boolean {
  try { return localStorage.getItem(KEY(id) + '.open') === '1'; } catch { return false; }
}
export function setFloatOpen(id: string, on: boolean) {
  try { localStorage.setItem(KEY(id) + '.open', on ? '1' : '0'); } catch { /* sin almacenamiento */ }
  listeners.forEach(f => f());
}
export function useFloatOpen(id: string): boolean {
  const [, tick] = useState(0);
  useEffect(() => { const f = () => tick(n => n + 1); listeners.add(f); return () => { listeners.delete(f); }; }, []);
  return isFloatOpen(id);
}

function loadBox(id: string, def: Box): Box {
  try { const b = JSON.parse(localStorage.getItem(KEY(id)) || 'null'); if (b && typeof b.x === 'number') return b; } catch { /* nada guardado */ }
  return def;
}
/** Que la ventana no quede fuera de la pantalla (cambio de monitor, escala de la interfaz). */
const clampBox = (b: Box): Box => {
  const W = pageW(), H = pageH();
  const w = Math.min(Math.max(b.w, 360), W - 16), h = Math.min(Math.max(b.h, 240), H - 16);
  return { w, h, x: Math.min(Math.max(b.x, 8 - w + 120), W - 120), y: Math.min(Math.max(b.y, 0), H - 40) };
};

/**
 * Ventana suelta dentro del operador: se arrastra por la barra de título a cualquier lugar, se cambia de tamaño
 * desde la esquina y no bloquea el resto (se puede seguir proyectando con ella abierta). Recuerda dónde quedó.
 */
export function FloatWindow({ id, title, def, onClose, actions, children }: { id: string; title: ReactNode; def: Box; onClose: () => void; actions?: ReactNode; children: ReactNode }) {
  const [box, setBox] = useState<Box>(() => clampBox(loadBox(id, def)));
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => { try { localStorage.setItem(KEY(id), JSON.stringify(box)); } catch { /* sin almacenamiento */ } }, [id, box]);
  useEffect(() => {
    const f = () => setBox(b => clampBox(b));
    window.addEventListener('resize', f);
    return () => window.removeEventListener('resize', f);
  }, []);
  // El tamaño lo cambia el usuario desde la esquina (resize de CSS): se guarda al soltar.
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(() => {
      const w = el.offsetWidth, h = el.offsetHeight;
      setBox(b => (Math.abs(b.w - w) > 2 || Math.abs(b.h - h) > 2 ? { ...b, w, h } : b));
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const drag = (e: React.PointerEvent) => {
    if ((e.target as HTMLElement).closest('button, a, input, select')) return;
    e.preventDefault();
    const sx = toPage(e.clientX), sy = toPage(e.clientY), start = box;
    const move = (ev: PointerEvent) => setBox(clampBox({ ...start, x: start.x + toPage(ev.clientX) - sx, y: start.y + toPage(ev.clientY) - sy }));
    const up = () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); document.body.classList.remove('float-dragging'); };
    document.body.classList.add('float-dragging');
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  };
  return (
    <div ref={ref} className="float-win" style={{ left: box.x, top: box.y, width: box.w, height: box.h }} role="dialog" aria-label={typeof title === 'string' ? title : undefined}>
      <header onPointerDown={drag} onDoubleClick={() => setBox(clampBox(def))}>
        <span className="float-grip" aria-hidden>⠿</span>
        <span className="grow">{title}</span>
        {actions}
        <button className="btn ghost icon" onClick={onClose} title="✕">✕</button>
      </header>
      <div className="float-body">{children}</div>
    </div>
  );
}
