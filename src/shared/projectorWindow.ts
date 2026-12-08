// Lógica pura de la ventana del proyector en Electron (como "Ocultar automaticamente ao encerrar" de Holyrics):
// aparece cuando hay algo al aire y se oculta sola al quedar sin nada. electron/main.ts la usa y las pruebas la verifican.
import type { LiveState } from './types';
import { hasOnAir } from './screen';

/** Espera antes de ocultar la ventana: deja ver el negro (la salida ya quedó sin nada) y evita parpadeos entre dos ítems seguidos. */
export const HIDE_DELAY_MS = 150;
/** Duración del fundido al aparecer y al quitar la proyección (ventana y contenido). */
export const FADE_MS = 500;

export type ProjectorAction = 'show' | 'hide' | 'none';

/**
 * Qué hacer con la ventana: con "automático" apagado nunca se toca sola (queda como la dejó el usuario);
 * encendido, se muestra si hay algo al aire y se oculta si no.
 */
export function projectorAction(o: { auto: boolean; onAir: boolean; visible: boolean }): ProjectorAction {
  if (!o.auto) return 'none';
  if (o.onAir && !o.visible) return 'show';
  if (!o.onAir && o.visible) return 'hide';
  return 'none';
}

/** Clave de "lo que está al aire": cambia cuando va otra cosa (para volver a mostrar la ventana si la cerraron). Vacía = nada. */
export function onAirKey(s: LiveState): string {
  if (!hasOnAir(s)) return '';
  const a = s.announcements.running && s.announcements.items.length ? 'ann' : '';
  const it = s.item;
  return [a, it?.kind ?? '', it?.refId ?? '', it?.title ?? '', s.timer.onScreen ? 'timer' : '', s.message?.text ? 'msg' : '', s.mode === 'logo' ? 'logo' : ''].join('|');
}
