// Áudio-reativo de los generadores de fondo: lógica pura (sin DOM) y mensaje de nivel de audio por el WebSocket.
//
// El nivel (0..1) se mide donde suena el audio (operador o proyector) y se reparte a las demás pantallas con un mensaje
// liviano {type:'audioLevel', v} que NO es un comando: el servidor lo reenvía sin guardarlo en el estado ni subir la revisión.

/** Qué parámetro sigue el sonido. */
export const AUDIO_TARGETS = { off: 0, speed: 1, scale: 2, intensity: 3, param1: 4, param2: 5 } as const;

export interface AudioLevelMsg { type: 'audioLevel'; v: number }

/** Valida un mensaje recibido: devuelve el nivel 0..1 (2 decimales) o null si no es un audioLevel válido. */
export function parseAudioLevel(m: unknown): number | null {
  if (!m || typeof m !== 'object') return null;
  const o = m as { type?: unknown; v?: unknown };
  if (o.type !== 'audioLevel' || typeof o.v !== 'number' || !Number.isFinite(o.v)) return null;
  return Math.round(Math.min(1, Math.max(0, o.v)) * 100) / 100;
}

/** RMS de una señal de audio (-1..1) a nivel 0..1 (la música suele rondar 0.05-0.25 de RMS). */
export function rmsToLevel(rms: number): number {
  return Math.min(1, Math.max(0, rms) * 4);
}

/** Suavizado: sube rápido (ataque) y baja despacio (relajación). `dt` en segundos. */
export function smoothLevel(prev: number, next: number, dt: number): number {
  const rate = next > prev ? 18 : 5; // 1/s
  const k = 1 - Math.exp(-rate * Math.max(0, dt));
  return prev + (next - prev) * k;
}

type Values = Record<string, number | string>;
export interface OwnRange { key: string; min: number; max: number }

const num = (v: Values, k: string, d: number) => {
  const x = v[k];
  const n = typeof x === 'number' ? x : Number(x);
  return x === undefined || x === '' || !Number.isFinite(n) ? d : n;
};

/**
 * Aplica el efecto del audio a los valores del generador. `own` = parámetros propios en orden (el 1º y el 2º son los
 * objetivos "1º parâmetro" y "2º parâmetro"). `audioAmount` (0..1) es la fuerza del efecto. Devuelve `v` sin tocar si no hay efecto.
 */
export function audioMod(v: Values, own: OwnRange[], level: number): Values {
  const target = Math.round(num(v, 'audioTarget', 0));
  const amount = Math.min(1, Math.max(0, num(v, 'audioAmount', 0.5)));
  const l = Math.min(1, Math.max(0, level));
  if (target <= 0 || amount <= 0) return v;
  const out: Values = { ...v };
  const k = amount * l;
  if (target === AUDIO_TARGETS.speed) out.speed = Math.min(4, num(v, 'speed', 1) * (1 + 2 * k));
  else if (target === AUDIO_TARGETS.scale) out.scale = Math.min(12, num(v, 'scale', 1) * (1 + 0.6 * k));
  else if (target === AUDIO_TARGETS.intensity) out.intensity = Math.min(2, num(v, 'intensity', 1) * (1 + k));
  else {
    const r = own[target - AUDIO_TARGETS.param1];
    if (r) out[r.key] = Math.min(r.max, Math.max(r.min, num(v, r.key, r.min) + k * (r.max - r.min) * 0.5));
  }
  return out;
}
