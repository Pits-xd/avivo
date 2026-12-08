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
    loaded = true;
  }
  // App de escritorio: el operador abre maximizado (llega por la actualización automática, sin instalador nuevo).
  void maximizeOperatorOnOpen();
  return createServer(opts);
}
