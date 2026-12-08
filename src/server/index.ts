// Arranque en modo navegador: `npm start` (o `npm run dev`).
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { startAvivo } from './start';

const root = resolve(process.env.AVIVO_DATA ?? 'data');
// AVIVO_PORT (no PORT): algunas herramientas ponen PORT para el servidor de Vite.
const port = Number(process.env.AVIVO_PORT ?? 3000);
let version: string | undefined;
try { version = JSON.parse(readFileSync(resolve('package.json'), 'utf8')).version; } catch { /* sin package.json: queda npm_package_version */ }
const srv = await startAvivo({ root, port, staticDir: resolve('dist/client'), resourcesDir: resolve('resources'), version });
console.log(`\n  Avivo listo`);
console.log(`  Operador:   http://localhost:${srv.port}/operador`);
console.log(`  Proyector:  ${srv.lanUrl}/proyector`);
console.log(`  Escenario:  ${srv.lanUrl}/escenario`);
console.log(`  OBS:        ${srv.lanUrl}/obs`);
console.log(`  Links:      ${srv.lanUrl}/l/proyeccion · /l/texto · /l/imagenes · /l/videos`);
console.log(`  Remoto:     ${srv.lanUrl}/remoto   (PIN ${srv.pin})\n`);
