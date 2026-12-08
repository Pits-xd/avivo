// Genera la voz del tutorial con ElevenLabs, un archivo por capítulo (salta los que ya existen: no gasta créditos dos veces).
// Uso: node demo/tutorial/voz.mjs [modelo] [capítulos, ej. 1,2] [--force]
// La clave sale de ELEVENLABS_API_KEY (variable de usuario). Nunca va en el repo.
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const KEY = process.env.ELEVENLABS_API_KEY;
if (!KEY) throw new Error('Falta ELEVENLABS_API_KEY');
const MODEL = process.argv[2] || 'eleven_v4';
const ONLY = (process.argv[3] || '').split(',').filter(Boolean).map(Number);
const FORCE = process.argv.includes('--force');
const VOICE = 'ec54d9BmuMSN4IinPrjv'; // Will - Friendly, Inviting and Supportive (pt-BR)
const OUT = resolve(here, 'voz');
mkdirSync(OUT, { recursive: true });

// Tono de cada capítulo: marcas de expresión al inicio (v3/v4 las interpretan, no las leen).
const MOOD = { 1: '[animado]', 8: '[empolgado]', 11: '[encantado]', 18: '[animado]', 21: '[caloroso]' };

const md = readFileSync(resolve(here, '../../docs/video-tutorial/narracao.md'), 'utf8').replace(/\r/g, '');
const chapters = md.split(/^## /m).slice(1).map(block => {
  const [head, ...rest] = block.split('\n');
  const n = Number(head.match(/^(\d+)/)?.[1]);
  const text = rest.filter(l => l.trim() && !l.startsWith('**Caixas') && !l.startsWith('---')).join(' ').replace(/\s+/g, ' ').trim();
  return { n, title: head.replace(/\s*\(.*\)$/, ''), text: `${MOOD[n] ?? '[descontraído]'} ${text}` };
});

const api = (path, init = {}) => fetch(`https://api.elevenlabs.io${path}`, { ...init, headers: { 'xi-api-key': KEY, 'content-type': 'application/json', ...init.headers } });
const used = async () => (await (await api('/v1/user/subscription')).json()).character_count;
const before = await used();

for (const c of chapters) {
  if (ONLY.length && !ONLY.includes(c.n)) continue;
  const id = String(c.n).padStart(2, '0');
  const mp3 = resolve(OUT, `${id}.mp3`);
  if (existsSync(mp3) && !FORCE) { console.log(`${id} ya existe`); continue; }
  const r = await api(`/v1/text-to-speech/${VOICE}/with-timestamps?output_format=mp3_44100_128`, {
    method: 'POST',
    body: JSON.stringify({ text: c.text, model_id: MODEL, voice_settings: { stability: 0.5, similarity_boost: 0.75 } }),
  });
  if (!r.ok) { console.log(`${id} ERROR ${r.status} ${await r.text()}`); break; }
  const j = await r.json();
  writeFileSync(mp3, Buffer.from(j.audio_base64, 'base64'));
  writeFileSync(resolve(OUT, `${id}.json`), JSON.stringify({ n: c.n, title: c.title, text: c.text, model: MODEL, alignment: j.alignment }, null, 1));
  const secs = j.alignment.character_end_times_seconds.at(-1);
  console.log(`${id} ${c.title}: ${c.text.length} letras, ${secs.toFixed(1)} s`);
}
console.log(`créditos usados ahora: ${(await used()) - before}`);
