// Empaqueta servidor (ESM) y Electron main/preload (CJS) con esbuild.
import { build } from 'esbuild';
import { copyFileSync, mkdirSync, writeFileSync } from 'node:fs';
const common = { bundle: true, platform: 'node', target: 'node20', sourcemap: true, logLevel: 'info' };
// El bloqueador de anuncios busca su preload con require.resolve (no existe en el servidor OTA autocontenido):
// se reemplaza por la ruta que deja src/server/adblock.ts, y el preload se copia junto al servidor.
const adblockPreload = { name: 'adblock-preload', setup(b) {
  b.onResolve({ filter: /preload_path(\.js)?$/ }, a => (/adblocker-electron/.test(a.importer) ? { path: 'adblock-preload-path', namespace: 'avivo' } : undefined));
  b.onLoad({ filter: /.*/, namespace: 'avivo' }, () => ({ contents: 'exports.PRELOAD_PATH = globalThis.__avivoAdblockPreload || "";', loader: 'js' }));
} };
await build({ ...common, entryPoints: ['src/server/index.ts'], outfile: 'dist/server/index.mjs', format: 'esm',
  packages: 'external' });
await build({ ...common, entryPoints: ['electron/main.ts'], outfile: 'dist/electron/main.cjs', format: 'cjs',
  external: ['electron'], packages: 'external' }).catch(() => console.warn('electron/main.ts aún no existe'));
await build({ ...common, entryPoints: ['electron/preload.ts'], outfile: 'dist/electron/preload.cjs', format: 'cjs',
  external: ['electron'] }).catch(() => console.warn('electron/preload.ts aún no existe'));
await build({ ...common, entryPoints: ['electron/ndiPreload.ts'], outfile: 'dist/electron/ndiPreload.cjs', format: 'cjs',
  external: ['electron'] });

// --- Auto-actualización (OTA) ---
// Servidor AUTOCONTENIDO (todas las dependencias JS dentro) para correr desde cualquier carpeta
// (userData/ota/<build>/server/start.mjs). Solo quedan fuera los opcionales nativos de ws, que
// ws intenta cargar dentro de un try/catch. grandiose (NDI) solo lo usa electron/ndi.ts, no el servidor.
await build({ ...common, sourcemap: false, minify: false, entryPoints: ['src/server/start.ts'], outfile: 'dist/ota-server/start.mjs',
  format: 'esm', external: ['bufferutil', 'utf-8-validate', 'electron'], plugins: [adblockPreload],
  // Las dependencias CJS empaquetadas (express, ws…) llaman a require() de módulos de Node.
  banner: { js: "import { createRequire as __avivoCreateRequire } from 'node:module';\nconst require = __avivoCreateRequire(import.meta.url);" } });
// Clave pública con la que la app verifica ota.json (va dentro del instalador, junto a main.cjs).
copyFileSync('node_modules/@ghostery/adblocker-electron-preload/dist/index.cjs', 'dist/ota-server/adblock-preload.cjs');
copyFileSync('node_modules/@ghostery/adblocker-electron-preload/dist/index.cjs', 'dist/server/adblock-preload.cjs');
mkdirSync('dist/electron', { recursive: true });
copyFileSync('electron/ota-public-key.pem', 'dist/electron/ota-public-key.pem');
// Número de build de ESTE armado: el instalador lo usa como "build incluida" y scripts/ota-publish.mjs
// publica con el mismo número (así una app recién instalada no baja lo que ya trae).
writeFileSync('dist/ota-build.json', JSON.stringify({ build: Date.now() }));
