import type { Song } from './types';

/** Búsqueda instantánea de canciones: ignora acentos y mayúsculas; título/autor siempre, letra solo si se pide. */
export const normSearch = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

const tokens = (q: string) => normSearch(q).split(/\s+/).filter(Boolean);
/** Texto plano para comparar frases: sin acentos, sin signos, espacios simples. */
const flat = (s: string) => normSearch(s).replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const words = (s: string) => flat(s).split(' ').filter(Boolean);

export interface SongHit {
  song: Song;
  /** Línea de la letra que coincidió (solo si no coincidió el título/autor). */
  line?: string;
  /** Puntaje usado para ordenar (más alto = más arriba). */
  score?: number;
}

export interface SongSearchOpts {
  lyrics?: boolean;
  /**
   * Empujón por uso (0–200): en el culto de hoy, proyectada hace poco, favorita. Sube lo que se canta,
   * pero el título exacto siempre queda primero.
   */
  boost?: (song: Song) => number;
}

/** Distancia de edición ≤ 1 (una letra de más, de menos, cambiada o dos vecinas cruzadas). */
export function near(a: string, b: string): boolean {
  if (a === b) return true;
  const la = a.length, lb = b.length;
  if (Math.abs(la - lb) > 1) return false;
  let i = 0;
  while (i < la && i < lb && a[i] === b[i]) i++;
  if (la === lb) return a.slice(i + 1) === b.slice(i + 1) || (a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2));
  return la > lb ? a.slice(i + 1) === b.slice(i) : a.slice(i) === b.slice(i + 1);
}

/** La palabra escrita `t` está en `ws` como comienzo de palabra (2), dentro de una palabra (1) o no está (0). */
function wordHit(t: string, ws: string[]): number {
  let best = 0;
  for (const w of ws) { if (w.startsWith(t)) return 2; if (w.includes(t)) best = 1; }
  return best;
}
/** Con un error de tipeo (palabras de 4+ letras): contra la palabra entera o su comienzo del mismo largo. */
const typoHit = (t: string, ws: string[]) => t.length >= 4 && ws.some(w => near(t, w) || (w.length > t.length && near(t, w.slice(0, t.length))));

/**
 * Puntaje del título/autor (0 = no coincide). Escalones:
 * 1300 título exacto · 900 empieza igual · 760 la frase empieza una palabra · 700 la frase está dentro ·
 * 600 todas las palabras empiezan palabras del título · 480 todas están en el título · 320 con el autor ·
 * 220 con un error de tipeo.
 */
function headScore(tk: string[], phrase: string, song: Song): number {
  // Número de himnario al comienzo ("344. Fogo Santo"): se busca por el número, pero no cuenta para "empieza igual".
  const full = flat(song.title);
  const num = /^(\d+) /.exec(full)?.[1];
  if (num && phrase === num) return 1300;
  const title = num ? full.slice(num.length + 1) : full;
  const tw = full.split(' ').filter(Boolean);
  const aw = words(song.author ?? '');
  // Títulos cortos primero dentro del mismo escalón ("Santo" antes que "Santo, Santo, Santo é o Senhor").
  const short = Math.max(0, 40 - tw.length * 4);
  if (phrase && title === phrase) return 1300; // por encima de cualquier empujón de uso
  if (phrase && title.startsWith(phrase)) return 900 + short;
  if (phrase && (' ' + title).includes(' ' + phrase)) return 760 + short;
  if (phrase && title.includes(phrase)) return 700 + short;
  const inTitle = tk.map(t => wordHit(t, tw));
  if (inTitle.every(h => h === 2)) return 600 + short;
  if (inTitle.every(h => h > 0)) return 480 + short;
  const both = [...tw, ...aw];
  if (tk.every(t => wordHit(t, both) > 0)) return 320 + short;
  if (tk.every(t => wordHit(t, both) > 0 || typoHit(t, both))) return 220 + short;
  return 0;
}

/**
 * Busca y ORDENA: primero lo que más se parece al título (exacto, empieza igual, frase…), luego el autor,
 * luego errores de tipeo y al final la letra (si `lyrics`). Dentro de cada escalón sube lo que se usa.
 * Una canción coincide si TODAS las palabras escritas aparecen.
 */
export function searchSongs(songs: Song[], query: string, opts: SongSearchOpts = {}): SongHit[] {
  const tk = tokens(query);
  if (!tk.length) return songs.map(song => ({ song }));
  const phrase = flat(query);
  const ptk = phrase.split(' ').filter(Boolean);
  const hits: SongHit[] = [];
  for (const song of songs) {
    let score = headScore(ptk.length ? ptk : tk, phrase, song);
    let line: string | undefined;
    if (!score && opts.lyrics) {
      const lines = song.sections.flatMap(sec => sec.lines);
      const all = normSearch(`${song.title} ${song.author ?? ''}\n${lines.join('\n')}`);
      if (!tk.every(w => all.includes(w))) continue;
      // Línea que muestra el motivo: la que tiene la frase entera; si no, la que tiene más palabras.
      let best = -1;
      for (const l of lines) {
        const f = flat(l);
        const n = phrase && f.includes(phrase) ? 100 : tk.filter(w => f.includes(w)).length;
        if (n > best) { best = n; line = l; }
        if (n === 100) break;
      }
      // Letra: 100 base; la frase seguida +60; en el coro o en la primera línea +30.
      score = 100 + (best === 100 ? 60 : 0);
      const first = lines[0] ? flat(lines[0]) : '';
      const chorus = song.sections.filter(s => s.kind === 'chorus').flatMap(s => s.lines).map(flat).join(' ');
      if (phrase && (first.includes(phrase) || chorus.includes(phrase))) score += 30;
    }
    if (!score) continue;
    const b = opts.boost ? Math.max(0, Math.min(200, opts.boost(song))) : 0;
    hits.push({ song, line, score: score + b });
  }
  // Estable: a igual puntaje se respeta el orden de la biblioteca.
  return hits.map((h, i) => [h, i] as const).sort((a, b) => (b[0].score! - a[0].score!) || a[1] - b[1]).map(([h]) => h);
}

/** Parte `text` en trozos marcando los que coinciden con alguna palabra de `query` (sin acentos/mayúsculas). */
export function highlightParts(text: string, query: string): { text: string; hit: boolean }[] {
  const tk = tokens(query);
  if (!tk.length || !text) return [{ text, hit: false }];
  // Se normaliza letra por letra para poder volver a las posiciones del texto original.
  let flat = '';
  const map: number[] = [];
  [...text].forEach((ch, i) => { const n = normSearch(ch); for (let k = 0; k < n.length; k++) map.push(i); flat += n; });
  const chars = [...text];
  const mark = new Array<boolean>(chars.length).fill(false);
  for (const w of tk) {
    let from = 0;
    for (;;) {
      const at = flat.indexOf(w, from);
      if (at < 0) break;
      for (let k = at; k < at + w.length; k++) mark[map[k]] = true;
      from = at + Math.max(1, w.length);
    }
  }
  const out: { text: string; hit: boolean }[] = [];
  chars.forEach((ch, i) => {
    const last = out[out.length - 1];
    if (last && last.hit === mark[i]) last.text += ch; else out.push({ text: ch, hit: mark[i] });
  });
  return out;
}
