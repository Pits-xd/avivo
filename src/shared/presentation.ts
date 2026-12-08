import type { LiveItem } from './types';

/**
 * Apresentações (PowerPoint / PDF): cada página se guarda como imagen PNG 1920 de ancho en
 * <media>/presentations/<id>/ junto a un manifiesto. Lógica pura: nombres de archivo, URLs, manifiesto, LiveItem.
 */

export interface PresManifest {
  id: string;
  name: string;
  /** Número de páginas (p001.png … pNNN.png). */
  pages: number;
  createdAt: number;
  /** Tamaño en píxeles de las imágenes (para saber si es 16:9). */
  w: number;
  h: number;
  /** De dónde vino: 'pdf' | 'pptx' | 'ppt' | 'odp' … */
  source?: string;
}

export const PRES_DIR = 'presentations';
export const PRES_ID = /^pr-[a-z0-9]{4,24}$/;

const pad = (n: number) => String(n).padStart(3, '0');
/** Archivo de la página n (1-based) y de su miniatura. */
export const pageFile = (n: number) => `p${pad(n)}.png`;
export const thumbFile = (n: number) => `t${pad(n)}.jpg`;

/** URL pública de una página (el servidor sirve la carpeta de medios en /media). */
export const pageUrl = (id: string, n: number) => `/media/${PRES_DIR}/${id}/${pageFile(n)}`;
export const thumbUrl = (id: string, n: number) => `/media/${PRES_DIR}/${id}/${thumbFile(n)}`;

/** Nombre mostrable: sin extensión ni espacios de sobra; nunca vacío. */
export function cleanName(raw: string, fallback = 'Apresentação'): string {
  const base = raw.replace(/\.(pptx?|ppsx?|odp|pdf)$/i, '').replace(/[\\/:*?"<>|\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').trim();
  return (base || fallback).slice(0, 120);
}

/** Validación del manifiesto leído del disco (puede venir roto o a medias). */
export function parseManifest(raw: unknown): PresManifest | null {
  const m = raw as Partial<PresManifest> | null;
  if (!m || typeof m !== 'object') return null;
  if (typeof m.id !== 'string' || !PRES_ID.test(m.id)) return null;
  if (!Number.isInteger(m.pages) || (m.pages as number) < 1 || (m.pages as number) > 2000) return null;
  return {
    id: m.id, name: cleanName(String(m.name ?? '')), pages: m.pages as number,
    createdAt: Number(m.createdAt) || 0, w: Number(m.w) || 1920, h: Number(m.h) || 1080,
    ...(m.source ? { source: String(m.source).slice(0, 8) } : {}),
  };
}

/** Más nuevas primero; con buscador (sin tildes ni mayúsculas). */
export function filterPresentations(list: PresManifest[], q: string): PresManifest[] {
  const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const w = norm(q.trim());
  return [...list].filter(p => !w || norm(p.name).includes(w)).sort((a, b) => b.createdAt - a.createdAt || a.name.localeCompare(b.name));
}

/** ¿La página es (casi) 16:9? Si no, el proyector la muestra con barras negras. */
export const isWide = (m: Pick<PresManifest, 'w' | 'h'>) => Math.abs(m.w / m.h - 16 / 9) < 0.02;

/** LiveItem proyectable: un slide por página, con su imagen y miniatura. refId estable = id de la presentación. */
export function presentationItem(m: PresManifest): LiveItem {
  return {
    kind: 'presentation',
    title: m.name,
    refId: m.id,
    slides: Array.from({ length: m.pages }, (_, i) => ({ label: String(i + 1), lines: [], img: pageUrl(m.id, i + 1), thumb: thumbUrl(m.id, i + 1) })),
  };
}

/** Id nuevo (cumple PRES_ID). */
export const newPresId = () => `pr-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
