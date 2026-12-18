// Publica la última actualización armada con `npm run ota` en Cloudflare (avivo.igrejadonomedejesus.com/ota).
// Copia dist-ota/<build>/ a dist-site/ota/ dejando ota.json y su firma listos, y hace `wrangler deploy`.
// Requiere haber hecho `npx wrangler login` una vez con la cuenta de la iglesia.
import { cpSync, existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { execSync } from 'node:child_process';

const root = process.cwd();
const otaRoot = join(root, 'dist-ota');
if (!existsSync(otaRoot)) throw new Error('Primero: npm run build && npm run ota');
const builds = readdirSync(otaRoot).filter(d => /^\d+$/.test(d)).sort((a, b) => Number(b) - Number(a));
if (!builds.length) throw new Error('No hay builds en dist-ota/');
const build = builds[0];
const site = join(root, 'dist-site');
rmSync(site, { recursive: true, force: true });
mkdirSync(join(site, 'ota'), { recursive: true });
cpSync(join(otaRoot, build), join(site, 'ota'), { recursive: true });
// Página de presentación de Avivo en la raíz del dominio (web/updates/site) y el logo.
// video/ queda fuera: es solo para la vista previa local (Cloudflare no acepta archivos de más de 25 MiB).
cpSync(join(root, 'web', 'updates', 'site'), site, { recursive: true, filter: src => !/[\\/]site[\\/]video([\\/]|$)/.test(src) });
cpSync(join(root, 'public', 'avivo-mark.svg'), join(site, 'avivo-mark.svg'));
// Contagem de asistencia por internet (/contagem?s=<sala>): página propia, sin el PC de la iglesia.
execSync('node scripts/build-contagem.mjs', { cwd: root, stdio: 'inherit' });
cpSync(join(root, 'dist-contagem'), join(site, 'contagem'), { recursive: true });
// Cloudflare mete su script de estadísticas en el HTML que pide un navegador (Electron lo es) y eso rompe
// la verificación sha de la actualización. "no-transform" le dice que entregue los archivos tal cual.
writeFileSync(join(site, '_headers'), ['/ota/*', '  Cache-Control: no-cache, no-transform', ''].join(String.fromCharCode(10)));
console.log(`Publicando build ${build}…`);
if (process.argv.includes('--dry')) { console.log('(--dry: no se publica)'); process.exit(0); }
execSync('npx wrangler deploy', { cwd: join(root, 'web', 'updates'), stdio: 'inherit' });
console.log('Listo: https://avivo.igrejadonomedejesus.com/ota/ota.json');
