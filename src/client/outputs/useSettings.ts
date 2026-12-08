import { useEffect, useState } from 'react';

/**
 * Ajustes compartidos para las pantallas (una sola consulta para todas las vistas de la página, cada 15 s
 * o al instante cuando el operador guarda: evento "avivo:settings").
 */
let cache: any = null;
let timer: ReturnType<typeof setInterval> | null = null;
const subs = new Set<() => void>();
const load = () => fetch('/api/settings').then(r => r.json()).then(s => { cache = s; subs.forEach(f => f()); }).catch(() => {});
function ensure() {
  if (timer) return;
  load();
  timer = setInterval(load, 15000);
  if (typeof window !== 'undefined') window.addEventListener('avivo:settings', load);
}
/** Avisa que los ajustes cambiaron (el operador al guardar). */
export const settingsChanged = () => { if (typeof window !== 'undefined') window.dispatchEvent(new Event('avivo:settings')); };

export function useSharedSettings(): any {
  const [, tick] = useState(0);
  useEffect(() => {
    ensure();
    const f = () => tick(x => x + 1);
    subs.add(f);
    return () => { subs.delete(f); };
  }, []);
  return cache ?? {};
}

/** Ajustes de letra para las pantallas. */
export function useDisplaySettings() {
  const s = useSharedSettings();
  return { font: s.fontFamily as string | undefined, uppercase: !!s.uppercase, noWrap: s.lineWrap === false };
}

const BASE = import.meta.env.BASE_URL;
/** Logos incluidos para la pantalla de logo (F8). Cualquier otro valor es una imagen propia (url). */
export const BUILTIN_LOGOS = { avivo: `${BASE}avivo-mark.svg`, igreja: `${BASE}logo-inj.png` } as const;
export const logoUrlOf = (v?: string | null) => (!v || v === 'avivo' ? BUILTIN_LOGOS.avivo : v === 'igreja' ? BUILTIN_LOGOS.igreja : v);

/** Logo que sale en pantalla con F8 (ajuste "projLogo": avivo | igreja | url de una imagen). */
export function useProjLogo(): string {
  return logoUrlOf(useSharedSettings().projLogo);
}
