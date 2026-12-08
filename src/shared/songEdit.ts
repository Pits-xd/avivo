import { KIND_LABEL, songToSlides } from './slides';
import { buildSong, splitBlocks, type RawBlock } from './import/common';
import { detectLabel } from './import/plainTxt';
import type { SectionKind, Slide, Song } from './types';

/** Texto del editor: cada sección UNA vez (el orden de reproducción va aparte). */
export function sectionsToText(s: Song): string {
  return s.sections.map(sec => `[${sec.label}]\n${sec.lines.join('\n')}`).join('\n\n');
}

export interface Para { start: number; end: number; lines: string[] }

/** Párrafos (separados por línea en blanco) con su posición en el texto; igual criterio que splitBlocks. */
export function paragraphRanges(text: string): Para[] {
  const out: Para[] = [];
  const re = /\n\s*\n/g;
  let from = 0;
  const push = (chunk: string, base: number) => {
    const lines = chunk.split('\n').map(l => l.trimEnd()).filter(l => l.trim() !== '');
    if (!lines.length) return;
    const lead = chunk.length - chunk.trimStart().length;
    out.push({ start: base + lead, end: base + chunk.trimEnd().length, lines });
  };
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    push(text.slice(from, m.index), from);
    from = m.index + m[0].length;
    re.lastIndex = from;
  }
  push(text.slice(from), from);
  return out;
}

export interface Block extends RawBlock { start: number; end: number }

/** Igual que blocksWithLabels(splitBlocks(text)) pero recordando dónde empieza cada bloque. */
export function parseBlocks(text: string): Block[] {
  const out: Block[] = [];
  for (const p of paragraphRanges(text.replace(/\r\n?/g, '\n'))) {
    const lab = detectLabel(p.lines[0]);
    if (lab) out.push({ kind: lab.kind, lines: p.lines.slice(1), start: p.start, end: p.end });
    else {
      const last = out.at(-1);
      if (last && !last.lines.length) { last.lines = p.lines; last.end = p.end; }
      else out.push({ lines: p.lines, start: p.start, end: p.end });
    }
  }
  return out.filter(b => b.lines.length);
}

export interface Draft {
  song: Song;
  blocks: Block[];
  /** Posición (en song.sections) de la sección de cada bloque del texto. */
  blockSection: number[];
  /** Orden natural (como está escrito en el texto) como posiciones en song.sections. */
  natural: number[];
  /** Clave de contenido por sección, para reubicar el orden al editar el texto. */
  keys: string[];
}

/** Canción a partir del texto. order = posiciones en sections; null = orden natural del texto. */
export function draftSong(title: string, text: string, order: number[] | null, extra: Partial<Song> = {}): Draft {
  const blocks = parseBlocks(text);
  const song = buildSong(title, blocks, extra);
  const idx = new Map(song.sections.map((s, i) => [s.id, i]));
  const natural = song.order.map(id => idx.get(id)!);
  if (order) song.order = order.filter(i => song.sections[i]).map(i => song.sections[i].id);
  return {
    song, blocks, natural, blockSection: natural,
    keys: song.sections.map(s => `${s.kind}|${s.lines.join('\n')}`),
  };
}

/**
 * Al editar el texto, las posiciones de sección se desplazan. Reubica el orden explícito:
 * lo anterior al cambio y lo posterior se conservan (corridos), y las secciones nuevas se insertan en su sitio.
 */
export function remapOrder(oldKeys: string[], newKeys: string[], order: number[]): number[] {
  const o = oldKeys.length, n = newKeys.length;
  let p = 0;
  while (p < o && p < n && oldKeys[p] === newKeys[p]) p++;
  let s = 0;
  while (s < o - p && s < n - p && oldKeys[o - 1 - s] === newKeys[n - 1 - s]) s++;
  const oldMid = o - p - s, newMid = n - p - s;
  const delta = n - o;
  const mapped: number[] = [];
  for (const i of order) {
    if (i < p) mapped.push(i);
    else if (i >= o - s) mapped.push(i + delta);
    else if (i - p < newMid) mapped.push(i);
    // si no, la sección desapareció
  }
  if (newMid > oldMid) {
    const extra: number[] = [];
    for (let k = p + oldMid; k < p + newMid; k++) extra.push(k);
    const at = mapped.findIndex(i => i >= p + newMid);
    mapped.splice(at < 0 ? mapped.length : at, 0, ...extra);
  }
  return mapped;
}

export interface SlideRef { slide: Slide; section: number; /** Posición en el orden de reproducción. */ pos: number }

/** Diapositivas en orden de reproducción, cada una con la posición de su sección. */
export function slidesWithSection(song: Song, maxLines = 4): SlideRef[] {
  const order = song.order.length ? song.order : song.sections.map(s => s.id);
  const out: SlideRef[] = [];
  order.forEach((id, pos) => {
    const section = song.sections.findIndex(s => s.id === id);
    if (section < 0) return;
    const one: Song = { ...song, sections: [song.sections[section]], order: [id] };
    for (const slide of songToSlides(one, maxLines, true)) out.push({ slide, section, pos });
  });
  return out;
}

/** Modo texto libre: una diapositiva por párrafo, con su posición. */
export function textSlides(text: string): { slide: Slide; start: number; end: number }[] {
  return paragraphRanges(text.replace(/\r\n?/g, '\n')).map((p, i) => ({ slide: { label: `Texto ${i + 1}`, lines: p.lines }, start: p.start, end: p.end }));
}

// ---------- Edición del texto en el cursor ----------

export interface Edit { text: string; cursor: number }

/** Etiqueta para una sección nueva: Estrofa 3, Coro 2… según las que ya hay en el texto. */
export function nextLabel(text: string, kind: SectionKind): string {
  let n = 0;
  for (const line of text.split('\n')) if (detectLabel(line)?.kind === kind) n++;
  const base = KIND_LABEL[kind];
  return kind === 'verse' || kind === 'other' ? `${base} ${n + 1}` : n ? `${base} ${n + 1}` : base;
}

/** Inserta "[Etiqueta]" en el cursor, en su propia línea y separada del bloque anterior. */
export function insertHeader(text: string, pos: number, kind: SectionKind): Edit {
  const before = text.slice(0, pos), after = text.slice(pos);
  const prefix = !before || before.endsWith('\n\n') ? '' : before.endsWith('\n') ? '\n' : '\n\n';
  const head = `${prefix}[${nextLabel(text, kind)}]\n`;
  return { text: before + head + after, cursor: before.length + head.length };
}

/**
 * Renumera las etiquetas en el orden del texto: Estrofa 1, 2, 3…; Coro, Coro 2…; Pre-coro, Pre-coro 2… Así, al marcar
 * partes en cualquier orden, los números quedan bien.
 */
export function renumberLabels(text: string): string {
  const lines = text.split('\n');
  const total: Partial<Record<SectionKind, number>> = {};
  for (const l of lines) { const k = detectLabel(l)?.kind; if (k) total[k] = (total[k] ?? 0) + 1; }
  const seen: Partial<Record<SectionKind, number>> = {};
  return lines.map(l => {
    const k = detectLabel(l)?.kind;
    if (!k) return l;
    const n = (seen[k] = (seen[k] ?? 0) + 1);
    const base = KIND_LABEL[k];
    return `[${k === 'verse' || k === 'other' || (total[k] ?? 0) > 1 ? `${base} ${n}` : base}]`;
  }).join('\n');
}

/**
 * Marca la selección como una parte (Estrofa, Pre-coro, Coro, Puente, Final): toma las líneas enteras seleccionadas,
 * les quita las etiquetas que tuvieran, las separa de lo de antes y de lo de después y les pone la etiqueta.
 * Sin selección, inserta la etiqueta en el cursor (como antes).
 */
export function markSection(text: string, start: number, end: number, kind: SectionKind): Edit {
  text = text.replace(/\r\n?/g, '\n');
  if (end <= start) return insertHeader(text, start, kind);
  const s = text.lastIndexOf('\n', start - 1) + 1;
  const nl = text.indexOf('\n', end > s && text[end - 1] === '\n' ? end - 1 : end);
  const e = nl < 0 ? text.length : nl;
  const lines = text.slice(s, e).split('\n').map(l => l.trimEnd()).filter(l => l.trim() && !detectLabel(l));
  if (!lines.length) return insertHeader(text, start, kind);
  // Si justo antes quedaba solo una etiqueta (la de la parte que ahora se re-marca), se quita.
  let before = text.slice(0, s).replace(/\s+$/, '');
  const lastNl = before.lastIndexOf('\n');
  if (detectLabel(before.slice(lastNl + 1))) before = before.slice(0, Math.max(0, lastNl)).replace(/\s+$/, '');
  const after = text.slice(e).replace(/^\s+/, '');
  const block = `[${KIND_LABEL[kind]}]\n${lines.join('\n')}`;
  const raw = `${before ? `${before}\n\n` : ''}${block}${after ? `\n\n${after}` : ''}`;
  const out = renumberLabels(raw);
  // Cursor al final de la parte marcada (las etiquetas renumeradas pueden cambiar de largo: se busca el bloque).
  const at = out.indexOf(lines.join('\n'), Math.max(0, before.length - 20));
  return { text: out, cursor: at < 0 ? out.length : at + lines.join('\n').length };
}

/** Parte la diapositiva en el cursor: deja exactamente una línea en blanco. */
export function splitAt(text: string, pos: number): Edit {
  const before = text.slice(0, pos).replace(/\s+$/, '');
  const after = text.slice(pos).replace(/^\s+/, '');
  if (!before || !after) return { text, cursor: pos };
  return { text: `${before}\n\n${after}`, cursor: before.length + 2 };
}

/** Une el bloque del cursor con el siguiente (quita la línea en blanco; si el siguiente trae etiqueta, la quita). */
export function joinNext(text: string, pos: number): Edit {
  const rest = text.slice(pos);
  const gap = /\n[ \t]*\n\s*/.exec(rest);
  if (!gap) return { text, cursor: pos };
  const start = pos + gap.index;
  let tail = text.slice(start + gap[0].length);
  const nl = tail.indexOf('\n');
  const first = nl < 0 ? tail : tail.slice(0, nl);
  if (detectLabel(first)) tail = nl < 0 ? '' : tail.slice(nl + 1);
  const head = text.slice(0, start).replace(/\s+$/, '');
  return { text: tail ? `${head}\n${tail}` : head, cursor: Math.min(pos, head.length) };
}

// ---------- Orden ----------

export function moveItem<T>(arr: T[], from: number, to: number): T[] {
  if (from === to || from < 0 || from >= arr.length || to < 0 || to >= arr.length) return arr;
  const next = [...arr];
  const [x] = next.splice(from, 1);
  next.splice(to, 0, x);
  return next;
}

export const removeAt = <T>(arr: T[], i: number): T[] => arr.filter((_, k) => k !== i);

/** Texto libre: bloques por línea en blanco (la misma cuenta que usa textItem). */
export const countTextSlides = (text: string) => splitBlocks(text).length;
