import type { LiveMessage } from './types';

/** Cómo se ve la alerta (barra amarilla del proyector). Se guarda en settings.alertStyle. */
export interface AlertStyle {
  bg: string;
  color: string;
  /** Tamaño de letra en px sobre el lienzo de 1920×1080. */
  size: number;
  /** Velocidad del texto cuando es largo y corre (px por segundo). */
  speed: number;
  position: 'bottom' | 'top';
  /** Si se muestra encima de un video en vivo. */
  onVideo: boolean;
  /** En qué salidas aparece (proyector sí, OBS no por defecto). */
  outputs: { projector: boolean; obs: boolean; stage: boolean };
}

export const DEFAULT_ALERT: AlertStyle = {
  bg: '#fdb913', color: '#0b1220', size: 48, speed: 160, position: 'bottom', onVideo: true,
  outputs: { projector: true, obs: false, stage: true },
};

export type OutputKind = 'projector' | 'obs' | 'stage';

const num = (v: unknown, d: number, min: number, max: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(min, Math.min(max, v)) : d);
const col = (v: unknown, d: string) => (typeof v === 'string' && /^#[0-9a-f]{3,8}$/i.test(v) ? v : d);

/** Completa y valida lo guardado en los ajustes. */
export function resolveAlert(p?: Partial<AlertStyle> | null): AlertStyle {
  const o = (p?.outputs ?? {}) as Partial<AlertStyle['outputs']>;
  return {
    bg: col(p?.bg, DEFAULT_ALERT.bg),
    color: col(p?.color, DEFAULT_ALERT.color),
    size: num(p?.size, DEFAULT_ALERT.size, 20, 140),
    speed: num(p?.speed, DEFAULT_ALERT.speed, 40, 600),
    position: p?.position === 'top' ? 'top' : 'bottom',
    onVideo: p?.onVideo !== false,
    outputs: {
      projector: o.projector !== false,
      obs: o.obs === true,
      stage: o.stage !== false,
    },
  };
}

/**
 * ¿Esta salida muestra el mensaje? Un mensaje con destinos elegidos (Proyector / Escenario) manda sobre el filtro de salidas;
 * OBS solo lo muestra si está activado en el estilo. Sin destinos (alerta rápida) vale el filtro por salida.
 */
export function messageVisible(m: LiveMessage | null | undefined, style: AlertStyle, output: OutputKind, videoLive: boolean): boolean {
  if (!m?.text) return false;
  if (videoLive && !style.onVideo) return false;
  if (m.targets && m.targets.length) {
    if (!m.targets.includes(output === 'stage' ? 'stage' : 'projector')) return false;
    return output === 'obs' ? style.outputs.obs : true;
  }
  return style.outputs[output];
}

/** Duración (s) de una vuelta del texto que corre, o 0 si cabe y no hace falta moverlo. */
export function marqueeSeconds(textW: number, boxW: number, speed: number): number {
  if (!(textW > boxW) || !(speed > 0)) return 0;
  return +((textW + boxW) / speed).toFixed(2);
}
