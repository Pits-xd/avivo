import type { Song } from '../types';
import { buildSong, splitBlocks, type RawBlock } from './common';
import { blocksWithLabels, detectLabel } from './plainTxt';

const str = (v: unknown) => (typeof v === 'string' ? v : v == null ? '' : String(v));

/** JSON de Holyrics (exportación o API). Es tolerante: acepta letra en texto, párrafos o slides. */
export function parseHolyricsJson(data: any): Song[] {
  const list: any[] = Array.isArray(data) ? data : Array.isArray(data?.songs) ? data.songs : Array.isArray(data?.data) ? data.data : [data];
  return list.filter(x => x && typeof x === 'object').map(one);
}

function one(x: any): Song {
  const title = str(x.title ?? x.name);
  const author = str(x.artist ?? x.author) || undefined;
  const key = str(x.key) || undefined;
  const lyr = x.lyrics ?? x.letra;
  const parts: any[] | undefined = lyr?.paragraphs ?? x.paragraphs ?? x.slides ?? lyr?.slides;
  let blocks: RawBlock[];
  if (Array.isArray(parts)) {
    // "order": "1,2,4,3,3" = números de párrafo en el orden en que se cantan.
    const order = str(x.order).split(',').map(n => parseInt(n, 10)).filter(n => n > 0);
    const byNum = new Map(parts.map((p, i) => [Number(p.number ?? i + 1), p]));
    const seq = order.length && order.every(n => byNum.has(n)) ? order.map(n => byNum.get(n)) : parts;
    blocks = seq.map(p => {
      const text = str(p.text ?? p.content ?? p.lyrics);
      const desc = str(p.description ?? p.slide_description ?? p.name);
      return { kind: desc ? detectLabel(desc)?.kind : undefined, lines: text.replace(/\r/g, '').split('\n') };
    });
  } else {
    const text = str(typeof lyr === 'string' ? lyr : lyr?.full_text ?? x.full_text ?? x.text);
    blocks = blocksWithLabels(splitBlocks(text));
  }
  return buildSong(title, blocks, { ...(author ? { author } : {}), ...(key ? { key } : {}) });
}
