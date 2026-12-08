// Aplica el formato unificado a todo el banco y deja un informe. No publica nada.
//   node --import tsx scripts/banco-unificar.mjs <entrada.json> <salida.json>
import { readFileSync, writeFileSync } from 'node:fs';
import { tidySong, tidyLine } from '../src/shared/songTidy.ts';
const [inp, out] = process.argv.slice(2);
const bank = JSON.parse(readFileSync(inp, 'utf8'));
const sung = s => (s.order?.length ? s.order : s.sections.map(x => x.id)).map(id => s.sections.find(x => x.id === id)).filter(Boolean)
  .flatMap(x => x.lines.map(tidyLine)).filter(l => l && !/^[[(]?\s*(coro|refr[aã]o|ponte|pr[eé][- ]?coro|estrofe|verso|bis|final|\d\s*x|x\s*\d)\s*[:\])]?$/i.test(l)).join('\n');
let titles = 0, merged = 0, changedLines = 0, toChorus = 0, broken = [];
const songs = bank.songs.map(s => {
  const t = tidySong(s);
  if (t.title !== s.title) titles++;
  if (t.sections.length < s.sections.length) merged++;
  if (!s.sections.some(x => x.kind === 'chorus') && t.sections.some(x => x.kind === 'chorus')) toChorus++;
  changedLines += s.sections.flatMap(x => x.lines).filter(l => l !== tidyLine(l)).length;
  const norm = x => x.toLocaleLowerCase('pt-BR').replace(/[^\p{L}\p{N}\n ]/gu, '').replace(/ +/g, ' ');
  if (norm(sung(s)) !== norm(sung(t))) broken.push(s.title);
  return t;
});
writeFileSync(out, JSON.stringify({ ...bank, songs }, null, 1));
const sample = bank.songs.map((s, i) => [s.title, songs[i].title]).filter(([a, b]) => a !== b);
console.log(JSON.stringify({ total: songs.length, titles, merged, toChorus, changedLines, broken: broken.length, brokenEx: broken.slice(0, 5),
  sample: sample.filter((_, i) => i % Math.ceil(sample.length / 25) === 0).map(([a, b]) => `${a}  →  ${b}`) }, null, 1));
