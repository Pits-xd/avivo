// Capítulo 1 (Abertura): reutiliza la apertura animada de la previa (previa/compositions/abertura.html)
// con la voz clara y la música más baja bajo la voz. Uso: node demo/tutorial/montar01.mjs → demo/tutorial/cap/01/
import { mkdirSync, copyFileSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve, join } from 'node:path';

const ROOT = resolve('demo/tutorial');
const dir = join(ROOT, 'cap', '01');
const T = 29;
mkdirSync(join(dir, 'assets'), { recursive: true }); mkdirSync(join(dir, 'compositions'), { recursive: true });
for (const f of ['package.json', 'hyperframes.json']) copyFileSync(join(ROOT, 'motion', f), join(dir, f));
writeFileSync(join(dir, 'meta.json'), JSON.stringify({ id: 'cap01', name: 'cap01', createdAt: '2026-12-08T18:00:00.000Z' }));
copyFileSync(join(ROOT, 'previa', 'compositions', 'abertura.html'), join(dir, 'compositions', 'abertura.html'));
for (const f of ['04-operador.mp4', '07-telao.mp4', 'avivo-mark.svg', 'brilho.mp3', 'clique.mp3', 'golpe.mp3', 'pop.mp3', 'subida.mp3', 'whoosh-grave.mp3', 'whoosh.mp3', 'musica-previa.mp3', 'logo-inj-blanco.png'])
  copyFileSync(join(ROOT, 'previa', 'assets', f), join(dir, 'assets', f));
copyFileSync(join(ROOT, 'voz-clara', '01.mp3'), join(dir, 'assets', 'voz.mp3'));

const src = readFileSync(join(ROOT, 'previa', 'index.html'), 'utf8').split('\n');
const out = [];
for (let i = 0; i < src.length; i++) {
  const l = src[i];
  if (/id="(musicas|biblia)"/.test(l)) { i++; continue; }          // escenas que no van (y su segunda línea)
  if (/id="(voz04|voz07|musica2)"/.test(l)) { if (/id="musica2"/.test(l)) i++; continue; }
  const st = /<audio id="fx\d+"[^>]*data-start="([\d.]+)"/.exec(l);
  if (st && Number(st[1]) > T - 0.4) continue;
  out.push(l);
}
let html = out.join('\n')
  .replace('data-composition-id="main" data-start="0" data-duration="112"', `data-composition-id="main" data-start="0" data-duration="${T}"`)
  .replace('src="assets/01.mp3" data-start="4.8" data-duration="23.2"', 'src="assets/voz.mp3" data-start="4.8" data-duration="23.4"')
  .replace(/(<audio id="musica1"[^>]*?)data-duration="88" data-fade-out="2"/, `$1data-duration="${T}" data-fade-out="0.8"`)
  // Bajo la voz la música queda en 0,1 (antes 0,2): la voz se entiende mejor.
  .replace(/\{"t":5,"v":0\.2\},\{"t":27\.9,"v":0\.2\}/, '{"t":5,"v":0.1},{"t":27.9,"v":0.1}');
writeFileSync(join(dir, 'index.html'), html);
console.log('01: listo', T, 's');
