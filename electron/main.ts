// App de escritorio: arranca el servidor de Avivo dentro de Electron y abre las ventanas en cada pantalla.
import { app, BrowserWindow, dialog, ipcMain, Menu, net, screen, shell } from 'electron';
import { readFileSync, writeFileSync, mkdirSync, appendFileSync, existsSync, createReadStream, rmSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { startAvivo } from '../src/server/start';
import { APP_NAME } from '../src/shared/brand';
import { SHELL, installBuild, isComplete, parseManifest, pickActive, prune, verifyText } from './ota';
import { FADE_MS, HIDE_DELAY_MS, onAirKey, projectorAction } from '../src/shared/projectorWindow';
import { hasOnAir } from '../src/shared/screen';
import type { LiveState } from '../src/shared/types';
import { NDI_DEFAULTS, allStatus, ndiAvailable, startNdi, stopAllNdi, stopNdi, type NdiConfig, type NdiKind } from './ndi';
import { networkInterfaces } from 'node:os';

// Antes se llamaba "Luz INJ": si esa carpeta existe, se sigue usando para no perder canciones ni cultos.
const OLD_USER_DATA = join(app.getPath('appData'), 'Luz INJ');
if (existsSync(OLD_USER_DATA)) app.setPath('userData', OLD_USER_DATA);

/** Registro simple en userData/avivo.log para diagnosticar problemas en la compu del culto. */
function log(...a: unknown[]) {
  const line = `[${new Date().toISOString()}] ${a.map(x => (x instanceof Error ? x.stack : typeof x === 'string' ? x : JSON.stringify(x))).join(' ')}\n`;
  try { appendFileSync(join(app.getPath('userData'), 'avivo.log'), line); } catch { /* sin disco */ }
  console.log(line.trimEnd());
}
process.on('uncaughtException', e => log('uncaught', e));
process.on('unhandledRejection', e => log('unhandled', e));

type OutKind = 'proyector' | 'escenario' | 'obs';
let port = 3000;
let operator: BrowserWindow | null = null;
const outputs = new Map<OutKind, BrowserWindow>();
// Idioma de la interfaz (pt por defecto, o es). Lo manda el operador (preload setLang) y se recuerda en userData/idioma.txt
// para que el menú nativo salga bien desde el primer arranque. El menú se reconstruye al cambiarlo.
const langFile = () => join(app.getPath('userData'), 'idioma.txt');
let uiLang: 'pt' | 'es' = 'pt';
const tr = (ptText: string, esText: string) => (uiLang === 'es' ? esText : ptText);
const prefsFile = () => join(app.getPath('userData'), 'ventanas.json');
const readPrefs = (): Partial<Record<OutKind, number | null>> => { try { return JSON.parse(readFileSync(prefsFile(), 'utf8')); } catch { return {}; } };
const savePref = (k: OutKind, v: number | null | undefined) => {
  const p = readPrefs();
  if (v === undefined) delete p[k]; else p[k] = v;
  writeFileSync(prefsFile(), JSON.stringify(p));
};

// --- Ventana del proyector: aparece al haber algo al aire y se oculta sola (lógica pura en src/shared/projectorWindow.ts) ---
// Sin nada presentado la ventana desaparece y se ve el escritorio, como Holyrics. Cerrarla (X, Alt+F4) solo la oculta:
// la próxima vez que algo vaya al aire vuelve sola. Con el ajuste automático apagado la ventana queda como la dejó
// el usuario (visible) y se vuelve a mostrar desde Ventanas → Projetor. Solo el proyector principal (Tela 2 / escenario: nota pendiente).
const projFile = () => join(app.getPath('userData'), 'proyector.json');
let projAuto = (() => { try { return JSON.parse(readFileSync(join(app.getPath('userData'), 'proyector.json'), 'utf8')).auto !== false; } catch { return true; } })();
let liveOnAir = false;
let liveKey = '';
let hideTimer: NodeJS.Timeout | null = null;
let quitting = false;
/** Ventanas que sí se cierran de verdad (menú "Cerrar", cambiar de pantalla); las demás solo se ocultan. */
const forceClose = new WeakSet<BrowserWindow>();

/**
 * Pantalla donde va el proyector: la que se eligió la última vez si sigue conectada; si no, la primera que no sea
 * la principal (el proyector o el segundo monitor). null = no hay a dónde (un solo monitor y nunca se eligió ventana).
 */
function projectorTarget(): { id: number | null } | null {
  const d = screen.getAllDisplays();
  const saved = readPrefs().proyector;
  if (saved === null) return { id: null };
  if (saved !== undefined && d.some(x => x.id === saved)) return { id: saved };
  const other = d.find(x => x.id !== screen.getPrimaryDisplay().id);
  return other ? { id: other.id } : null;
}

/** Muestra el proyector por encima de todo (Claude, navegador, etc.) sin quitarle el foco al operador. */
const ownScreen = new WeakSet<BrowserWindow>();
const fades = new WeakMap<BrowserWindow, NodeJS.Timeout>();
/**
 * Fundido de la ventana entera con su opacidad (como Holyrics): al presentar aparece encima del escritorio y al terminar
 * se desvanece hacia el escritorio, sin pasar por negro. La página no hace su propio fundido (va con ?win=1).
 */
function fadeWindow(w: BrowserWindow, to: number, done?: () => void) {
  const prev = fades.get(w);
  if (prev) { clearInterval(prev); fades.delete(w); }
  const from = w.getOpacity();
  const t0 = Date.now();
  const tick = setInterval(() => {
    if (w.isDestroyed()) { clearInterval(tick); fades.delete(w); return; }
    const k = Math.min(1, (Date.now() - t0) / FADE_MS);
    const e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2; // suave al empezar y al terminar
    w.setOpacity(from + (to - from) * e);
    if (k >= 1) { clearInterval(tick); fades.delete(w); done?.(); }
  }, 16);
  fades.set(w, tick);
}
function raiseProjector(w: BrowserWindow) {
  if (ownScreen.has(w)) w.setAlwaysOnTop(true, 'screen-saver');
  if (!w.isVisible()) {
    w.setOpacity(0);
    w.showInactive();
    w.moveTop();
    // Un instante para que la página dibuje lo nuevo antes de aparecer.
    setTimeout(() => { if (!w.isDestroyed()) fadeWindow(w, 1); }, 80);
    return;
  }
  w.moveTop();
  if (w.getOpacity() < 1) fadeWindow(w, 1);
}
/** Quita la proyección: la ventana se desvanece hacia el escritorio y se oculta (como Holyrics). */
function fadeOutProjector(w: BrowserWindow) {
  fadeWindow(w, 0, () => { if (!liveOnAir && projAuto && !w.isDestroyed()) w.hide(); else if (!w.isDestroyed()) fadeWindow(w, 1); });
}

function syncProjector(reshow = false) {
  let w = outputs.get('proyector');
  // Si la ventana no existe (se conectó el proyector con Avivo abierto, o nunca se abrió) y algo va al aire, se crea sola
  // en la segunda pantalla. Con un solo monitor no se crea (taparía al operador): queda Telas → Projetor.
  if ((!w || w.isDestroyed()) && projAuto && liveOnAir) {
    const t = projectorTarget();
    if (t) { openOutput('proyector', t.id); w = outputs.get('proyector'); }
    return; // la ventana nueva se muestra sola al estar pintada (ready-to-show)
  }
  if (!w || w.isDestroyed()) return;
  if (hideTimer) { clearTimeout(hideTimer); hideTimer = null; }
  const visible = w.isVisible();
  // Algo nuevo al aire y la ventana oculta (la cerraron): vuelve aunque ya hubiera algo.
  const act = reshow && projAuto && liveOnAir && !visible ? 'show' : projectorAction({ auto: projAuto, onAir: liveOnAir, visible });
  // showInactive: no le quita el foco al operador (si no, dejarían de funcionar las teclas).
  if (act === 'show') raiseProjector(w);
  // Algo nuevo mientras se desvanecía (o ya visible): vuelve a aparecer entera, sin ocultarse.
  else if (act !== 'hide' && liveOnAir && visible && reshow) raiseProjector(w);
  // Se oculta tras una pausa corta: primero se ve el negro (el contenido ya salió) y no parpadea entre dos ítems seguidos.
  else if (act === 'hide') hideTimer = setTimeout(() => { hideTimer = null; if (!liveOnAir && projAuto && !w.isDestroyed()) fadeOutProjector(w); }, HIDE_DELAY_MS);
}

function onLiveState(st: LiveState) {
  const on = hasOnAir(st);
  const key = onAirKey(st);
  const changed = on !== liveOnAir || key !== liveKey;
  liveOnAir = on;
  liveKey = key;
  if (changed) syncProjector(true);
}

/** Se suscribe al estado en vivo por el mismo WebSocket que usan las pantallas (rol de solo lectura): sin tocar el servidor. */
function watchLive() {
  const connect = () => {
    let ws: WebSocket;
    try { ws = new WebSocket(`ws://127.0.0.1:${port}/ws?role=escenario`); } catch (e) { log('watchLive', e); return; }
    ws.onmessage = ev => { try { const m = JSON.parse(String(ev.data)); if (m?.type === 'state' && m.state) onLiveState(m.state as LiveState); } catch { /* mensaje inválido */ } };
    ws.onclose = () => { if (!quitting) setTimeout(connect, 2000).unref(); };
    ws.onerror = () => { /* onclose reintenta */ };
  };
  connect();
}

function showProjector() {
  const w = outputs.get('proyector');
  if (!w || w.isDestroyed()) {
    const id = readPrefs().proyector;
    const d = screen.getAllDisplays();
    openOutput('proyector', id !== undefined && (id === null || d.some(x => x.id === id)) ? id : d.find(x => x.id !== screen.getPrimaryDisplay().id)?.id ?? null);
    return;
  }
  if (!w.isVisible()) raiseProjector(w);
}

function setProjAuto(auto: boolean) {
  projAuto = auto;
  try { writeFileSync(projFile(), JSON.stringify({ auto })); } catch { /* sin permiso: solo no se recuerda */ }
  if (!auto) showProjector(); else syncProjector();
  buildMenu();
}

function destroyOutput(kind: OutKind) {
  const w = outputs.get(kind);
  if (!w || w.isDestroyed()) return;
  forceClose.add(w);
  w.close();
}

// --- Auto-actualización (OTA) ---
// La app = shell de Electron + una "build" (interfaz + servidor autocontenido). Una build más nueva se
// publica en UPDATE_URL con ota.json (cada archivo con su SHA-256) y ota.json.sig (firma ed25519).
// Se baja en segundo plano a userData/ota/<build> y se usa en el PRÓXIMO arranque: nunca se cambia con
// la app abierta (no se interrumpe un culto). Cualquier fallo = seguir con lo que ya funciona, en silencio.
const UPDATE_URL = 'https://avivo.igrejadonomedejesus.com/ota'; // marcador: todavía no hay nada publicado
const otaDir = () => join(app.getPath('userData'), 'ota');
/** Build incluida en el instalador (la escribe scripts/build-node.mjs). */
const bundledBuild = (() => { try { return Number(JSON.parse(readFileSync(join(__dirname, '..', 'ota-build.json'), 'utf8')).build) || 0; } catch { return 0; } })();
const bundledClient = join(__dirname, '..', 'client');
/** Build OTA en uso esta sesión (null = la incluida). */
let active: { dir: string; build: number; version: string } | null = null;
let updateReady = false;
let readyInfo: { build: number; version: string } | null = null;
type UpdateResult = { state: 'ready' | 'none' | 'shell' | 'error'; build: number; latest?: number; version?: string };
let checking: Promise<UpdateResult> | null = null;
const otaPublicKey = () => readFileSync(join(__dirname, 'ota-public-key.pem'), 'utf8');
const currentBuild = () => active?.build ?? bundledBuild;

/** Solo el operador (http://localhost:<puerto>) puede usar el puente de actualización. */
const fromOperator = (e: Electron.IpcMainInvokeEvent) => (e.senderFrame?.url ?? '').startsWith(`http://localhost:${port}/`);
const sendOperator = (ch: string, payload?: unknown) => { if (operator && !operator.isDestroyed()) operator.webContents.send(ch, payload); };

function checkForUpdate(): Promise<UpdateResult> {
  if (updateReady && readyInfo) return Promise.resolve({ state: 'ready', build: currentBuild(), latest: readyInfo.build, version: readyInfo.version });
  checking ??= runCheck().finally(() => { checking = null; });
  return checking;
}

async function runCheck(): Promise<UpdateResult> {
  const cur = currentBuild();
  try {
    const res = await net.fetch(`${UPDATE_URL}/ota.json`, { cache: 'no-store', signal: AbortSignal.timeout(15_000) });
    if (!res.ok) return { state: 'error', build: cur };
    const text = await res.text();
    // La lista de archivos debe venir firmada con nuestra clave de publicación: una lista cambiada o falsa se rechaza.
    const sr = await net.fetch(`${UPDATE_URL}/ota.json.sig`, { cache: 'no-store', signal: AbortSignal.timeout(15_000) });
    if (!sr.ok || !verifyText(text, await sr.text(), otaPublicKey())) return { state: 'error', build: cur };
    const man = parseManifest(text);
    if (!man) return { state: 'error', build: cur };
    if (!(man.build > cur)) return { state: 'none', build: cur, latest: man.build };
    if (man.shell > SHELL) return { state: 'shell', build: cur, latest: man.build, version: man.version };
    mkdirSync(otaDir(), { recursive: true });
    let dir = join(otaDir(), String(man.build));
    if (!isComplete(dir, man.build)) {
      dir = await installBuild({
        man, manText: text, otaDir: otaDir(), activeDir: active?.dir,
        fetchFile: async p => {
          const r = await net.fetch(`${UPDATE_URL}/${p.split('/').map(encodeURIComponent).join('/')}`, { cache: 'no-store', signal: AbortSignal.timeout(180_000) });
          if (!r.ok) throw new Error(`${p} ${r.status}`);
          return Buffer.from(await r.arrayBuffer());
        },
        onProgress: (done, total) => sendOperator('avivo:update-progress', { done, total }),
      });
    }
    prune(otaDir(), [active?.dir, dir]); // deja solo la build en uso y la nueva
    updateReady = true;
    readyInfo = { build: man.build, version: man.version };
    sendOperator('avivo:update-ready', readyInfo);
    return { state: 'ready', build: cur, latest: man.build, version: man.version };
  } catch (e) {
    log('actualización', e); // silencioso para el usuario (sin internet, URL aún sin publicar, archivo dañado…)
    return { state: 'error', build: cur };
  }
}

async function listen(start: typeof startAvivo, root: string, resourcesDir: string, staticDir: string, version: string) {
  // Puerto fijo 3000 para que OBS y los celulares no cambien de dirección; si está ocupado, el siguiente libre.
  for (let p = 3000; p < 3020; p++) {
    try { const srv = await start({ root, port: p, staticDir, resourcesDir, version }); port = srv.port; return srv; } catch (e: any) { if (e?.code !== 'EADDRINUSE') throw e; }
  }
  throw Object.assign(new Error(tr('Não há porta livre entre 3000 e 3019', 'No hay puerto libre entre 3000 y 3019')), { code: 'NOPORT' });
}

async function startServer() {
  const root = join(app.getPath('userData'), 'data');
  mkdirSync(root, { recursive: true });
  const resourcesDir = app.isPackaged ? join(process.resourcesPath, 'resources') : join(__dirname, '..', '..', 'resources');
  // La build OTA más nueva y completa que este shell pueda correr; si no hay, la incluida en el instalador.
  const ota = pickActive(otaDir(), bundledBuild, SHELL);
  if (ota) {
    try {
      const mod = await import(pathToFileURL(join(ota.dir, 'server', 'start.mjs')).href);
      const srv = await listen(mod.startAvivo, root, resourcesDir, join(ota.dir, 'client'), ota.version || app.getVersion());
      active = ota;
      return srv;
    } catch (e: any) {
      if (e?.code === 'NOPORT') throw e;
      // Build rota: se descarta para no volver a intentarla, y se arranca con la incluida.
      log('build OTA', ota.build, 'falló; uso la incluida', e);
      rmSync(ota.dir, { recursive: true, force: true });
    }
  }
  return listen(startAvivo, root, resourcesDir, bundledClient, app.getVersion());
}

function openOutput(kind: OutKind, displayId: number | null, startup = false) {
  destroyOutput(kind);
  const display = displayId == null ? null : screen.getAllDisplays().find(d => d.id === displayId) ?? null;
  const b = display?.bounds;
  const win = new BrowserWindow({
    title: `${APP_NAME} · ${kind}`,
    backgroundColor: '#000000',
    frame: !display,
    fullscreen: !!display,
    ...(b ? { x: b.x, y: b.y, width: b.width, height: b.height } : { width: 960, height: 540 }),
    autoHideMenuBar: true,
    // Proyector, palco y OBS no aparecen en la barra de tareas: ahí solo está el operador (como Holyrics).
    skipTaskbar: true,
    // El proyector nace oculto y se muestra ya pintado (sin destello). Con automático y nada al aire (arranque) sigue oculto.
    ...(kind === 'proyector' ? { show: false } : {}),
    webPreferences: { backgroundThrottling: false },
  });
  if (display) win.setFullScreen(true);
  // El proyector hace el fundido con la ventana (de/hacia el escritorio): la página no se funde desde negro.
  win.loadURL(`http://localhost:${port}/${kind}${kind === 'proyector' ? '?win=1' : ''}`);
  if (kind === 'proyector') {
    // En su propia pantalla va siempre encima de todo: apenas se proyecta, es lo primero que se ve.
    if (display) { ownScreen.add(win); win.setAlwaysOnTop(true, 'screen-saver'); }
    win.once('ready-to-show', () => { if (!(startup && projAuto && !liveOnAir)) raiseProjector(win); });
    // Cerrar el proyector solo lo oculta (así las letras vuelven a salir); cerrar de verdad es desde el menú Telas.
    win.on('close', e => { if (!quitting && !forceClose.has(win)) { e.preventDefault(); win.hide(); } });
  }
  win.on('closed', () => { if (outputs.get(kind) === win) outputs.delete(kind); });
  outputs.set(kind, win);
  savePref(kind, displayId);
  buildMenu();
}

function buildMenu() {
  const displays = screen.getAllDisplays();
  const outMenu = (kind: OutKind, label: string): Electron.MenuItemConstructorOptions => ({
    label,
    submenu: [
      ...displays.map(d => ({ label: `${d.label || `${tr('Tela', 'Pantalla')} ${d.id}`} (${d.size.width}×${d.size.height})${d.id === screen.getPrimaryDisplay().id ? ` · ${tr('principal', 'principal')}` : ''}`, click: () => openOutput(kind, d.id) })),
      { label: tr('Em janela', 'En ventana'), click: () => openOutput(kind, null) },
      { type: 'separator' },
      { label: tr('Fechar', 'Cerrar'), enabled: outputs.has(kind), click: () => { destroyOutput(kind); savePref(kind, undefined); } },
      ...(kind === 'proyector' ? [
        { type: 'separator' as const },
        { label: tr('Mostrar projetor agora', 'Mostrar proyector ahora'), click: () => showProjector() },
        { label: tr('Mostrar/ocultar o projetor automaticamente', 'Mostrar/ocultar el proyector automáticamente'), type: 'checkbox' as const, checked: projAuto, click: () => setProjAuto(!projAuto) },
      ] : []),
    ],
  });
  // Windows/Linux: sin menú nativo (Avivo tiene su propia barra; dos barras confundían). En Mac el menú del sistema queda.
  if (process.platform !== 'darwin') { Menu.setApplicationMenu(null); return; }
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    ...(process.platform === 'darwin' ? [{ role: 'appMenu' as const }] : []),
    { label: tr('Telas', 'Pantallas'), submenu: [outMenu('proyector', tr('Projetor', 'Proyector')), outMenu('escenario', tr('Palco', 'Escenario')), outMenu('obs', tr('Saída OBS (janela)', 'Salida OBS (ventana)')), { type: 'separator' }, { label: `${tr('Abrir no navegador', 'Abrir en navegador')} (http://localhost:${port})`, click: () => shell.openExternal(`http://localhost:${port}/operador`) }] },
    { label: tr('Ferramentas', 'Herramientas'), submenu: [
      { label: tr('Cópia de segurança', 'Copia de seguridad'), submenu: [
        { label: tr('Salvar cópia (.avivo)…', 'Guardar copia (.avivo)…'), click: () => saveBackup() },
        { label: tr('Restaurar cópia…', 'Restaurar copia…'), click: () => restoreBackupFile() },
      ] },
    ] },
    { role: 'editMenu' },
    { role: 'viewMenu' },
    { role: 'windowMenu' },
  ]));
}

/** Copia .avivo desde el menú: el servidor la arma por partes y Electron la guarda donde elija el usuario. */
async function saveBackup() {
  if (!operator) return;
  const d = new Date(), p = (n: number) => String(n).padStart(2, '0');
  const r = await dialog.showSaveDialog(operator, {
    title: tr('Salvar cópia de segurança', 'Guardar copia de seguridad'),
    defaultPath: `avivo-copia-${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}.avivo`,
    filters: [{ name: 'Avivo', extensions: ['avivo'] }],
  });
  if (r.canceled || !r.filePath) return;
  const target = r.filePath;
  operator.webContents.session.once('will-download', (_e, item) => {
    item.setSavePath(target);
    item.once('done', (_ev, state) => {
      if (state === 'completed') dialog.showMessageBox(operator!, { message: tr('Cópia salva', 'Copia guardada'), detail: target });
      else dialog.showErrorBox(APP_NAME, tr('Não foi possível salvar a cópia', 'No se pudo guardar la copia'));
    });
  });
  operator.webContents.downloadURL(`http://localhost:${port}/api/backup`);
}

/** Restaura una copia .avivo como congregación nueva y la abre (los datos actuales no se tocan). */
async function restoreBackupFile() {
  if (!operator) return;
  const r = await dialog.showOpenDialog(operator, { title: tr('Restaurar cópia', 'Restaurar copia'), filters: [{ name: 'Avivo', extensions: ['avivo'] }], properties: ['openFile'] });
  const file = r.filePaths[0];
  if (r.canceled || !file) return;
  try {
    const res = await fetch(`http://localhost:${port}/api/backup/restore`, { method: 'POST', headers: { 'content-type': 'application/octet-stream' }, body: createReadStream(file) as any, duplex: 'half' } as any);
    const data = await res.json() as { id?: string; error?: string };
    if (!res.ok || !data.id) throw new Error(data.error ?? res.statusText);
    await fetch(`http://localhost:${port}/api/profiles/${data.id}/activate`, { method: 'POST' });
    operator.reload();
  } catch (e: any) {
    dialog.showErrorBox(APP_NAME, `${tr('Não foi possível restaurar', 'No se pudo restaurar')}: ${e?.message ?? e}`);
  }
}

ipcMain.on('avivo:setLang', (_e, l: string) => {
  const next = l === 'es' ? 'es' : 'pt';
  if (next === uiLang) return;
  uiLang = next;
  try { writeFileSync(langFile(), next); } catch { /* sin permiso: solo no se recuerda */ }
  buildMenu();
});
ipcMain.handle('avivo:displays', () => screen.getAllDisplays().map(d => ({
  id: d.id, label: d.label || `${tr('Tela', 'Pantalla')} ${d.id}`, primary: d.id === screen.getPrimaryDisplay().id, width: d.size.width, height: d.size.height,
})));
ipcMain.handle('avivo:openOutput', (_e, kind: OutKind, id: number | null) => openOutput(kind, id));
ipcMain.handle('avivo:closeOutput', (_e, kind: OutKind) => { destroyOutput(kind); savePref(kind, undefined); });
ipcMain.handle('avivo:projectorGet', () => { const w = outputs.get('proyector'); return { auto: projAuto, exists: !!w && !w.isDestroyed(), visible: !!w && !w.isDestroyed() && w.isVisible() }; });
ipcMain.handle('avivo:projectorSetAuto', (_e, auto: boolean) => { setProjAuto(!!auto); return projAuto; });
ipcMain.handle('avivo:projectorShow', () => showProjector());
// --- NDI (electron/ndi.ts): configuración en userData/ndi.json ---
const ndiFile = () => join(app.getPath('userData'), 'ndi.json');
function readNdi(): Record<NdiKind, NdiConfig> {
  let saved: Partial<Record<NdiKind, Partial<NdiConfig>>> = {};
  try { saved = JSON.parse(readFileSync(ndiFile(), 'utf8')); } catch { /* primera vez */ }
  const out = {} as Record<NdiKind, NdiConfig>;
  for (const k of Object.keys(NDI_DEFAULTS) as NdiKind[]) out[k] = { ...NDI_DEFAULTS[k], ...(saved[k] ?? {}) };
  return out;
}
ipcMain.handle('avivo:ndiGet', async () => ({ available: await ndiAvailable(), config: readNdi(), status: allStatus() }));
ipcMain.handle('avivo:ndiSet', async (_e, kind: NdiKind, patch: Partial<NdiConfig>) => {
  const all = readNdi();
  const cfg = { ...all[kind], ...patch };
  cfg.width = Math.max(320, Math.min(3840, Math.round(cfg.width)));
  cfg.height = Math.max(180, Math.min(2160, Math.round(cfg.height)));
  cfg.fps = [24, 25, 30, 50, 60].includes(cfg.fps) ? cfg.fps : 30;
  all[kind] = cfg;
  writeFileSync(ndiFile(), JSON.stringify(all, null, 2));
  const st = cfg.on ? await startNdi(kind, cfg, port, log) : (await stopNdi(kind), allStatus().find(x => x.kind === kind)!);
  return { config: all, status: allStatus().map(x => (x.kind === kind ? st : x)) };
});
ipcMain.handle('avivo:ndiStatus', () => allStatus());
// --- Auto-actualización: ver arriba (UPDATE_URL) ---
ipcMain.handle('avivo:updateStatus', e => (fromOperator(e) ? { ready: updateReady, build: currentBuild(), latest: readyInfo?.build, version: readyInfo?.version } : null));
ipcMain.handle('avivo:checkUpdate', e => (fromOperator(e) ? checkForUpdate() : null));
ipcMain.handle('avivo:restart', async e => {
  if (!fromOperator(e)) return;
  // Guardar el almacenamiento del navegador antes de cerrar (si no, lo último que se guardó puede perderse).
  try { await operator?.webContents.session.flushStorageData(); } catch { /* sigue igual */ }
  app.relaunch(); app.quit();
});

ipcMain.handle('avivo:pickHbac', async () => {
  const r = await dialog.showOpenDialog({ title: tr('Backup do Holyrics (.hbac)', 'Backup de Holyrics (.hbac)'), filters: [{ name: 'Holyrics backup', extensions: ['hbac'] }], properties: ['openFile'] });
  return r.canceled ? null : r.filePaths[0];
});

app.whenReady().then(async () => {
  try { if (readFileSync(langFile(), 'utf8').trim() === 'es') uiLang = 'es'; } catch { /* primer arranque: pt */ }
  log('inicio', app.getVersion(), process.platform);
  try { await startServer(); log('servidor en puerto', port); } catch (e: any) { log('error al iniciar', e); dialog.showErrorBox(APP_NAME, String(e?.message ?? e)); app.quit(); return; }
  operator = new BrowserWindow({
    title: APP_NAME, width: 1440, height: 900, minWidth: 1100, minHeight: 700, backgroundColor: '#0b0f19',
    webPreferences: { preload: join(__dirname, 'preload.cjs'), backgroundThrottling: false },
  });
  operator.loadURL(`http://localhost:${port}/operador`);
  operator.on('closed', () => { operator = null; app.quit(); });
  buildMenu();
  // Reabrir proyector/escenario donde estaban la última vez (si esa pantalla sigue conectada).
  const prefs = readPrefs();
  for (const kind of ['proyector', 'escenario'] as OutKind[]) {
    const id = prefs[kind];
    if (id === undefined) continue;
    if (id === null || screen.getAllDisplays().some(d => d.id === id)) openOutput(kind, id, true);
  }
  watchLive();
  // Proyector conectado o desconectado con Avivo abierto: menú nuevo y, si hay algo al aire, el proyector aparece ahí.
  // Pantallas que se conectan o desconectan con Avivo abierto: la ventana del proyector se rehace en la pantalla correcta
  // (si no, Windows la pasa al monitor principal, tapa al operador, y al volver a conectar no aparecía).
  let displayTimer: NodeJS.Timeout | null = null;
  const onDisplays = () => {
    buildMenu();
    if (displayTimer) clearTimeout(displayTimer);
    const w = outputs.get('proyector');
    const had = !!w && !w.isDestroyed();
    destroyOutput('proyector');
    // Se espera a que Windows termine de acomodar las pantallas antes de volver a crear la ventana.
    displayTimer = setTimeout(() => {
      displayTimer = null;
      if (projAuto) syncProjector(true);
      else if (had && projectorTarget()) showProjector(); // modo manual: vuelve a abrirse donde estaba
    }, 1200);
  };
  screen.on('display-added', onDisplays);
  screen.on('display-removed', onDisplays);
  // Salidas NDI que estaban prendidas la última vez.
  const ndiCfg = readNdi();
  for (const k of Object.keys(ndiCfg) as NdiKind[]) if (ndiCfg[k].on) startNdi(k, ndiCfg[k], port, log).then(st => log('ndi', k, st)).catch(e => log('ndi', k, e));
  // El router cambió el IP (o volvió la red): las salidas NDI se vuelven a anunciar solas. Antes OBS dejaba de verlas
  // hasta reiniciar Avivo.
  const ipsKey = () => Object.values(networkInterfaces()).flat().filter(i => i && i.family === 'IPv4' && !i.internal).map(i => i!.address).sort().join(',');
  let lastIps = ipsKey(), ndiRestart: ReturnType<typeof setTimeout> | undefined;
  setInterval(() => {
    const k = ipsKey();
    if (k === lastIps) return;
    lastIps = k;
    clearTimeout(ndiRestart);
    ndiRestart = setTimeout(async () => {
      const cfg = readNdi();
      for (const s of allStatus()) {
        if (!s.on) continue;
        await stopNdi(s.kind).catch(() => {});
        await startNdi(s.kind, cfg[s.kind], port, log).catch(e => log('ndi', s.kind, e));
      }
      log('ndi', 'IP cambió: salidas NDI anunciadas de nuevo', k);
    }, 4000);
  }, 5000).unref();
  // Buscar versión nueva un rato después de abrir y cada 6 horas (y a pedido, desde Herramientas). Sin internet no pasa nada.
  setTimeout(() => { checkForUpdate().catch(() => {}); }, 10_000);
  setInterval(() => { checkForUpdate().catch(() => {}); }, 6 * 60 * 60_000).unref();
});

app.on('window-all-closed', () => app.quit());
app.on('before-quit', () => { quitting = true; stopAllNdi().catch(() => {}); });
