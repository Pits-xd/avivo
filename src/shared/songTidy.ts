// Unificar el formato de las letras del banco: títulos iguales en todas, líneas limpias y partes repetidas una sola vez.
// No cambia palabras ni el orden en que se canta: solo la forma.
import type { Song, Section as SongSection } from './types';

/** Palabras que van en minúscula dentro de un título (salvo al empezar). */
const SMALL = new Set(('a o e as os de do da dos das em no na nos nas um uma uns umas por pra pro pras pros para com ' +
  'que se ao aos à às ou nem sem sob y el la los las del en con por para un una que').split(' '));

/** Título con mayúscula en cada palabra (como en letras.mus.br), sin número delante ni punto al final. */
export function tidyTitle(raw: string): string {
  let t = raw.replace(/\s+/g, ' ').trim();
  t = t.replace(/^\d{1,4}\s*[.\-–)]\s*/, '');      // "001. Chuva de graça" → "Chuva de graça"
  t = t.replace(/[.,;:]+$/, '').trim();            // "Abra os olhos do meu coração." → sin punto
  let first = true;
  return t.replace(/[\p{L}\p{N}'’]+(?:-[\p{L}\p{N}]+)*/gu, w => {
    const low = w.toLocaleLowerCase('pt-BR');
    const out = !first && SMALL.has(low) ? low : low.charAt(0).toLocaleUpperCase('pt-BR') + low.slice(1);
    first = false;
    return out;
  });
}

/** Línea sin espacios de más ni coma/punto al final (? y ! se quedan: cambian cómo se lee). */
export function tidyLine(raw: string): string {
  return raw.replace(/\/{2,}/g, ' ')             // "//" = marca de repetir (bis): no se proyecta
    .replace(/\s+/g, ' ').trim().replace(/\s*[,.;:]+$/, '').trim()
    .replace(/^0 (?=\p{Lu})/u, 'O ');            // "0 Senhor" (cero escaneado) → "O Senhor"
}

/** Líneas que no son letra sino marcas: "(Coro)", "Coro:", "(2x)", "Bis"… */
const MARKER = /^[[(]?\s*(coro|refr[aã]o|ponte|pr[eé][- ]?coro|estrofe|verso|bis|final|\d\s*x|x\s*\d)\s*[:\])]?$/i;

const keyOf = (s: SongSection) => s.lines.join('\n').toLocaleLowerCase('pt-BR').replace(/[^\p{L}\p{N}\n ]/gu, '').replace(/ +/g, ' ').trim();

/**
 * Una canción del banco con el formato unificado:
 * - título con mayúsculas parejas, sin número delante;
 * - líneas limpias, sin marcas sueltas ni líneas vacías;
 * - partes idénticas se guardan una vez y el orden las repite (una estrofa repetida pasa a ser "Coro").
 */
export function tidySong(song: Song): Song {
  const cleaned = song.sections
    // El número de estrofa de los himnarios ("1 Deus prometeu…") va solo en la primera línea de la parte: se quita.
    .map(sec => ({ ...sec, lines: sec.lines.map((l, i) => tidyLine(i === 0 ? l.replace(/^\s*\d{1,2}\s+(?=\S)/, '') : l)).filter(l => l && !MARKER.test(l)) }))
    .filter(sec => sec.lines.length);
  const kept = new Map(cleaned.map(s => [s.id, s]));
  // Una parte que solo decía "Coro" / "(Refrão)" quería decir "aquí va el coro otra vez": en el orden pasa a ser el coro.
  const chorusId = cleaned.find(s => s.kind === 'chorus')?.id;
  const refsChorus = (id: string) => {
    const sec = song.sections.find(s => s.id === id);
    return !!sec && !kept.has(id) && sec.lines.some(l => /coro|refr[aã]o/i.test(l));
  };
  const order0 = (song.order?.length ? song.order : song.sections.map(s => s.id))
    .map(id => (chorusId && refsChorus(id) ? chorusId : id))
    .filter(id => kept.has(id));
  // Partes con el mismo texto → la primera; las demás se cambian por ella en el orden.
  const byKey = new Map<string, SongSection>();
  const alias = new Map<string, string>();
  for (const s of cleaned) {
    const k = keyOf(s);
    const first = byKey.get(k);
    if (first) alias.set(s.id, first.id); else byKey.set(k, s);
  }
  const order = order0.map(id => alias.get(id) ?? id);
  const uses = order.reduce<Record<string, number>>((a, id) => ((a[id] = (a[id] ?? 0) + 1), a), {});
  let sections = cleaned.filter(s => !alias.has(s.id));
  // Una estrofa que se canta más de una vez es el coro (si la canción no tiene coro marcado).
  if (!sections.some(s => s.kind === 'chorus')) {
    const rep = sections.find(s => s.kind === 'verse' && (uses[s.id] ?? 0) > 1);
    if (rep) sections = sections.map(s => (s === rep ? { ...s, kind: 'chorus' as const } : s));
  }
  // Etiquetas renumeradas en el orden de las partes: Estrofa 1, 2…; Coro (o Coro 1, 2 si hay más de uno).
  const n = { verse: 0, chorus: 0, prechorus: 0 } as Record<string, number>;
  const total = sections.reduce<Record<string, number>>((a, s) => ((a[s.kind] = (a[s.kind] ?? 0) + 1), a), {});
  sections = sections.map(s => {
    n[s.kind] = (n[s.kind] ?? 0) + 1;
    const base = s.kind === 'chorus' ? 'Coro' : s.kind === 'prechorus' ? 'Pre-coro' : s.kind === 'verse' ? 'Estrofa' : s.label.replace(/\s*\d+$/, '');
    const label = s.kind === 'verse' || (total[s.kind] ?? 0) > 1 ? `${base} ${n[s.kind]}` : base;
    return { ...s, label };
  });
  return { ...song, title: tidyTitle(song.title), sections, order };
}
