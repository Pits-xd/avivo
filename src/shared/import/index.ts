import type { Song } from '../types';
import { parseHolyricsJson } from './holyricsJson';
import { parseHolyricsTxt } from './holyricsTxt';
import { parseOpenLyrics } from './openlyrics';
import { parsePro6 } from './pro6';
import { organizeSong } from '../songStructure';
import { fixSongCase } from '../textCase';

export { parseHolyricsJson, parseHolyricsTxt, parseOpenLyrics, parsePro6 };
export { parsePlainTxt } from './plainTxt';

/** Elige el importador por extensión y contenido. Devuelve una o varias canciones. */
export function detectAndParse(filename: string, content: string): Song[] {
  // Lo que llega sin rótulos (todo "Estrofa N", como las letras de Holyrics) se organiza: Coro, Pre-coro, Estrofas.
  // Y todas con el mismo formato: ninguna línea toda en mayúsculas.
  return parseAny(filename, content).map(s => fixSongCase(s.sections.every(x => x.kind === 'verse') ? organizeSong(s) ?? s : s));
}

function parseAny(filename: string, content: string): Song[] {
  const ext = filename.toLowerCase().split('.').pop() ?? '';
  const text = content.replace(/^﻿/, '');
  if (ext === 'pro' || ext === 'pro7') throw new Error('ProPresenter 7 (.pro) todavía no se puede importar. Exporta como texto o .pro6.');
  if (ext === 'pro6' || text.includes('<RVPresentationDocument')) return [parsePro6(text)];
  if (ext === 'xml' || text.trimStart().startsWith('<')) {
    if (text.includes('<song') && text.includes('<lyrics')) return [parseOpenLyrics(text)];
    throw new Error(`Formato XML no reconocido: ${filename}`);
  }
  if (ext === 'json') return parseHolyricsJson(JSON.parse(text));
  return [parseHolyricsTxt(text, filename)];
}
