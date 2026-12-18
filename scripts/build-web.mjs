// Arma la versión web (sin servidor) en dist/web/ y, con --portal <carpeta>, la copia ahí.
//   npm run web                                   -> dist/web/
//   npm run web -- --portal "../../Site Igreja/area/public/avivo"
// Pasos: front con Vite (vite.web.config.ts), service worker con esbuild,
// Biblias incluidas + su índice, y la lista de archivos para guardar sin internet.
import { build as vite } from 'vite';
import { build as esbuild } from 'esbuild';
import { cpSync, existsSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join, relative, resolve } from 'node:path';

const OUT = 'dist/web';
await vite({ configFile: 'vite.web.config.ts', mode: 'web' });

// Biblias incluidas: solo las de dominio público o licencia abierta + índice sin el texto.
// Las que tienen permiso escrito ("Usada con permiso": RVR1960, NVI, NTV, LBLA, DHH, TLA) son para Avivo
// instalado; la versión web es pública, así que quedan fuera hasta que Camilo confirme que el permiso la cubre.
mkdirSync(join(OUT, 'bibles'), { recursive: true });
const index = [];
// Las de licencia abierta (CC) también dicen "usado con permiso": esas sí van.
const withPermission = b => { const l = String(b.license ?? ''); return !/\bCC\b|dominio p|domínio p|public domain/i.test(l) && /con permiso|com permiss[aã]o|used by permission/i.test(l); };
for (const f of readdirSync('resources/bibles').filter(f => f.endsWith('.json')).sort()) {
  const b = JSON.parse(readFileSync(join('resources/bibles', f), 'utf8'));
  if (withPermission(b)) continue;
  const id = f.slice(0, -5);
  index.push({ id, abbr: b.abbr, name: b.name, lang: b.lang, license: b.license });
  writeFileSync(join(OUT, 'bibles', f), JSON.stringify({ ...b, id }));
}
writeFileSync(join(OUT, 'bibles/index.json'), JSON.stringify(index));

// Modelos de voz (Lectura por voz): se guardan sin internet la primera vez que se usan.
// Cloudflare no acepta archivos de más de 25 MiB: se parten en pedazos de 20 MiB
// (pt.tar.gz.0, .1…) con un índice pt.tar.gz.parts.json; el service worker los vuelve a juntar.
const PART = 20 * 1024 * 1024;
if (existsSync('resources/voice')) {
  mkdirSync(join(OUT, 'voice'), { recursive: true });
  for (const f of readdirSync('resources/voice').filter(f => f.endsWith('.tar.gz'))) {
    const buf = readFileSync(join('resources/voice', f));
    const parts = Math.ceil(buf.length / PART);
    for (let i = 0; i < parts; i++) writeFileSync(join(OUT, 'voice', `${f}.${i}`), buf.subarray(i * PART, (i + 1) * PART));
    writeFileSync(join(OUT, 'voice', `${f}.parts.json`), JSON.stringify({ parts, size: buf.length }));
  }
}

// Archivos que el service worker guarda al instalarse (las Biblias no: se guardan al abrirlas).
const walk = d => readdirSync(d).flatMap(f => statSync(join(d, f)).isDirectory() ? walk(join(d, f)) : [join(d, f)]);
const files = walk(OUT).map(f => relative(OUT, f).split('\\').join('/'))
  .filter(f => f !== 'index.html' && !f.startsWith('voice/') && !(f.startsWith('bibles/') && f !== 'bibles/index.json'));
const version = createHash('sha256').update(files.map(f => f + statSync(join(OUT, f)).size).join('|') + readFileSync(join(OUT, 'index.html'))).digest('hex').slice(0, 12);

await esbuild({
  entryPoints: ['src/client/web/sw.ts'], outfile: join(OUT, 'sw.js'), bundle: true, format: 'iife', target: 'es2020', minify: true,
  banner: { js: `self.__AVIVO_FILES=${JSON.stringify(files)};self.__AVIVO_VERSION=${JSON.stringify(version)};self.__AVIVO_RELEASE=${JSON.stringify(JSON.parse(readFileSync('release.json', 'utf8')).version)};` },
  logLevel: 'warning',
});
console.log(`dist/web listo: ${files.length} archivos, ${index.length} Biblias, versión ${version}`);

const i = process.argv.indexOf('--portal');
if (i > 0) {
  const dest = resolve(process.argv[i + 1]);
  if (!existsSync(resolve(dest, '..'))) throw new Error(`No existe la carpeta del portal: ${resolve(dest, '..')}`);
  rmSync(dest, { recursive: true, force: true });
  cpSync(OUT, dest, { recursive: true });
  console.log(`Copiado a ${dest}`);
}
