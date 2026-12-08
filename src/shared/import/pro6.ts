import type { Song } from '../types';
import { buildSong, type RawBlock } from './common';
import { attr } from './xml';
import { detectLabel } from './plainTxt';

const b64 = (s: string) => {
  const bin = atob(s.replace(/\s+/g, ''));
  return new TextDecoder().decode(Uint8Array.from(bin, c => c.charCodeAt(0)));
};
const CP1252: Record<number, string> = { 0x80: '€', 0x91: '‘', 0x92: '’', 0x93: '“', 0x94: '”', 0x96: '–', 0x97: '—', 0x85: '…' };

/** RTF mínimo → texto plano (\par, \line, \'xx, \uN?, grupos de tabla ignorados). */
export function rtfToText(rtf: string): string {
  let s = rtf;
  // Quitar grupos de destino que no son texto ({\fonttbl ...}, {\colortbl ...}, {\*\...}).
  for (let i = 0; i < 5; i++) s = s.replace(/\{\\(?:fonttbl|colortbl|stylesheet|info|\*)[^{}]*(?:\{[^{}]*\}[^{}]*)*\}/g, '');
  s = s
    .replace(/\\u(-?\d+)\??/g, (_m, n) => String.fromCharCode((+n + 65536) % 65536))
    .replace(/\\'([0-9a-f]{2})/gi, (_m, h) => { const c = parseInt(h, 16); return CP1252[c] ?? String.fromCharCode(c); })
    .replace(/\\(par|line)\b ?/g, '\n')
    .replace(/\\tab\b ?/g, ' ')
    .replace(/\\[a-z]+-?\d* ?/gi, '')
    .replace(/\\([{}\\])/g, '$1')
    .replace(/[{}]/g, '');
  return s.split('\n').map(l => l.trim()).filter(Boolean).join('\n');
}

/** ProPresenter 6 (.pro6, XML). Un grupo = una sección; el nombre del grupo da el tipo. */
export function parsePro6(xml: string): Song {
  const head = xml.match(/<RVPresentationDocument\b[^>]*>/)?.[0] ?? '';
  const title = attr(head, 'CCLISongTitle') || attr(head, 'CCLIDisplayTitle') || '';
  const author = attr(head, 'CCLIAuthor') || attr(head, 'CCLIArtistCredits') || undefined;
  const blocks: RawBlock[] = [];
  for (const g of xml.matchAll(/<RVSlideGrouping\b([^>]*)>([\s\S]*?)<\/RVSlideGrouping>/g)) {
    const kind = detectLabel(attr(g[1], 'name') ?? '')?.kind;
    const texts: string[] = [];
    for (const sl of g[2].matchAll(/<RVDisplaySlide\b[\s\S]*?<\/RVDisplaySlide>/g)) {
      const plain = sl[0].match(/rvXMLIvarName="PlainText"[^>]*>([^<]+)</)?.[1];
      const rtfData = sl[0].match(/RTFData="([^"]+)"/)?.[1] ?? sl[0].match(/rvXMLIvarName="RTFData"[^>]*>([^<]+)</)?.[1];
      const t = plain ? b64(plain) : rtfData ? rtfToText(b64(rtfData)) : '';
      if (t.trim()) texts.push(t.replace(/\r/g, ''));
    }
    if (texts.length) blocks.push({ kind, lines: texts.join('\n').split('\n') });
  }
  return buildSong(title, blocks, author ? { author } : {});
}
