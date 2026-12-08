import type { CountdownThen } from './types';

/** Automático antes del culto: avisos en bucle y luego la cuenta regresiva hasta la hora. */
export interface PreService { enabled: boolean; days: number[]; time: string; annMin: number; cdMin: number; then?: CountdownThen }
/** Milisegundos hasta la próxima vez que el reloj marque HH:MM (hoy o mañana). */
export function msUntil(time: string, now: number): number {
  const [h, m] = time.split(':').map(Number);
  const t = new Date(now);
  t.setHours(h || 0, m || 0, 0, 0);
  let ms = t.getTime() - now;
  if (ms <= 0) ms += 86400000;
  return ms;
}

/** Qué toca hacer ahora según el horario del culto (sin efectos; se prueba aparte). */
export function preServiceStep(ps: PreService | undefined, now: number): { phase: 'ann' | 'cd'; key: string; target: number } | null {
  if (!ps?.enabled || !ps.days?.length) return null;
  const d = new Date(now);
  if (!ps.days.includes(d.getDay())) return null;
  const [h, m] = (ps.time || '0:0').split(':').map(Number);
  const t = new Date(now);
  t.setHours(h || 0, m || 0, 0, 0);
  const T = t.getTime();
  const day = `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()} ${ps.time}`;
  const cdAt = T - Math.max(0, ps.cdMin) * 60000;
  const annAt = T - Math.max(0, ps.annMin) * 60000;
  if (ps.cdMin > 0 && now >= cdAt && now < T - 5000) return { phase: 'cd', key: `${day} cd`, target: T };
  if (ps.annMin > 0 && now >= annAt && now < (ps.cdMin > 0 ? cdAt : T)) return { phase: 'ann', key: `${day} ann`, target: T };
  return null;
}

