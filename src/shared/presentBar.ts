import { stripChords } from './chordpro';
import { matchLabelIndex } from './live';
import { hasTitleSlide, splitLines } from './slides';
import type { LiveItem, Song } from './types';

/** Letras del campo "Ir a": C = coro, V/E = verso/estrofa, P = puente/ponte. Con número ("V2") busca esa estrofa exacta. */
const LABELS: { keys: string[]; label: string }[] = [
  { keys: ['c', 'coro', 'chorus', 'refrao', 'refrão'], label: 'Coro' },
  { keys: ['v', 'e', 'verso', 'estrofa', 'estrofe'], label: 'Estrofa' },
  { keys: ['p', 'puente', 'ponte', 'bridge'], label: 'Puente' },
];

/**
 * Resuelve lo escrito en "Ir a" a un índice de slide, o -1 si no vale.
 * Número = el número que se ve en la tira (con título, 0 = título); letra = próximo slide con esa etiqueta
 * a partir del que está al aire (da la vuelta).
 */
export function resolveGoto(item: Pick<LiveItem, 'slides'> | null | undefined, input: string, current: number): number {
  if (!item || !item.slides.length) return -1;
  const q = input.trim().toLowerCase();
  if (!q) return -1;
  if (/^\d+$/.test(q)) {
    const i = +q - (hasTitleSlide(item) ? 0 : 1);
    return i >= 0 && i < item.slides.length ? i : -1;
  }
  const m = q.match(/^([a-zãç]+)\s*(\d+)?$/);
  if (!m) return -1;
  const entry = LABELS.find(l => l.keys.includes(m[1]));
  if (!entry) return -1;
  return matchLabelIndex(item.slides, m[2] ? `${entry.label} ${m[2]}` : entry.label, current);
}

/** Mueve la selección pendiente (Ctrl+flechas) sin pasar de los extremos. */
export function movePending(len: number, live: number, pending: number | null, dir: 1 | -1): number {
  const base = pending ?? live;
  return Math.max(0, Math.min(len - 1, base + dir));
}

export const MAX_ROWS = 4;
/** Filas de miniaturas guardadas: entero entre 1 y 4 (lo demás vuelve a 1). */
export function clampRows(v: unknown): number {
  const n = Math.trunc(Number(v));
  return Number.isFinite(n) ? Math.max(1, Math.min(MAX_ROWS, n)) : 1;
}

/**
 * Cambia el texto del slide `slideIdx` (índice entre los slides de la letra, sin título ni vacío final) y devuelve la canción nueva.
 * Las líneas que no se tocaron conservan sus acordes. Devuelve null si el slide no existe.
 */
export function editSongSlide(song: Song, slideIdx: number, newLines: string[], maxLines = 4): Song | null {
  const order = song.order.length ? song.order : song.sections.map(s => s.id);
  const clean = (l: string) => l.replace(/\r/g, '').trimEnd();
  let n = 0;
  for (const id of order) {
    const si = song.sections.findIndex(s => s.id === id);
    if (si < 0) continue;
    const sec = song.sections[si];
    const raw = sec.lines.map(clean).filter(l => stripChords(l).trim() !== '');
    if (!raw.length) continue;
    const chunks = splitLines(raw, maxLines);
    if (slideIdx >= n + chunks.length) { n += chunks.length; continue; }
    const k = slideIdx - n;
    const old = chunks[k];
    const text = newLines.map(l => l.replace(/\r/g, '').trimEnd()).filter(l => l.trim() !== '');
    // Una línea igual a la de antes (sin acordes) en la misma posición se queda con sus acordes.
    const merged = text.map((l, j) => (old[j] !== undefined && stripChords(old[j]) === l ? old[j] : l));
    const lines = [...chunks.slice(0, k), merged, ...chunks.slice(k + 1)].flat();
    return { ...song, sections: song.sections.map((s, j) => (j === si ? { ...s, lines } : s)) };
  }
  return null;
}
