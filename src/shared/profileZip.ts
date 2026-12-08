// Copia de seguridad de un perfil en .zip, con el mismo formato que la app de escritorio
// (src/server/store.ts): songs/<id>.json, playlists/<id>.json, media/<archivo>, settings.json, plays.json.
// Funciones puras (sin DOM ni Node) para que sirvan en el service worker, en el cliente y en las pruebas.
import { strFromU8, strToU8, unzipSync, zipSync, type Zippable } from 'fflate';

export interface ProfileData {
  /** Canciones por id (el contenido de songs/<id>.json). */
  songs: Record<string, unknown>;
  playlists: Record<string, unknown>;
  /** Fondos, videos y audios por nombre de archivo. */
  media: Record<string, Uint8Array>;
  settings?: unknown;
  plays?: unknown;
}

const ID = /^[\w-]+$/;
const json = (v: unknown) => strToU8(JSON.stringify(v));

/** Nombre de entrada seguro: sin rutas absolutas, sin "..", sin carpetas de más. */
export function safeEntry(name: string): boolean {
  return !!name && !name.endsWith('/') && !name.startsWith('/') && !name.includes('..') && !name.includes('\\');
}

/** Arma el .zip. `profile` va como profile.json (la app de escritorio lo ignora al importar). */
export function buildProfileZip(data: ProfileData, profile?: { id: string; name: string }): Uint8Array {
  const files: Zippable = {};
  if (profile) files['profile.json'] = json(profile);
  for (const [id, s] of Object.entries(data.songs)) if (ID.test(id)) files[`songs/${id}.json`] = json(s);
  for (const [id, p] of Object.entries(data.playlists)) if (ID.test(id)) files[`playlists/${id}.json`] = json(p);
  // Los medios ya vienen comprimidos (jpg, mp4, mp3): se guardan tal cual, sin gastar tiempo.
  for (const [name, bytes] of Object.entries(data.media)) if (safeEntry(name) && !name.includes('/')) files[`media/${name}`] = [bytes, { level: 0 }];
  if (data.settings !== undefined) files['settings.json'] = json(data.settings);
  if (data.plays !== undefined) files['plays.json'] = json(data.plays);
  return zipSync(files);
}

/** Lee un .zip de perfil (de escritorio o web). Lanza Error si no es un zip válido o no trae nada de Avivo. */
export function readProfileZip(bytes: Uint8Array): ProfileData {
  let entries: Record<string, Uint8Array>;
  try { entries = unzipSync(bytes); } catch { throw new Error('El archivo no es un .zip válido.'); }
  const out: ProfileData = { songs: {}, playlists: {}, media: {} };
  let found = 0;
  const parse = (name: string, data: Uint8Array) => { try { return JSON.parse(strFromU8(data)); } catch { throw new Error(`Archivo dañado dentro del zip: ${name}`); } };
  for (const [name, data] of Object.entries(entries)) {
    if (!safeEntry(name)) continue;
    let m: RegExpMatchArray | null;
    if ((m = name.match(/^songs\/([\w-]+)\.json$/))) { out.songs[m[1]] = parse(name, data); found++; }
    else if ((m = name.match(/^playlists\/([\w-]+)\.json$/))) { out.playlists[m[1]] = parse(name, data); found++; }
    else if ((m = name.match(/^media\/([^/]+)$/))) { out.media[m[1]] = data; found++; }
    else if (name === 'settings.json') { out.settings = parse(name, data); found++; }
    else if (name === 'plays.json') { out.plays = parse(name, data); found++; }
  }
  if (!found) throw new Error('Este .zip no parece una copia de seguridad de Avivo.');
  return out;
}

export const DAY_MS = 86_400_000;
/** Días enteros desde la última copia; null si nunca hubo. */
export function daysSinceBackup(lastBackupAt: unknown, now = Date.now()): number | null {
  if (typeof lastBackupAt !== 'number' || !isFinite(lastBackupAt) || lastBackupAt <= 0) return null;
  return Math.max(0, Math.floor((now - lastBackupAt) / DAY_MS));
}

/** Texto del recordatorio, o null si la copia es reciente (menos de `limit` días). */
export function backupReminder(lastBackupAt: unknown, now = Date.now(), limit = 7): string | null {
  const d = daysSinceBackup(lastBackupAt, now);
  if (d === null) return 'Todavía no has guardado una copia de seguridad (Herramientas → Copia de seguridad)';
  if (d < limit) return null;
  return `Hace ${d} días que no guardas una copia de seguridad (Herramientas → Copia de seguridad)`;
}
