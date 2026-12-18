/**
 * Asistencia del culto: una persona (o el operador) cuenta cuántos hay por grupo. Un registro por día (fecha local).
 * Los nombres de los grupos se guardan como los escribe el operador.
 */
export interface AttGroup { id: string; name: string }
export interface AttCount {
  /** Fecha local AAAA-MM-DD. */
  date: string;
  /** Título de la tarjeta y del telão ("Culto dominical"). */
  title: string;
  /** Quién contó (nombre que escribió) o vacío si fue el operador. */
  by?: string;
  done: boolean;
  /** Última modificación (ms). */
  at: number;
  groups: { id: string; name: string; n: number }[];
  /** Personas marcadas por nombre (Secretaría del portal). Suman al total. */
  named?: number;
  /** Quién dirige y quién predica (van a la Secretaría). */
  lead?: string;
  preach?: string;
}

export const MAX_COUNT = 99999;

export const DEFAULT_GROUPS: AttGroup[] = [
  { id: 'homens', name: 'Homens' },
  { id: 'mulheres', name: 'Mulheres' },
  { id: 'criancas', name: 'Crianças' },
  { id: 'simpatizantes', name: 'Simpatizantes' },
  { id: 'visitantes', name: 'Amigos / visitantes' },
  { id: 'outra', name: 'Irmãos de outra congregação' },
];

export function newCount(date: string, groups: AttGroup[], title = ''): AttCount {
  return { date, title, done: false, at: Date.now(), groups: groups.map(g => ({ id: g.id, name: g.name, n: 0 })) };
}

const clampN = (n: number) => (Number.isFinite(n) ? Math.max(0, Math.min(MAX_COUNT, Math.trunc(n))) : 0);

export function attSet(c: AttCount, id: string, n: number): AttCount {
  if (!c.groups.some(g => g.id === id)) return c;
  return { ...c, at: Date.now(), groups: c.groups.map(g => (g.id === id ? { ...g, n: clampN(n) } : g)) };
}

/** Total: los grupos más las personas marcadas por nombre. */
export const attTotal = (c: AttCount): number => c.groups.reduce((s, g) => s + clampN(g.n), 0) + clampN(c.named ?? 0);

/** Alinea la cuenta con la lista de grupos actual: quita los borrados, agrega los nuevos en 0, toma los nombres nuevos. */
export function attMerge(c: AttCount, groups: AttGroup[]): AttCount {
  return { ...c, groups: groups.map(g => ({ id: g.id, name: g.name, n: clampN(c.groups.find(x => x.id === g.id)?.n ?? 0) })) };
}

/** Cuenta que llega de afuera (celular): solo los números de los grupos que existen. */
export function attFromInput(c: AttCount, input: unknown): AttCount {
  const list = Array.isArray(input) ? input : [];
  let out = c;
  // Un grupo sin número válido no se toca (no se pone en 0).
  for (const x of list) if (x && typeof x.id === 'string' && x.n !== null && x.n !== '' && Number.isFinite(Number(x.n))) out = attSet(out, x.id, Number(x.n));
  return out;
}

export function localDate(now = Date.now()): string {
  const d = new Date(now);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** Fecha para mostrar: 09/12/2026. */
export const showDate = (date: string) => date.split('-').reverse().join('/');

/** refId del ítem del telão: el proyector lo dibuja con su diseño propio (outputs/AttScreen.tsx), sin tema. */
export const ATT_REF = 'att:card';

/**
 * Líneas del ítem del telão: título, "grupo\tnúmero" por cada grupo con gente (los 0 no salen) y "=\ttotal".
 * Otras pantallas (palco, OBS) las muestran como texto.
 */
export function attSlide(c: AttCount): string[] {
  const named = clampN(c.named ?? 0);
  return [c.title.trim(), ...c.groups.filter(g => g.n > 0).map(g => `${g.name}\t${g.n}`),
    ...(named ? [`${NAMED_LABEL}\t${named}`] : []), `=\t${attTotal(c)}`];
}

/** Fila del telão y de la tarjeta para las personas marcadas por nombre. */
export const NAMED_LABEL = 'Com nome na lista';

export function parseAttSlide(lines: string[]): { title: string; rows: { name: string; n: number }[]; total: number } {
  const [title = '', ...rest] = lines;
  const rows: { name: string; n: number }[] = [];
  let total = 0;
  for (const l of rest) {
    const [name, n] = l.split('\t');
    if (name === '=') total = Number(n) || 0;
    else if (n !== undefined) rows.push({ name, n: Number(n) || 0 });
  }
  return { title, rows, total };
}
