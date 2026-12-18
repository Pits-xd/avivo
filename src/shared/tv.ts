// Televisores de la iglesia con INJ TV (launcher Android propio, proyecto aparte `inj-tv`).
// Cada televisor le pregunta a Avivo cada 2 s por GET /api/tv (sin librerías de WebSocket en la app):
// cuenta quién es (id), qué está mostrando y su volumen, y recibe la última orden del Operador para él.
// Avivo solo guarda la orden; el televisor la cumple si es nueva (seq mayor que la última que vio).

export type TvScreen = 'palco' | 'hdmi' | 'inicio';
export const TV_SCREENS: TvScreen[] = ['palco', 'hdmi', 'inicio'];
export type TvVol = 'up' | 'down' | 'mute';
export const TV_VOLS: TvVol[] = ['up', 'down', 'mute'];

/** Lo que el Operador pide: una pantalla (Palco con un link de Avivo: palco, proyeccion, texto…) o volumen. */
export interface TvCmd { screen?: TvScreen; link?: string; vol?: TvVol }
/** Orden guardada. `seq` es la hora en que se dio: sigue creciendo aunque Avivo se reinicie. */
export interface TvOrder extends TvCmd { seq: number }

/** Lo que el Operador sabe de cada televisor. */
export interface TvInfo {
  id: string;
  name: string;
  online: boolean;
  /** Lo que el televisor dice que muestra: palco, hdmi, inicio, youtube u otra app. */
  screen?: string;
  /** Link de Avivo abierto (con screen 'palco'). */
  link?: string;
  /** Versión de INJ TV. */
  version?: string;
  /** Volumen 0–100 y si está en silencio (INJ TV 0.8+). */
  vol?: number;
  muted?: boolean;
}

/** Sin preguntar en este tiempo, el televisor se da por apagado o desconectado. */
export const TV_ONLINE_MS = 8000;
/** Un televisor sin nombre propio que no aparece en este tiempo sale de la lista. */
export const TV_FORGET_MS = 10 * 60_000;
/** INJ TV 0.7 no manda id: va con este. */
export const TV_DEFAULT_ID = 'tv';

export const isTvScreen = (x: unknown): x is TvScreen => typeof x === 'string' && (TV_SCREENS as string[]).includes(x);
const isSlug = (x: unknown): x is string => typeof x === 'string' && /^[a-z0-9-]{1,40}$/.test(x);

/** Orden válida que manda el Operador (lo demás se descarta). */
export function parseTvCmd(m: unknown): TvCmd | null {
  if (!m || typeof m !== 'object') return null;
  const o = m as Record<string, unknown>;
  if (isTvScreen(o.screen)) return o.screen === 'palco' && isSlug(o.link) ? { screen: 'palco', link: o.link } : { screen: o.screen };
  if (typeof o.vol === 'string' && (TV_VOLS as string[]).includes(o.vol)) return { vol: o.vol as TvVol };
  return null;
}

/** Id del televisor: minúsculas y números. Sin id (INJ TV 0.7): TV_DEFAULT_ID. */
export function cleanTvId(v: unknown): string {
  return typeof v === 'string' && /^[a-z0-9]{4,32}$/.test(v) ? v : TV_DEFAULT_ID;
}

/** Texto corto y limpio que manda el televisor o el Operador (nombre, versión, pantalla). */
export function cleanTvField(v: unknown, max = 40): string | undefined {
  if (typeof v !== 'string') return undefined;
  const s = v.replace(/[^\p{L}\p{N} ._:\-]/gu, '').trim().slice(0, max);
  return s || undefined;
}

/** Nueva orden: seq siempre mayor que la anterior, aunque dos lleguen en el mismo milisegundo. */
export function nextOrder(prev: TvOrder | null, cmd: TvCmd, now: number): TvOrder {
  return { ...cmd, seq: Math.max(now, (prev?.seq ?? 0) + 1) };
}

/** Lo que muestra el televisor, en palabras para el Operador. */
export function tvScreenLabel(screen: string | undefined, tr: (pt: string, es: string) => string): string {
  switch (screen) {
    case 'palco': return tr('Palco', 'Escenario');
    case 'hdmi': return 'HDMI';
    case 'inicio': return tr('Início', 'Inicio');
    case 'youtube': return 'YouTube';
    case undefined: case '': return '';
    default: return tr('Outra tela', 'Otra pantalla');
  }
}
