// Ajustes de la ventana de la app de escritorio que viajan con la actualización automática (OTA): el servidor corre
// dentro del proceso principal de Electron, así que puede tocar las ventanas sin cambiar el instalador.
// En el navegador (npm start) no hace nada.

import type { RouteModule } from './server';

let done = false;

/** El operador abre siempre maximizado (la primera vez que aparece en cada arranque). */
export async function maximizeOperatorOnOpen() {
  if (done || !process.versions?.electron) return;
  done = true;
  // Igual que en webLyrics.ts: require existe en la app (CJS del instalador o el banner de la build OTA).
  let electron: typeof import('electron') | null = null;
  try { electron = typeof require === 'function' ? require('electron') : null; } catch { return; }
  if (!electron) return;
  const { app, BrowserWindow } = electron;
  if (!app || !BrowserWindow) return;
  const isOperator = (w: Electron.BrowserWindow) => !w.isDestroyed() && /\/operador(\?|$)/.test(w.webContents.getURL());
  const fit = (w: Electron.BrowserWindow) => { if (isOperator(w) && !w.isMaximized() && !w.isFullScreen()) w.maximize(); };
  // Proyector, palco, OBS y transmisión en SU pantalla (pantalla completa) no van en la barra de tareas: ahí solo el
  // operador (como Holyrics). Pero si se abren EN VENTANA sí van: si no, al hacer clic en otro programa la ventana queda
  // detrás y no hay cómo volver a ella (ni con Alt+Tab).
  const isOutput = (w: Electron.BrowserWindow) => !w.isDestroyed() && /\/(proyector|escenario|obs|livestream)(\?|$)/.test(w.webContents.getURL());
  const hideFromTaskbar = (w: Electron.BrowserWindow) => {
    try {
      if (!isOutput(w)) return;
      const own = w.isFullScreen() || w.isKiosk();
      w.setSkipTaskbar(own);
      // En su propia pantalla (no la del operador) queda siempre encima: un clic en otro programa no la tapa.
      const other = electron!.screen.getDisplayMatching(w.getBounds()).id !== electron!.screen.getPrimaryDisplay().id;
      if (own && other && !w.isAlwaysOnTop()) w.setAlwaysOnTop(true, 'screen-saver');
    } catch { /* ventana cerrada */ }
  };
  const watch = (w: Electron.BrowserWindow) => {
    // La URL se conoce al empezar a cargar; se maximiza una sola vez (después el usuario la acomoda como quiera).
    let first = true;
    w.webContents.on('did-navigate', () => { hideFromTaskbar(w); if (first && isOperator(w)) { first = false; fit(w); } });
    w.on('show', () => hideFromTaskbar(w));
    // Proyector oculto (cerrar solo lo oculta; en automático se oculta sin nada al aire): las salidas tienen
    // backgroundThrottling apagado, así que seguían dibujando el fondo animado y el video para nadie. Oculta, la
    // página queda como cualquier pestaña en segundo plano (no dibuja); al mostrarse vuelve a dibujar sin pausas.
    w.on('hide', () => { try { if (isOutput(w)) w.webContents.setBackgroundThrottling(true); } catch { /* cerrada */ } });
    w.on('show', () => { try { if (isOutput(w)) { w.webContents.setBackgroundThrottling(false); w.webContents.invalidate(); } } catch { /* cerrada */ } });
    w.on('enter-full-screen', () => hideFromTaskbar(w));
    w.on('leave-full-screen', () => hideFromTaskbar(w));
    w.once('show', () => fit(w));
  };
  for (const w of BrowserWindow.getAllWindows()) { watch(w); fit(w); hideFromTaskbar(w); }
  app.on('browser-window-created', (_e, w) => watch(w));
}

const extra = new Map<string, Electron.BrowserWindow>();
/** Abre (o trae al frente) una ventana de la app con una página de Avivo, ej. el Multiview. Solo desde esta compu. */
export const desktopWindowRoutes: RouteModule = (app, { opts }) => {
  app.post('/api/desktop/window', (q, res) => {
    const path = String(q.body?.path ?? '');
    if (!/^\/(multiview|l\/[a-z0-9-]+)$/.test(path) || !process.versions?.electron) { res.json({ ok: false }); return; }
    let e: typeof import('electron') | null = null;
    try { e = typeof require === 'function' ? require('electron') : null; } catch { /* sin electron */ }
    if (!e) { res.json({ ok: false }); return; }
    const old = extra.get(path);
    if (old && !old.isDestroyed()) { old.show(); old.focus(); res.json({ ok: true }); return; }
    const w = new e.BrowserWindow({ title: `${String(q.body?.title ?? 'Avivo')} · Avivo`, width: 1280, height: 760, backgroundColor: '#000000', autoHideMenuBar: true, webPreferences: { backgroundThrottling: false } });
    w.setMenuBarVisibility(false);
    w.loadURL(`http://localhost:${opts.port}${path}`);
    extra.set(path, w);
    w.on('closed', () => extra.delete(path));
    res.json({ ok: true });
  });
};
