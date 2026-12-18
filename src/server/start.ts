// Punto de entrada común para navegador y Electron: carga los módulos de rutas y arranca.
import { createServer, registerRoutes, type ServerOptions } from './server';
import { importRoutes } from './routes/importRoutes';
import { bibleRoutes } from './routes/bibleRoutes';
import { mediaRoutes } from './routes/mediaRoutes';
import { bankRoutes } from './bank';
import { backupRoutes } from './routes/backupRoutes';
import { fontRoutes } from './fonts';
import { presentationRoutes } from './routes/presentationRoutes';
import { webLyricsRoutes } from './webLyrics';
import { maximizeOperatorOnOpen, desktopWindowRoutes } from './desktopWindow';
import { ndiOutputRoutes } from './ndiOutputs';
import { adblockRoutes } from './adblock';
import { attendanceRoutes } from './attendance';
import { displayRoutes } from './displays';

let loaded = false;
export async function startAvivo(opts: ServerOptions) {
  if (!loaded) {
    registerRoutes(importRoutes);
    registerRoutes(bibleRoutes);
    registerRoutes(mediaRoutes);
    registerRoutes(bankRoutes);
    registerRoutes(backupRoutes);
    registerRoutes(fontRoutes);
    registerRoutes(presentationRoutes);
    registerRoutes(webLyricsRoutes);
    registerRoutes(ndiOutputRoutes);
    registerRoutes(desktopWindowRoutes);
    registerRoutes(adblockRoutes);
    registerRoutes(attendanceRoutes);
    registerRoutes(displayRoutes);
    loaded = true;
  }
  // App de escritorio: el operador abre maximizado (llega por la actualización automática, sin instalador nuevo).
  void maximizeOperatorOnOpen();
  // Asistencia por internet: la sala vive en el mismo dominio de las actualizaciones (AVIVO_ATT_CLOUD=0 la apaga).
  const attCloud = opts.attCloud ?? (process.env.AVIVO_ATT_CLOUD === '0' ? '' : process.env.AVIVO_ATT_CLOUD || 'https://avivo.igrejadonomedejesus.com');
  // Portal de la Secretaría (AVIVO_PORTAL_URL lo cambia, p. ej. un portal de prueba).
  const portalUrl = opts.portalUrl ?? process.env.AVIVO_PORTAL_URL ?? undefined;
  return createServer({ ...opts, attCloud, portalUrl });
}
