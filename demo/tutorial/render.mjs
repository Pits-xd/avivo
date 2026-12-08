// Renderiza los capítulos armados (demo/tutorial/cap/NN) y deja demo/tutorial/final/NN.mp4 con el audio normalizado.
// Uso: node demo/tutorial/render.mjs 01,04,07
import { execFileSync, execSync } from 'node:child_process';
import { mkdirSync, existsSync } from 'node:fs';
import { resolve, join } from 'node:path';

const ROOT = resolve('demo/tutorial');
const OUT = join(ROOT, 'final'); mkdirSync(OUT, { recursive: true });
for (const id of (process.argv[2] || '').split(',').filter(Boolean)) {
  const dir = join(ROOT, 'cap', id);
  const raw = join(dir, 'render.mp4');
  const t0 = Date.now();
  execSync(`npx --yes hyperframes@0.10.23 render --output "${raw}"`, { cwd: dir, stdio: 'ignore' });
  if (!existsSync(raw)) { console.log(`${id}: falló el render`); continue; }
  execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', '-i', raw, '-c:v', 'copy',
    '-af', 'loudnorm=I=-16:TP=-1.5:LRA=11', '-ar', '48000', '-c:a', 'aac', '-b:a', '192k', join(OUT, `${id}.mp4`)]);
  console.log(`${id}: listo en ${Math.round((Date.now() - t0) / 1000)} s`);
}
