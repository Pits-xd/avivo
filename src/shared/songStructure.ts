// Organiza las secciones de una canción: Coro, Pré-coro, Coro 2, Ponte y Estrofas numeradas.
// Las letras viejas (importadas como un slide por sección) llegan todas como "Estrofa N"; el orden de presentación
// dice qué se repite. Reglas:
//  1. Una primera línea que es solo un rótulo ("Coro", "Ponte", "Pré-coro", "Final", "CORO (4x)") manda: se usa y se quita.
//  2. Las secciones que se repiten en el orden y siempre van juntas forman un grupo. El grupo que más se repite es el Coro.
//  3. Un grupo repetido que siempre va justo antes del Coro (sin abrir la canción) es el Pré-coro; el siguiente
//     grupo repetido es Coro 2. Los demás quedan como Estrofa.
//  4. El resto son Estrofa 1, 2, 3… en el orden en que aparecen.
// Sin repeticiones ni rótulos no se puede saber la forma: la canción queda igual.
import type { Section, SectionKind, Song } from './types';
import { KIND_LABEL } from './slides';

const HEADER: [RegExp, SectionKind][] = [
  [/^pr[eé][\s-]?(coro|refr[aã]o)$/, 'prechorus'],
  [/^(coro|refr[aã]o|chorus)$/, 'chorus'],
  [/^(ponte|puente|bridge)$/, 'bridge'],
  [/^(final|finale|ending|tag)$/, 'ending'],
  [/^(estrofe|estrofa|verso|verse)$/, 'verse'],
];

/** "Coro", "[Coro 2]", "CORO( 4X)", "Ponte:" → tipo y número; una línea con letra de verdad → null. */
export function headerKind(line: string): { kind: SectionKind; n?: number } | null {
  const t = line.trim().toLowerCase()
    .replace(/^\[|\]$/g, '')
    .replace(/\(\s*\d+\s*x\s*\)|\b\d+\s*x\b/g, '')
    .replace(/[:.\-–]+$/g, '')
    .trim();
  const m = t.match(/^(.*?)(?:\s+(\d+))?$/);
  if (!m) return null;
  for (const [re, kind] of HEADER) if (re.test(m[1].trim())) return { kind, ...(m[2] ? { n: +m[2] } : {}) };
  return null;
}

/** Grupos de secciones repetidas que siempre van juntas (X siempre seguido de Y e Y siempre precedido de X). */
function repeatedGroups(order: string[]): string[][] {
  const count = new Map<string, number>();
  order.forEach(id => count.set(id, (count.get(id) ?? 0) + 1));
  const rep = (id: string) => (count.get(id) ?? 0) > 1;
  const always = (x: string, y: string) => order.every((id, i) =>
    (id !== x || order[i + 1] === y) && (id !== y || order[i - 1] === x));
  const groups: string[][] = [];
  const seen = new Set<string>();
  for (let i = 0; i < order.length; i++) {
    const id = order[i];
    if (!rep(id) || seen.has(id)) continue;
    const g = [id];
    seen.add(id);
    let j = i;
    while (j + 1 < order.length) {
      const nx = order[j + 1];
      if (!rep(nx) || seen.has(nx) || nx === order[j] || !always(order[j], nx)) break;
      g.push(nx); seen.add(nx); j++;
    }
    groups.push(g);
  }
  return groups;
}

/** Cuántas veces aparece el grupo (cuenta sus arranques en el orden). */
const occurrences = (order: string[], g: string[]) => order.filter(id => id === g[0]).length;

/** La canción organizada, o null si no hay nada que cambiar. No cambia ids ni el orden: solo tipo, rótulo y líneas. */
export function organizeSong(song: Song): Song | null {
  const sections: Section[] = song.sections.map(s => ({ ...s, lines: [...s.lines] }));
  const byId = new Map(sections.map(s => [s.id, s]));
  const order = song.order.length ? song.order.filter(id => byId.has(id)) : sections.map(s => s.id);
  const kind = new Map<string, { kind: SectionKind; n?: number }>();

  // 1. Rótulos escritos en la letra.
  for (const s of sections) {
    const h = s.lines.length > 1 ? headerKind(s.lines[0]) : null;
    if (h) { kind.set(s.id, h); s.lines = s.lines.slice(1); }
  }

  // 2 y 3. Grupos repetidos.
  const groups = repeatedGroups(order).filter(g => g.every(id => !kind.has(id)));
  const hasChorus = [...kind.values()].some(k => k.kind === 'chorus');
  if (groups.length) {
    const ranked = [...groups].sort((a, b) => occurrences(order, b) - occurrences(order, a) || b.length - a.length);
    const chorus = hasChorus ? null : ranked[0];
    if (chorus) chorus.forEach(id => kind.set(id, { kind: 'chorus' }));
    let extra = hasChorus ? 2 : 1;
    for (const g of groups) {
      if (g === chorus) continue;
      // Pré-coro: siempre justo antes del coro, y no abre la canción (si la abre, es una estrofa que vuelve).
      const beforeChorus = !!chorus && order[0] !== g[0] && order.every((id, i) => id !== g[g.length - 1] || order[i + 1] === chorus[0]);
      if (beforeChorus) g.forEach(id => kind.set(id, { kind: 'prechorus' }));
      // Solo un Coro 2: más grupos repetidos suelen ser estrofas que se cantan otra vez, quedan como Estrofa.
      else if (extra < 2) { extra++; g.forEach(id => kind.set(id, { kind: 'chorus', n: extra })); }
    }
  }
  if (!kind.size) return null;

  // 4. Estrofas numeradas por orden de aparición (y las secciones fuera del orden, al final).
  let v = 0;
  const seen = new Set<string>();
  for (const id of [...order, ...sections.map(s => s.id)]) {
    if (seen.has(id)) continue;
    seen.add(id);
    const k = kind.get(id);
    if (!k || k.kind === 'verse') kind.set(id, { kind: 'verse', n: ++v });
  }

  let changed = false;
  for (const s of sections) {
    const k = kind.get(s.id)!;
    const label = k.kind === 'verse' || k.n ? `${KIND_LABEL[k.kind]} ${k.n ?? 1}` : KIND_LABEL[k.kind];
    if (s.kind !== k.kind || s.label !== label) { s.kind = k.kind; s.label = label; changed = true; }
  }
  changed ||= sections.some((s, i) => s.lines.length !== song.sections[i].lines.length);
  return changed ? { ...song, sections } : null;
}
