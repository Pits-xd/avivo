// Efectos (whoosh, pop, golpe) y música de fondo del tutorial, hechos con ElevenLabs.
// Uso: node demo/tutorial/sonido.mjs [sfx|musica|todo] [--force]
// La clave sale solo de la variable ELEVENLABS_API_KEY. Salta lo que ya existe y dice cuántos créditos gastó.
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const KEY = process.env.ELEVENLABS_API_KEY;
if (!KEY) { console.error('Falta ELEVENLABS_API_KEY'); process.exit(1); }
const OUT = resolve('demo/tutorial/sonido'); mkdirSync(OUT, { recursive: true });
const what = process.argv[2] ?? 'todo';
const FORCE = process.argv.includes('--force');
const H = { 'xi-api-key': KEY, 'content-type': 'application/json' };

const SFX = [
  ['whoosh', 'fast clean airy whoosh transition, modern motion graphics', 1.0],
  ['whoosh-grave', 'deep cinematic swoosh, short and smooth, low air movement', 1.4],
  ['pop', 'soft rounded bubbly UI pop, short, friendly', 0.5],
  ['clique', 'small cardboard paper tap, stop motion frame click, dry', 0.5],
  ['golpe', 'punchy warm low impact hit with a short bright shimmer tail, logo reveal', 2.0],
  ['subida', 'short airy riser building up into a hit, bright', 2.0],
  ['brilho', 'gentle magical sparkle shimmer, bright and short', 1.2],
];
const MUSICA = {
  file: 'musica-previa.mp3',
  ms: 110000,
  prompt: 'Joyful, warm and modern instrumental pop for a product tutorial. Bright acoustic guitar strums, soft piano, hand claps, light punchy drums and a round bass. Hopeful and fresh, 112 BPM. Energetic 25-second intro with a clear drop, then a steady, lighter groove that sits under a voice narration. No vocals.',
};

async function credits() {
  const r = await fetch('https://api.elevenlabs.io/v1/user/subscription', { headers: H });
  const j = await r.json(); return { used: j.character_count, limit: j.character_limit };
}
async function save(url, body, file) {
  const r = await fetch(url, { method: 'POST', headers: H, body: JSON.stringify(body) });
  if (!r.ok) { console.log('  error', r.status, (await r.text()).slice(0, 300)); return false; }
  writeFileSync(file, Buffer.from(await r.arrayBuffer())); return true;
}

const c0 = await credits();
console.log(`créditos usados antes: ${c0.used} / ${c0.limit}`);
if (what === 'sfx' || what === 'todo') {
  for (const [name, text, dur] of SFX) {
    const f = `${OUT}/${name}.mp3`;
    if (existsSync(f) && !FORCE) { console.log('ya existe', name); continue; }
    const ok = await save('https://api.elevenlabs.io/v1/sound-generation', { text, duration_seconds: dur, prompt_influence: 0.6 }, f);
    console.log(ok ? `ok ${name}` : `falló ${name}`);
  }
}
if (what === 'musica' || what === 'todo') {
  const f = `${OUT}/${MUSICA.file}`;
  if (existsSync(f) && !FORCE) console.log('ya existe la música');
  else {
    const ok = await save('https://api.elevenlabs.io/v1/music', { prompt: MUSICA.prompt, music_length_ms: MUSICA.ms, force_instrumental: true }, f);
    console.log(ok ? 'ok música' : 'falló música');
  }
}
const c1 = await credits();
console.log(`créditos gastados: ${c1.used - c0.used} (quedan ${c1.limit - c1.used})`);
