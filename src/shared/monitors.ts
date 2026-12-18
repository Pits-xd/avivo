// Control de pantallas (lógica pura, sin Electron): nombres propios de los monitores, qué salida va en cada uno y
// cuándo Windows está duplicando la pantalla. La usan el servidor (src/server/displays.ts) y el operador (ScreensWatch).

export type MonitorRole = 'proyector' | 'escenario' | 'nada';
/** Lo que se recuerda de un monitor (settings.monitors[clave]). */
export interface MonitorPref { name?: string; role?: MonitorRole }
export type MonitorPrefs = Record<string, MonitorPref>;
/** Lo que la app de escritorio dice de cada pantalla (window.avivo.displays()). */
export interface DisplayInfo { id: number; label: string; primary: boolean; width: number; height: number }

/** Modos de Windows (DisplaySwitch): extender, duplicar, solo la pantalla del PC o solo el proyector. */
export type DisplayMode = 'extend' | 'clone' | 'internal' | 'external';
export const DISPLAY_MODES: DisplayMode[] = ['extend', 'clone', 'internal', 'external'];
/** Windows 11 nuevo acepta números en vez de /extend: 1 = solo PC, 2 = duplicar, 3 = extender, 4 = solo proyector. */
export const MODE_NUMBER: Record<DisplayMode, string> = { internal: '1', clone: '2', extend: '3', external: '4' };

/**
 * Clave estable de un monitor: el nombre que da el sistema y la resolución. El id que da Electron cambia al
 * desconectarlo y volver a conectarlo; el nombre del modelo no.
 */
export function monitorKey(d: Pick<DisplayInfo, 'label' | 'width' | 'height'>): string {
  return `${d.label.trim().toLowerCase().replace(/\s+/g, ' ')}|${d.width}x${d.height}`;
}

/** Nombre para mostrar: el que le puso la iglesia ("Projeção", "Palco") o el del sistema. */
export function displayName(d: DisplayInfo, prefs: MonitorPrefs | undefined): string {
  return prefs?.[monitorKey(d)]?.name?.trim() || d.label;
}

/**
 * Windows está duplicando: hay dos o más monitores encendidos pero el sistema muestra una sola pantalla.
 * (Con un solo monitor conectado no hay nada que avisar.)
 */
export function isDuplicating(screens: number, activeMonitors: number | null): boolean {
  return screens === 1 && activeMonitors !== null && activeMonitors >= 2;
}

/** Cuenta los monitores encendidos en la salida de PowerShell (un número; vacío o basura = no se sabe). */
export function parseActiveMonitors(out: string): number | null {
  const n = Number.parseInt(out.trim(), 10);
  return Number.isFinite(n) && n >= 0 ? n : null;
}

/** Modos que cada sistema sabe cambiar: en Mac solo duplicar o extender (no hay "solo una pantalla"). */
export function modesFor(platform: string): DisplayMode[] {
  return platform === 'win32' ? DISPLAY_MODES : platform === 'darwin' ? ['extend', 'clone'] : [];
}

/** Lo que interesa de `system_profiler SPDisplaysDataType -json` en Mac. */
export interface MacDisplays { ids: number[]; mainId: number | null; mirrored: boolean }
export function parseMacDisplays(json: string): MacDisplays | null {
  let data: { SPDisplaysDataType?: { spdisplays_ndrvs?: Record<string, string>[] }[] };
  try { data = JSON.parse(json); } catch { return null; }
  if (!Array.isArray(data?.SPDisplaysDataType)) return null;
  const all = data.SPDisplaysDataType.flatMap(g => (Array.isArray(g.spdisplays_ndrvs) ? g.spdisplays_ndrvs : []))
    .filter(d => d && d.spdisplays_online !== 'spdisplays_no');
  const id = (v: unknown) => { const s = String(v ?? '').trim(); const n = /^\d+$/.test(s) ? Number(s) : Number.parseInt(s, 16); return Number.isFinite(n) ? n : null; };
  const ids = all.map(d => id(d._spdisplays_displayID)).filter((n): n is number => n !== null);
  const main = all.find(d => d.spdisplays_main === 'spdisplays_yes');
  return { ids, mainId: main ? id(main._spdisplays_displayID) : ids[0] ?? null, mirrored: all.some(d => d.spdisplays_mirror === 'spdisplays_on') };
}

/** Pantallas que aparecieron desde la última vez (por clave), sin contar la principal. */
export function addedDisplays(prev: DisplayInfo[], now: DisplayInfo[]): DisplayInfo[] {
  const had = new Set(prev.map(monitorKey));
  return now.filter(d => !d.primary && !had.has(monitorKey(d)));
}

/** Qué hacer con una pantalla nueva: abrir la salida que ya tiene asignada, no hacer nada o preguntar. */
export function planForNew(d: DisplayInfo, prefs: MonitorPrefs | undefined): { open: 'proyector' | 'escenario' } | { ask: true } | null {
  const role = prefs?.[monitorKey(d)]?.role;
  if (role === 'proyector' || role === 'escenario') return { open: role };
  if (role === 'nada') return null;
  return { ask: true };
}

/** Dónde abrir una salida: el monitor que la tiene asignada; si no hay, el primero que no sea el principal. */
export function targetFor(kind: 'proyector' | 'escenario', displays: DisplayInfo[], prefs: MonitorPrefs | undefined): DisplayInfo | null {
  return displays.find(d => prefs?.[monitorKey(d)]?.role === kind)
    ?? (kind === 'proyector' ? displays.find(d => !d.primary && prefs?.[monitorKey(d)]?.role !== 'escenario') : undefined)
    ?? null;
}

/** Cambia el nombre o el uso de un monitor sin tocar los demás (un nombre vacío vuelve al del sistema). */
export function setMonitorPref(prefs: MonitorPrefs | undefined, d: DisplayInfo, patch: MonitorPref): MonitorPrefs {
  const key = monitorKey(d);
  const next: MonitorPref = { ...prefs?.[key], ...patch };
  if (!next.name?.trim()) delete next.name; else next.name = next.name.trim().slice(0, 40);
  if (!next.role) delete next.role;
  const out = { ...prefs };
  if (Object.keys(next).length) out[key] = next; else delete out[key];
  return out;
}
