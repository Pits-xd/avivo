// Fuentes instaladas en el computador, para elegirlas en el editor de temas.
// Lee las carpetas de fuentes del sistema y del usuario (Windows, Mac y Linux) y saca el nombre de familia de la
// tabla "name" de cada archivo (.ttf, .otf, .ttc, .otc). Solo lee la cabecera y esa tabla, no el archivo entero.
// Las pantallas usan la fuente por su nombre (CSS font-family), así que sirve en este mismo computador.
import { open, readdir } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join, extname } from 'node:path';
import type { RouteModule } from './server';

const EXTS = new Set(['.ttf', '.otf', '.ttc', '.otc']);

export function fontDirs(platform = process.platform, env = process.env, home = homedir()): string[] {
  if (platform === 'win32') {
    const win = env.WINDIR || env.SystemRoot || 'C:\\Windows';
    const local = env.LOCALAPPDATA || join(home, 'AppData', 'Local');
    return [join(win, 'Fonts'), join(local, 'Microsoft', 'Windows', 'Fonts')];
  }
  if (platform === 'darwin') return ['/System/Library/Fonts', '/Library/Fonts', join(home, 'Library', 'Fonts')];
  return ['/usr/share/fonts', '/usr/local/share/fonts', join(home, '.local', 'share', 'fonts'), join(home, '.fonts')];
}

async function listFiles(dir: string, depth = 0, out: string[] = []): Promise<string[]> {
  let entries;
  try { entries = await readdir(dir, { withFileTypes: true }); } catch { return out; }
  for (const e of entries) {
    const p = join(dir, e.name);
    if (e.isDirectory() && depth < 4) await listFiles(p, depth + 1, out);
    else if (e.isFile() && EXTS.has(extname(e.name).toLowerCase())) out.push(p);
  }
  return out;
}

const MAC_ROMAN_HI = 'ÄÅÇÉÑÖÜáàâäãåçéèêëíìîïñóòôöõúùûü†°¢£§•¶ß®©™´¨≠ÆØ∞±≤≥¥µ∂∑∏π∫ªºΩæø¿¡¬√ƒ≈∆«»… ÀÃÕŒœ–—“”‘’÷◊ÿŸ⁄€‹›ﬁﬂ‡·‚„‰ÂÊÁËÈÍÎÏÌÓÔ\uF8FFÒÚÛÙıˆ˜¯˘˙˚¸˝˛ˇ';
function decode(buf: Buffer, platform: number): string {
  if (platform === 3 || platform === 0) {
    let s = '';
    for (let i = 0; i + 1 < buf.length; i += 2) s += String.fromCharCode(buf.readUInt16BE(i));
    return s;
  }
  let s = '';
  for (const b of buf) s += b < 128 ? String.fromCharCode(b) : MAC_ROMAN_HI[b - 128] ?? '';
  return s;
}

/**
 * Nombres de familia dentro de una tabla "name" ya leída. Prefiere el nombre tipográfico (id 16, agrupa
 * Regular/Bold/Light en una sola familia) y si no está, el de familia (id 1). Inglés de Windows primero.
 */
export function familyFromNameTable(t: Buffer): string | null {
  if (t.length < 6) return null;
  const count = t.readUInt16BE(2), strOff = t.readUInt16BE(4);
  let best: { score: number; name: string } | null = null;
  for (let i = 0; i < count; i++) {
    const r = 6 + i * 12;
    if (r + 12 > t.length) break;
    const platform = t.readUInt16BE(r), lang = t.readUInt16BE(r + 4), id = t.readUInt16BE(r + 6);
    const len = t.readUInt16BE(r + 8), off = t.readUInt16BE(r + 10);
    if (id !== 1 && id !== 16) continue;
    if (platform !== 0 && platform !== 1 && platform !== 3) continue;
    const start = strOff + off;
    if (start + len > t.length) continue;
    const name = decode(t.subarray(start, start + len), platform).replace(/\0/g, '').trim();
    if (!name) continue;
    const score = (id === 16 ? 100 : 0) + (platform === 3 ? (lang === 0x409 ? 20 : 10) : platform === 1 && lang === 0 ? 15 : 5);
    if (!best || score > best.score) best = { score, name };
  }
  return best?.name ?? null;
}

async function readAt(fh: import('node:fs/promises').FileHandle, pos: number, len: number): Promise<Buffer> {
  const b = Buffer.alloc(len);
  const { bytesRead } = await fh.read(b, 0, len, pos);
  return b.subarray(0, bytesRead);
}

/** Familias de un archivo de fuente (un .ttc puede traer varias). */
export async function familiesOfFile(path: string): Promise<string[]> {
  let fh;
  try {
    fh = await open(path, 'r');
    const head = await readAt(fh, 0, 12);
    if (head.length < 12) return [];
    let offsets = [0];
    if (head.toString('latin1', 0, 4) === 'ttcf') {
      const n = Math.min(head.readUInt32BE(8), 64);
      const o = await readAt(fh, 12, n * 4);
      offsets = Array.from({ length: Math.floor(o.length / 4) }, (_, i) => o.readUInt32BE(i * 4));
    }
    const names = new Set<string>();
    for (const base of offsets) {
      const h = await readAt(fh, base, 12);
      if (h.length < 12) continue;
      const numTables = Math.min(h.readUInt16BE(4), 200);
      const dir = await readAt(fh, base + 12, numTables * 16);
      for (let i = 0; i + 16 <= dir.length; i += 16) {
        if (dir.toString('latin1', i, i + 4) !== 'name') continue;
        const off = dir.readUInt32BE(i + 8), len = Math.min(dir.readUInt32BE(i + 12), 1 << 20);
        const name = familyFromNameTable(await readAt(fh, off, len));
        if (name) names.add(name);
        break;
      }
    }
    return [...names];
  } catch {
    return [];
  } finally {
    await fh?.close().catch(() => {});
  }
}

let cache: Promise<string[]> | null = null;

/** Todas las familias instaladas, sin repetir y en orden alfabético. Se lee una vez (pasar refresh para releer). */
export function installedFonts(refresh = false): Promise<string[]> {
  if (!cache || refresh) {
    cache = (async () => {
      const files = (await Promise.all(fontDirs().map(d => listFiles(d)))).flat();
      const set = new Set<string>();
      // De a 32 archivos a la vez: rápido sin abrir cientos de archivos juntos.
      for (let i = 0; i < files.length; i += 32) {
        const batch = await Promise.all(files.slice(i, i + 32).map(familiesOfFile));
        for (const names of batch) for (const n of names) if (!n.startsWith('.')) set.add(n);
      }
      return [...set].sort((a, b) => a.localeCompare(b, 'pt', { sensitivity: 'base' }));
    })();
  }
  return cache;
}

export const fontRoutes: RouteModule = app => {
  app.get('/api/fonts', async (q, res) => {
    res.json({ fonts: await installedFonts(q.query.refresh === '1') });
  });
};
