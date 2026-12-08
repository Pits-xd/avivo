import type { Song } from '../types';
import { buildSong, splitBlocks, stripExt } from './common';
import { blocksWithLabels, detectLabel } from './plainTxt';

const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');

/** ¿El primer bloque parece encabezado (título [+ artista])? */
export function looksLikeHeader(first: string[], filename: string, total: number): boolean {
  if (total < 2 || first.length > 2 || detectLabel(first[0])) return false;
  const f = norm(stripExt(filename));
  return !f || norm(first[0]) === f || f.includes(norm(first[0])) || first.length === 2;
}

/** Exportación TXT de Holyrics: encabezado título/artista y luego bloques separados por línea en blanco. */
export function parseHolyricsTxt(text: string, filename: string): Song {
  const blocks = splitBlocks(text);
  if (!blocks.length) return buildSong(stripExt(filename), []);
  if (!looksLikeHeader(blocks[0], filename, blocks.length)) return buildSong(stripExt(filename), blocksWithLabels(blocks));
  const [title, author] = blocks[0];
  return buildSong(title, blocksWithLabels(blocks.slice(1)), author ? { author } : {});
}
