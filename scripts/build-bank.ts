// Arma el banco central de letras desde una exportación de Holyrics (Música → Exportar → lote JSON).
// Uso:  npm run bank -- <Letras.json> [salida.json] [--name "Banco INJ"] [--prev banco-anterior.json]
// La salida es el archivo que se sube a Google Drive (ver BankBox en Herramientas).
// Los ids salen del id de Holyrics ("hl<id>"): al volver a publicar, cada canción reemplaza a la suya y no se duplica.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { parseHolyricsJson } from '../src/shared/import/holyricsJson';
import { buildBank, parseBank } from '../src/shared/bank';
import { organizeSong } from '../src/shared/songStructure';
import type { Song } from '../src/shared/types';

const args = process.argv.slice(2);
const flag = (k: string) => { const i = args.indexOf(k); if (i < 0) return undefined; const v = args[i + 1]; args.splice(i, 2); return v; };
const name = flag('--name') ?? 'Banco INJ';
const prevPath = flag('--prev');
const [input, output = 'banco-avivo.json'] = args;
if (!input) { console.error('Uso: npm run bank -- <Letras.json> [salida.json] [--name "Banco INJ"] [--prev banco-anterior.json]'); process.exit(1); }

const raw = JSON.parse(readFileSync(resolve(input), 'utf8').replace(/^﻿/, ''));
const list: any[] = Array.isArray(raw) ? raw : raw.songs ?? raw.data ?? [raw];
const parsed = parseHolyricsJson(list);

const seen = new Set<string>();
const songs: Song[] = [];
const empty: string[] = [];
parsed.forEach((s, i) => {
  const src = list[i]?.id;
  let id = src != null && /^[\w-]{1,60}$/.test(String(src)) ? `hl${src}` : s.id;
  while (seen.has(id)) id = `${id}x`;
  seen.add(id);
  if (!s.title.trim() || !s.sections.some(sec => sec.lines.some(l => l.trim()))) { empty.push(s.title || `#${i + 1}`); return; }
  // Coro, Pre-coro, Coro 2 y Estrofas numeradas según lo que se repite en el orden.
  const song = { ...s, id };
  songs.push(organizeSong(song) ?? song);
});
songs.sort((a, b) => a.title.localeCompare(b.title, 'pt', { numeric: true }));

const prev = prevPath && existsSync(prevPath) ? parseBank(JSON.parse(readFileSync(prevPath, 'utf8'))).version : 0;
const bank = buildBank(songs, name, prev, Date.now());
writeFileSync(resolve(output), JSON.stringify(bank));
console.log(`Banco "${name}" v${bank.version}: ${songs.length} letras → ${resolve(output)}`);
if (empty.length) console.log(`Sin letra (no entraron): ${empty.length} → ${empty.slice(0, 10).join(' · ')}${empty.length > 10 ? '…' : ''}`);
