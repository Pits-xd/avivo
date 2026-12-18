// Publica el código de Avivo en el repositorio público (github.com/Pits-xd/avivo).
// El trabajo diario sigue en el repositorio privado (Pits-xd/avivo-privado). Este script toma lo que está en HEAD,
// quita lo que no puede ser público (letras con derechos, estudios internos, cartas a editoriales, notas de trabajo)
// y lo sube como un commit nuevo en la copia pública, que vive en ../avivo-publico.
//
// Uso: node scripts/publicar-codigo.mjs [--dry]   (--dry arma la copia y muestra los cambios sin subir)
import { execSync } from 'node:child_process';
import { appendFileSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';

const PUBLIC_REPO = 'https://github.com/Pits-xd/avivo.git';
/** Lo que nunca sale público. */
const EXCLUDE = [
  'resources/banco', // banco de letras: muchas tienen derechos de autor
  // Biblias con permiso escrito: el permiso es para usarlas en Avivo, no para publicar el texto.
  // Avivo las baja solo de /recursos/bibles/ (src/server/remoteBibles.ts).
  'resources/bibles/rvr1960.json',
  'resources/bibles/nvi-es.json',
  'resources/bibles/ntv.json',
  'resources/bibles/lbla.json',
  'resources/bibles/dhh.json',
  'resources/bibles/tla.json',
  'docs/holyrics-estudio',
  'reports',
  'research_notes',
  'docs/permisos', // cartas y formularios a editoriales
  'docs/pedidos-camilo.md',
  'docs/superpowers', // planes y diseños internos
  'docs/video-lanzamiento-guion.md',
  'docs/video-lanzamiento-notas.md',
  'design/logo/referencias.md',
  'CLAUDE.md',
  '.claude',
  'graphify-out',
];

const root = resolve(import.meta.dirname, '..');
const dest = resolve(root, '..', 'avivo-publico');
const dry = process.argv.includes('--dry');
const run = (cmd, cwd = dest) => execSync(cmd, { cwd, stdio: 'pipe', encoding: 'utf8' }).trim();

if (run('git status --porcelain --untracked-files=no', root)) console.log('Aviso: hay cambios sin commit; se publica solo lo que está en HEAD.');

if (!existsSync(join(dest, '.git'))) {
  mkdirSync(dest, { recursive: true });
  run('git init -b main');
  run(`git remote add origin ${PUBLIC_REPO}`);
  try { run('git fetch origin main'); run('git reset --soft origin/main'); } catch { /* repositorio público vacío */ }
}

// Vaciar la copia (menos .git) y extraer HEAD.
for (const name of readdirSync(dest)) if (name !== '.git') rmSync(join(dest, name), { recursive: true, force: true });
const tar = join(tmpdir(), 'avivo-publico.tar');
run(`git archive --format=tar -o "${tar}" HEAD`, root);
run(`tar -xf "${tar}"`);
rmSync(tar);
for (const p of EXCLUDE) rmSync(join(dest, p), { recursive: true, force: true });
appendFileSync(join(dest, '.gitignore'), `\n# No va en el repositorio público\n${EXCLUDE.map(p => `/${p}`).join('\n')}\n`);

const version = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')).version;
const sha = run('git rev-parse --short HEAD', root);
run('git add -A');
const changes = run('git status --short');
if (!changes) { console.log('Nada nuevo para publicar.'); process.exit(0); }
console.log(`${changes.split('\n').length} archivos cambian.`);
if (dry) { console.log(`(--dry: copia lista en ${dest}, no se sube)`); process.exit(0); }
// Autor con el correo "noreply" de GitHub de quien publica: el correo personal no queda público.
const { id, login } = JSON.parse(run('gh api user', root));
run(`git -c user.name="${login}" -c user.email="${id}+${login}@users.noreply.github.com" commit -q -m "Avivo ${version} (${sha})"`);
run('git push -u origin main');
console.log(`Publicado: Avivo ${version} en ${PUBLIC_REPO.replace(/\.git$/, '')}`);
