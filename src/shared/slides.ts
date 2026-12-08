import { stripChords } from './chordpro';
import type { LiveItem, SectionKind, Slide, Song } from './types';

export const KIND_LABEL: Record<SectionKind, string> = {
  verse: 'Estrofa', prechorus: 'Pre-coro', chorus: 'Coro', bridge: 'Puente', ending: 'Final', other: 'Parte',
};

export function labelFor(kind: SectionKind, n: number): string {
  return kind === 'verse' || kind === 'other' ? `${KIND_LABEL[kind]} ${n}` : KIND_LABEL[kind];
}

/** Parte líneas en bloques de máx `max`, repartidos parejo (6 con 4 → 3+3). */
export function splitLines<T>(lines: T[], max: number): T[][] {
  if (lines.length <= max) return [lines];
  const parts = Math.ceil(lines.length / max);
  const size = Math.ceil(lines.length / parts);
  const out: T[][] = [];
  for (let i = 0; i < lines.length; i += size) out.push(lines.slice(i, i + size));
  return out;
}

const clean = (l: string) => l.replace(/\r/g, '').trimEnd();

/** Cómo encontrar otra canción (para las marcas "aquí entra otra canción"). La pone el operador. */
let lookupSong: ((id: string) => Song | undefined) | null = null;
export function setSongLookup(f: ((id: string) => Song | undefined) | null) { lookupSong = f; }

export function songToSlides(song: Song, maxLines = 4, nested = false): Slide[] {
  const byId = new Map(song.sections.map(s => [s.id, s]));
  const order = song.order.length ? song.order : song.sections.map(s => s.id);
  const slides: Slide[] = [];
  const cues = nested ? [] : song.cues ?? [];
  // Marcas en una posición: el fondo queda pendiente para el próximo slide; otra canción entra entera.
  let pendingBg: Slide['bg'];
  const applyCues = (p: number) => {
    for (const c of cues) {
      if (c.at !== p) continue;
      if (c.bg) pendingBg = c.bg;
      const other = c.songId && c.songId !== song.id ? lookupSong?.(c.songId) : undefined;
      // Las partes de la canción que entra van con ♪ para distinguirlas de las de esta.
      if (other) for (const sl of songToSlides(other, maxLines, true)) push({ ...sl, label: `♪ ${sl.label}` });
    }
  };
  const push = (sl: Slide) => { if (pendingBg) { sl = { ...sl, bg: pendingBg }; pendingBg = undefined; } slides.push(sl); };
  for (let p = 0; p < order.length; p++) {
    applyCues(p);
    const sec = byId.get(order[p]);
    if (!sec) continue;
    const raw = sec.lines.map(clean).filter(l => stripChords(l).trim() !== '');
    if (!raw.length) continue;
    for (const chunk of splitLines(raw, maxLines)) {
      push({
        label: sec.label,
        lines: chunk.map(stripChords),
        chordLines: chunk.map(l => l.trim()),
      });
    }
  }
  applyCues(order.length);
  return slides;
}

/**
 * Texto del slide de título: "NNN. TÍTULO" en mayúsculas si el título trae el número de la canción
 * ("231 - Com muito louvor", "1. Santo"), si no solo el título.
 */
export function songTitleText(title: string): string {
  const t = title.trim();
  const m = t.match(/^(\d{1,4})\s*[.\-–—:)]\s*(.+)$/) ?? t.match(/^(\d{3,4})\s+(.+)$/);
  return (m ? `${m[1].padStart(3, '0')}. ${m[2].trim()}` : t).toLocaleUpperCase();
}

export const TITLE_LABEL = 'Título';
export const BLANK_LABEL = 'Vacío';

/** Slide de título + slides de la letra + slide final vacío (solo fondo). Así lo ven proyector, escenario, OBS y NDI. */
export function frameSlides(title: string, slides: Slide[]): Slide[] {
  return [
    { label: TITLE_LABEL, lines: [songTitleText(title)], role: 'title' },
    ...slides,
    { label: BLANK_LABEL, lines: [], role: 'blank' },
  ];
}

/** Slide vacío al final de un texto libre. */
export function withBlankEnd(slides: Slide[]): Slide[] {
  return [...slides, { label: BLANK_LABEL, lines: [], role: 'blank' }];
}

/** ¿El ítem empieza con slide de título? Entonces el número de slide coincide con su índice (título = 0). */
export const hasTitleSlide = (item: Pick<LiveItem, 'slides'> | null | undefined) => item?.slides[0]?.role === 'title';
/** Número que se muestra en la lista (01, 02…): con título el índice mismo, sin título índice + 1. */
export const slideNumber = (item: Pick<LiveItem, 'slides'>, i: number) => (hasTitleSlide(item) ? i : i + 1);

/** Una sola presentación continua con varias canciones: slides concatenados, numeración corrida. */
export function joinItems(items: LiveItem[], title: string): LiveItem {
  return { kind: 'song', title, slides: items.flatMap(i => i.slides), refId: `multi:${items.map(i => i.refId ?? i.title).join('|')}` };
}
