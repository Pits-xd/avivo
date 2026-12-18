// Asistencia conectada con la Secretaría del portal (app.igrejadonomedejesus.com, /area/api/porta).
// La clave ("avv_…") la genera el pastor en Secretaria › Agenda › Conectar Avivo y vive solo en el PC de Avivo:
// el servidor de Avivo hace todas las llamadas; los navegadores (operador, celular) nunca la ven.
import { attTotal, type AttCount } from './attendance';

export const PORTAL_URL = 'https://app.igrejadonomedejesus.com';

export interface SecPessoa { id: string; nome: string; foto: boolean; visitante: boolean; novo: boolean }
export interface SecMarks { nomes: string[]; pres: number; vis: number }
/** Lo que ven el operador y el celular (sin la clave). */
export interface SecInfo {
  connected: boolean;
  cong?: { id: string; nome: string };
  /** Culto de hoy en la Secretaría (id del portal y su nombre). */
  culto?: { id: string; tipo: string; date: string };
  error?: string;
}

/** ¿Parece una clave del portal? (solo forma; la prueba real es llamar al portal). */
export const isSecKey = (k: unknown): k is string => typeof k === 'string' && /^avv_[A-Za-z0-9_-]{8,200}$/.test(k.trim());

const s = (v: unknown, max = 120) => String(v ?? '').replace(/[\u0000-\u001f]/g, '').trim().slice(0, max);

/** Personas que manda el portal, limpias (id y nombre obligatorios). */
export function cleanPessoas(input: unknown): SecPessoa[] {
  if (!Array.isArray(input)) return [];
  const out: SecPessoa[] = [];
  const seen = new Set<string>();
  for (const p of input.slice(0, 5000)) {
    const id = s(p?.id, 80), nome = s(p?.nome);
    if (!id || !nome || seen.has(id)) continue;
    seen.add(id);
    out.push({ id, nome, foto: !!p?.foto, visitante: !!p?.visitante, novo: !!p?.novo });
  }
  return out;
}

export function cleanMarks(input: unknown): SecMarks {
  const n = (v: unknown) => (Number.isFinite(Number(v)) ? Math.max(0, Math.trunc(Number(v))) : 0);
  const nomes = Array.isArray((input as SecMarks)?.nomes) ? [...new Set((input as SecMarks).nomes.map(x => s(x, 80)).filter(Boolean))] : [];
  return { nomes, pres: n((input as SecMarks)?.pres), vis: n((input as SecMarks)?.vis) };
}

/** Sin tildes ni mayúsculas, para buscar "joao" y encontrar "João". */
export const fold = (t: string) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/** Iniciales para cuando no hay foto: "Maria da Silva" → "MS". */
export function initials(nome: string): string {
  const w = nome.split(/\s+/).filter(x => x && !/^(da|de|do|das|dos|e)$/i.test(x));
  return ((w[0]?.[0] ?? '') + (w.length > 1 ? w[w.length - 1][0] : '')).toUpperCase() || '?';
}

/** Lista para tocar: primero los visitantes nuevos de hoy (NOVO), después el resto por nombre. Con búsqueda. */
export function orderPessoas(list: SecPessoa[], q = ''): SecPessoa[] {
  const words = fold(q).split(/\s+/).filter(Boolean);
  const hit = words.length ? list.filter(p => { const n = fold(p.nome); return words.every(w => n.includes(w)); }) : list;
  return [...hit].sort((a, b) => Number(b.novo) - Number(a.novo) || a.nome.localeCompare(b.nome, 'pt'));
}

/**
 * Totales para la Secretaría. Presentes = el total de Avivo (grupos + nombres marcados: incluye niños y gente sin
 * ficha). Visitantes = el grupo "visitantes" de Avivo + los marcados que son visitantes (el portal se queda con el
 * mayor entre esto y lo que marcaron los porteros).
 */
export interface SecTotals { pres: number; vis: number; dirige: string; predica: string; nota: string;
  /** Los grupos de Avivo con sus nombres (el portal los muestra con los rótulos de cada iglesia). */
  grupos: { nombre: string; cantidad: number }[] }
export function secTotals(c: AttCount, marked: string[], pessoas: SecPessoa[]): SecTotals {
  const visIds = new Set(pessoas.filter(p => p.visitante).map(p => p.id));
  const visGroup = c.groups.find(g => g.id === 'visitantes')?.n ?? 0;
  return {
    pres: attTotal(c),
    vis: visGroup + marked.filter(id => visIds.has(id)).length,
    dirige: s(c.lead, 80),
    predica: s(c.preach, 80),
    nota: s(c.title, 80),
    grupos: c.groups.map(g => ({ nombre: s(g.name, 60), cantidad: Math.max(0, Math.trunc(g.n) || 0) })).filter(g => g.nombre),
  };
}
