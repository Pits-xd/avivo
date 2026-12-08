// Historial de la Biblia: TODO lo que sale al aire (cita escrita, doble clic, Enter, flechas, voz, el culto, el celular).
// Antes solo se guardaba al escribir la cita y proyectarla; lo demás se perdía. Se guarda en este navegador.

import { parseReference } from '../shared/bible/reference';
import type { BibleRef } from '../shared/bible/types';
import type { LiveItem } from '../shared/types';

const KEY = 'avivo.bibleHistory';
/** Antes se llamaba Luz INJ: el historial viejo se sigue leyendo. */
const OLD_KEY = 'luz.bibleHistory';
const MAX = 30;
export const HISTORY_EVENT = 'avivo:bible-history';

export function readHistory(): BibleRef[] {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? localStorage.getItem(OLD_KEY) ?? '[]');
    return Array.isArray(v) ? v.filter(x => x && typeof x.book === 'number' && typeof x.chapter === 'number') : [];
  } catch { return []; }
}

function save(list: BibleRef[]) {
  try { localStorage.setItem(KEY, JSON.stringify(list)); } catch { /* sin almacenamiento */ }
  try { window.dispatchEvent(new CustomEvent(HISTORY_EVENT)); } catch { /* fuera del navegador */ }
}

/** Libro, capítulo y versículo de lo que está al aire (null si no es Biblia o no se reconoce). */
export function refOfLive(item: LiveItem | null | undefined, index: number): BibleRef | null {
  if (!item || item.kind !== 'bible') return null;
  const label = item.slides[index]?.label ?? '';
  const [c, v] = label.split(':').map(Number);
  // refId de la Biblia: "versión:versión2:libro:capítulo"; los del culto: "versión:título".
  const parts = (item.refId ?? '').split(':');
  let book = parts.length === 4 ? Number(parts[2]) : NaN;
  let chapter = parts.length === 4 ? Number(parts[3]) : NaN;
  if (!(book >= 1 && book <= 66)) {
    const r = parseReference(item.title);
    if (!r) return null;
    book = r.book; chapter = r.chapter;
  }
  if (c > 0) chapter = c;
  return v > 0 ? { book, chapter, from: v } : { book, chapter };
}

/**
 * Anota una cita. Leer seguido (16 → 17 → 18) no llena la lista: queda la primera de la lectura.
 * Si la cita ya estaba, sube al principio.
 */
export function recordHistory(ref: BibleRef, list = readHistory()): BibleRef[] {
  const head = list[0];
  if (head && head.book === ref.book && head.chapter === ref.chapter) {
    if (head.from === ref.from) return list;
    // Misma lectura: el versículo nuevo está pegado a lo que ya se leyó.
    if (head.from != null && ref.from != null && ref.from >= head.from && ref.from <= (head.to ?? head.from) + 1) {
      const next = [{ ...head, to: Math.max(head.to ?? head.from, ref.from) }, ...list.slice(1)];
      if (next[0].to === next[0].from) delete next[0].to;
      save(next);
      return next;
    }
  }
  const next = [ref, ...list.filter(x => !(x.book === ref.book && x.chapter === ref.chapter && x.from === ref.from))].slice(0, MAX);
  save(next);
  return next;
}
