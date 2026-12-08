// Modo Predicación: encuentra citas bíblicas dichas en voz alta ("João capítulo três versículo dezesseis",
// "Salmo vinte e três", "primera de Corintios trece cuatro"), en portugués y español.
// Función pura; el texto viene del motor de voz (números en palabras). Probado en tests/spoken.test.ts.
import { BOOKS } from './books';
import { words } from './follow';

export interface SpokenRef { book: number; chapter: number; from?: number; to?: number; /** índice de la palabra donde empieza */ at: number }

// ---------- números en palabras ----------
const UNITS: Record<string, number> = {
  zero: 0, cero: 0,
  um: 1, uma: 1, uno: 1, un: 1, una: 1, primeiro: 1, primero: 1,
  dois: 2, duas: 2, dos: 2, tres: 3, quatro: 4, cuatro: 4, cinco: 5, seis: 6, sete: 7, siete: 7,
  oito: 8, ocho: 8, nove: 9, nueve: 9,
  dez: 10, diez: 10, onze: 11, once: 11, doze: 12, doce: 12, treze: 13, trece: 13,
  catorze: 14, quatorze: 14, catorce: 14, quinze: 15, quince: 15,
  dezesseis: 16, dezasseis: 16, dieciseis: 16, dezessete: 17, dezassete: 17, diecisiete: 17,
  dezoito: 18, dieciocho: 18, dezenove: 19, dezanove: 19, diecinueve: 19,
  veintiuno: 21, veintiun: 21, veintidos: 22, veintitres: 23, veinticuatro: 24, veinticinco: 25,
  veintiseis: 26, veintisiete: 27, veintiocho: 28, veintinueve: 29,
};
const TENS: Record<string, number> = {
  vinte: 20, veinte: 20, trinta: 30, treinta: 30, quarenta: 40, cuarenta: 40, cinquenta: 50, cincuenta: 50,
  sessenta: 60, sesenta: 60, setenta: 70, oitenta: 80, ochenta: 80, noventa: 90,
};
const HUNDREDS: Record<string, number> = { cem: 100, cento: 100, cien: 100, ciento: 100 };
const AND = new Set(['e', 'y']);

/** Lee un número (cifras o palabras) desde ws[i]. */
export function readNumber(ws: string[], i: number): { value: number; next: number } | null {
  const w = ws[i];
  if (w === undefined) return null;
  if (/^\d{1,3}$/.test(w)) return { value: +w, next: i + 1 };
  let total = 0, j = i, last = Infinity, any = false;
  while (j < ws.length) {
    const t = ws[j];
    const v = HUNDREDS[t] ?? TENS[t] ?? UNITS[t];
    if (v === undefined || v >= last || (any && v === 0)) break;
    total += v; any = true; j++;
    last = HUNDREDS[t] ? 100 : TENS[t] ? 10 : 1;
    // "vinte e três", "ciento y diez": la conjunción solo si sigue un número más chico.
    if (AND.has(ws[j]) && j + 1 < ws.length) {
      const n = ws[j + 1];
      const nv = HUNDREDS[n] ?? TENS[n] ?? UNITS[n];
      if (nv !== undefined && nv < (last === 100 ? 100 : last === 10 ? 10 : 1)) j++;
      else break;
    }
  }
  return any ? { value: total, next: j } : null;
}

// ---------- libros dichos ----------
const ORDINAL: Record<string, number> = {
  primeiro: 1, primeira: 1, primero: 1, primera: 1, primer: 1, um: 1, uma: 1, uno: 1, i: 1, '1': 1,
  segundo: 2, segunda: 2, dois: 2, duas: 2, dos: 2, ii: 2, '2': 2,
  terceiro: 3, terceira: 3, tercero: 3, tercera: 3, tres: 3, iii: 3, '3': 3,
};
/** Palabras que pueden ir entre el ordinal y el libro: "primeira carta aos Coríntios", "primera de Corintios". */
const BETWEEN = new Set(['carta', 'epistola', 'de', 'do', 'da', 'dos', 'das', 'aos', 'as', 'a', 'al', 'los', 'las', 'el', 'livro', 'libro', 'san', 'sao']);
/** Nombres extra que se dicen distinto del nombre del libro. */
// Incluye cómo lo oye mal el motor de voz (probado con micrófono real: "coríntios" salió "correntes").
const EXTRA: Record<number, string[]> = {
  19: ['salmo', 'psalmos', 'salmos'], 22: ['canticos', 'cantico', 'cantar', 'cantares'], 44: ['atos', 'hechos'],
  66: ['apocalipse', 'apocalipsis'], 59: ['tiago', 'santiago'],
  46: ['1 correntes', '1 corintos', '1 corinto', '1 coríntios'], 47: ['2 correntes', '2 corintos', '2 corinto', '2 coríntios'],
  52: ['1 tessalonicense', '1 tesalonicense'], 53: ['2 tessalonicense', '2 tesalonicense'],
  58: ['ebreus', 'hebreu'], 50: ['felipenses', 'filipense'], 49: ['efesio', 'efesos'],
};

/**
 * Cómo suena una palabra (portugués/español), para aceptar lo que el motor de voz oye mal:
 * "corônicas" ~ "crônicas", "abacuque" ~ "habacuque", "geremias" ~ "jeremias", "felipense" ~ "filipenses".
 */
export function sound(w: string): string {
  return w
    .replace(/ph/g, 'f').replace(/ch/g, 'x').replace(/lh/g, 'li').replace(/nh/g, 'ni')
    .replace(/qu/g, 'k').replace(/gu(?=[ei])/g, 'g').replace(/c(?=[ei])/g, 's').replace(/c/g, 'k')
    .replace(/g(?=[ei])/g, 'j').replace(/ç/g, 's').replace(/z/g, 's').replace(/h/g, '')
    .replace(/y/g, 'i').replace(/v/g, 'b').replace(/w/g, 'u').replace(/x/g, 's')
    .replace(/([a-z])\1+/g, '$1')            // letras dobles
    .replace(/s$/, '')                      // plural
    .replace(/e$/, 'i').replace(/o$/, 'u'); // vocales finales que se oyen como i/u
}

function lev(a: string, b: string): number {
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = cur;
  }
  return prev[b.length];
}

/** Distancia entre lo oído y una palabra del nombre del libro, o null si están muy lejos. */
function near(heard: string | undefined, token: string, key: string): number | null {
  if (heard === undefined) return null;
  if (heard === token) return 0;
  if (heard.length < 3) return null;
  const d = lev(sound(heard), key);
  // Nombres cortos ("joel", "atos", "tito") solo si suenan igual: si no, cualquier palabra los dispara.
  const allowed = key.length >= 8 ? 2 : key.length >= 5 ? 1 : 0;
  return d <= allowed ? d + 0.5 : null; // +0.5: lo exacto siempre gana
}

interface Name { tokens: string[]; keys: string[]; book: number; ordinal: number | null }
const NAMES: Name[] = [];
for (const b of BOOKS) {
  const seen = new Set<string>();
  for (const raw of [b.pt, b.es, ...(EXTRA[b.n] ?? [])]) {
    const m = raw.match(/^([123])\s+(.*)$/);
    const tokens = words(m ? m[2] : raw);
    const key = tokens.join(' ') + (m ? `#${m[1]}` : '');
    if (seen.has(key) || !tokens.length) continue;
    seen.add(key);
    NAMES.push({ tokens, keys: tokens.map(sound), book: b.n, ordinal: m ? +m[1] : null });
  }
}
// Más largos primero ("cantar de los cantares" antes que "cantar").
NAMES.sort((a, b) => b.tokens.length - a.tokens.length);

const CHAPTER = new Set(['capitulo', 'capitulos', 'cap']);
const VERSE = new Set(['versiculo', 'versiculos', 'verso', 'versos', 'vers', 'versículo']);
const TO = new Set(['a', 'ao', 'al', 'ate', 'hasta', 'e', 'y']);
const FILL = new Set(['do', 'da', 'del', 'de', 'el', 'o']);

/** Número de versículos por capítulo, si se conoce (para descartar citas imposibles). */
export type VerseCounts = (book: number, chapter: number) => number | undefined;

function tryAt(ws: string[], i: number, counts?: VerseCounts): SpokenRef | null {
  // Ordinal opcional ("primeira", "segunda carta aos").
  let ord: number | null = null;
  let j = i;
  if (ORDINAL[ws[j]] !== undefined) {
    ord = ORDINAL[ws[j]];
    j++;
    while (j < ws.length && BETWEEN.has(ws[j]) && j - i < 4) j++;
  }
  // El libro: exacto, o el que más se parezca por cómo suena.
  let name: Name | undefined;
  let best = Infinity;
  for (const n of NAMES) {
    if (n.ordinal !== ord) continue;
    let d = 0;
    for (let t = 0; t < n.tokens.length && d !== null; t++) {
      const x = near(ws[j + t], n.tokens[t], n.keys[t]);
      d = x === null ? (null as any) : d + x;
    }
    if (d !== null && d < best) { best = d; name = n; if (d === 0) break; }
  }
  if (!name) return null;
  let k = j + name.tokens.length;
  while (CHAPTER.has(ws[k]) || FILL.has(ws[k])) k++;
  const ch = readNumber(ws, k);
  if (!ch) return null;
  const book = BOOKS[name.book - 1];
  if (ch.value < 1 || ch.value > book.chapters) return null;
  const ref: SpokenRef = { book: name.book, chapter: ch.value, at: i };
  k = ch.next;
  // Versículo opcional: "versículo dezesseis", "verso 16", o directo "três dezesseis".
  let hadWord = false;
  while (VERSE.has(ws[k]) || (k === ch.next && (ws[k] === 'e' || ws[k] === 'y') && VERSE.has(ws[k + 1]))) { hadWord ||= VERSE.has(ws[k]); k++; }
  const v = readNumber(ws, k);
  const max = counts?.(name.book, ch.value);
  if (v && v.value >= 1 && (max === undefined || v.value <= max) && (hadWord || v.value <= 176)) {
    ref.from = v.value;
    k = v.next;
    if (TO.has(ws[k])) {
      const t = readNumber(ws, k + 1);
      if (t && t.value > v.value && (max === undefined || t.value <= max)) ref.to = t.value;
    }
  }
  return ref;
}

/** Todas las citas que aparecen en el texto. */
export function findSpokenRefs(text: string, counts?: VerseCounts): SpokenRef[] {
  const ws = words(text);
  const out: SpokenRef[] = [];
  for (let i = 0; i < ws.length; i++) {
    let r = tryAt(ws, i, counts);
    // "evangelho segundo João 3": "segundo" es "según", no 2 João.
    if (r && (ws[i] === 'segundo' || ws[i] === 'segun') && (ws[i - 1] === 'evangelho' || ws[i - 1] === 'evangelio')) r = null;
    if (r) { out.push(r); while (i + 1 < ws.length && i < r.at + 3) i++; }
  }
  return out;
}

