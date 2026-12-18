// Arma una actualización OTA lista para subir: dist-ota/<build>/ con client/, server/start.mjs,
// ota.json (lista de archivos + SHA-256) y ota.json.sig (firma ed25519). NO sube nada a ningún lado.
// Uso: npm run build && npm run ota   (ver docs/ACTUALIZACIONES.md)
// La clave privada vive FUERA del repo: AVIVO_OTA_KEY o C:\Users\<usuario>\.avivo-release\ota-private.pem
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync, cpSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';
import { SHELL, buildManifest, listFiles, parseManifest, signText, verifyText } from '../electron/ota.ts';

const root = resolve(import.meta.dirname, '..');
const need = (p, why) => { if (!existsSync(p)) { console.error(`Falta ${p}: ${why}`); process.exit(1); } };

const keyPath = process.env.AVIVO_OTA_KEY || join(homedir(), '.avivo-release', 'ota-private.pem');
need(keyPath, 'no hay clave privada de publicación (AVIVO_OTA_KEY o ~/.avivo-release/ota-private.pem)');
need(join(root, 'dist/client/index.html'), 'corre primero `npm run build`');
need(join(root, 'dist/ota-server/start.mjs'), 'corre primero `npm run build`');
need(join(root, 'dist/ota-build.json'), 'corre primero `npm run build`');

const { build } = JSON.parse(readFileSync(join(root, 'dist/ota-build.json'), 'utf8'));
const { version } = JSON.parse(readFileSync(join(root, 'release.json'), 'utf8'));

const out = join(root, 'dist-ota', String(build));
rmSync(out, { recursive: true, force: true });
mkdirSync(join(out, 'server'), { recursive: true });
cpSync(join(root, 'dist/client'), join(out, 'client'), { recursive: true });
copyFileSync(join(root, 'dist/ota-server/start.mjs'), join(out, 'server/start.mjs'));
// Preload del bloqueador de anuncios (src/server/adblock.ts lo busca junto a start.mjs).
copyFileSync(join(root, 'dist/ota-server/adblock-preload.cjs'), join(out, 'server/adblock-preload.cjs'));

const files = listFiles(out);
const manifest = JSON.stringify(buildManifest(files, { build, version, shell: SHELL }));
const privatePem = readFileSync(keyPath, 'utf8');
const sig = signText(manifest, privatePem);

// Comprobación antes de dar por buena la salida: la firma debe verificar con la clave pública que lleva la app y el manifiesto debe ser válido.
const publicPem = readFileSync(join(root, 'electron/ota-public-key.pem'), 'utf8');
if (!verifyText(manifest, sig, publicPem)) { console.error('La clave privada NO corresponde a electron/ota-public-key.pem: las apps rechazarían esta actualización.'); process.exit(1); }
if (!parseManifest(manifest)) { console.error('ota.json inválido (faltan archivos obligatorios).'); process.exit(1); }

writeFileSync(join(out, 'ota.json'), manifest);
writeFileSync(join(out, 'ota.json.sig'), sig);
console.log(`OTA lista: build ${build} · versión ${version} · shell ${SHELL} · ${files.length} archivos\n→ ${out}`);
console.log('Sube TODO el contenido de esa carpeta a UPDATE_URL, y ota.json + ota.json.sig AL FINAL.');
