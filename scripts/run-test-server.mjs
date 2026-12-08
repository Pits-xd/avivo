// Servidor de prueba aparte (puerto 3100, datos en una carpeta temporal) para no tocar el Avivo instalado.
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
const dir = join(tmpdir(), 'avivo-prueba');
mkdirSync(dir, { recursive: true });
process.env.AVIVO_PORT ??= '3100';
process.env.AVIVO_DATA ??= dir;
process.env.AVIVO_LAN_NAME ??= 'avivo-prueba'; // no pisar el nombre del Avivo de verdad
await import('../dist/server/index.mjs');
