// Auto-actualización (OTA): partes puras, sin Electron, para poder probarlas con Vitest y
// usarlas también desde scripts/ota-publish.mjs.
//
// Una "build OTA" = carpeta con client/ (la interfaz de Vite) + server/start.mjs (servidor
// autocontenido) + ota.json (lista de archivos con tamaño y SHA-256, firmada con ed25519).
// La app la baja en segundo plano a userData/ota/<build> y la usa en el PRÓXIMO arranque.
import { createHash, createPrivateKey, createPublicKey, sign, verify } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, sep } from 'node:path';

/** Sube este número SOLO si electron/main.ts cambia de forma que los shells viejos no puedan correr la build nueva. */
export const SHELL = 1;
/** Archivos sin los cuales una build no sirve. */
export const REQUIRED_FILES = ['client/index.html', 'server/start.mjs'];

export interface OtaFile { path: string; size: number; sha256: string }
export interface OtaManifest { build: number; version: string; shell: number; files: OtaFile[] }

export const sha256 = (buf: Buffer | Uint8Array) => createHash('sha256').update(buf).digest('hex');

/** Ruta relativa segura: sin "..", sin absolutas, sin "\" ni segmentos vacíos. */
export function isSafePath(p: unknown): p is string {
  if (typeof p !== 'string' || !p || p.startsWith('/') || p.includes('\\') || p.includes(':') || p.includes('\0')) return false;
  return p.split('/').every(s => s !== '' && s !== '.' && s !== '..');
}

/** Lista recursiva de archivos de una carpeta, ordenada, con rutas "/" . */
export function listFiles(root: string, skip: (rel: string) => boolean = () => false): OtaFile[] {
  const out: OtaFile[] = [];
  const walk = (dir: string) => {
    for (const name of readdirSync(dir)) {
      const p = join(dir, name);
      if (statSync(p).isDirectory()) { walk(p); continue; }
      const rel = relative(root, p).split(sep).join('/');
      if (skip(rel)) continue;
      const buf = readFileSync(p);
      out.push({ path: rel, size: buf.length, sha256: sha256(buf) });
    }
  };
  walk(root);
  return out.sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
}

export function buildManifest(files: OtaFile[], meta: { build: number; version: string; shell?: number }): OtaManifest {
  return { build: meta.build, version: meta.version, shell: meta.shell ?? SHELL, files: [...files].sort((a, b) => (a.path < b.path ? -1 : 1)) };
}

/** Firma el texto de ota.json (ed25519) y devuelve la firma en base64. */
export const signText = (text: string, privatePem: string) => sign(null, Buffer.from(text), createPrivateKey(privatePem)).toString('base64');

/** true solo si `sigB64` es la firma ed25519 de `text` con la clave pública dada. Nunca lanza. */
export function verifyText(text: string, sigB64: string, publicPem: string): boolean {
  try {
    const sig = Buffer.from(sigB64.trim(), 'base64');
    return sig.length > 0 && verify(null, Buffer.from(text), createPublicKey(publicPem), sig);
  } catch { return false; }
}

/** Lee y valida la forma de ota.json. null si algo no cuadra (rutas peligrosas, faltan los archivos obligatorios…). */
export function parseManifest(text: string): OtaManifest | null {
  try {
    const m = JSON.parse(text);
    if (!m || typeof m.build !== 'number' || !Number.isFinite(m.build) || m.build <= 0 || !Array.isArray(m.files)) return null;
    if (typeof m.shell !== 'number') return null;
    const seen = new Set<string>();
    for (const f of m.files) {
      if (!f || !isSafePath(f.path) || typeof f.size !== 'number' || f.size < 0 || !/^[0-9a-f]{64}$/.test(f.sha256) || seen.has(f.path)) return null;
      seen.add(f.path);
    }
    if (!REQUIRED_FILES.every(r => seen.has(r))) return null;
    return { build: m.build, version: typeof m.version === 'string' ? m.version : '', shell: m.shell, files: m.files };
  } catch { return null; }
}

/** El archivo descargado coincide con lo que dice el manifiesto (tamaño y SHA-256). */
export const checkFile = (buf: Buffer | Uint8Array, f: OtaFile) => buf.length === f.size && sha256(buf) === f.sha256;

function readManifestFile(dir: string): OtaManifest | null {
  try { return parseManifest(readFileSync(join(dir, 'ota.json'), 'utf8')); } catch { return null; }
}

/** La carpeta es una build completa: ota.json válido, mismo número que su nombre y todos los archivos con su tamaño. */
export function isComplete(dir: string, build?: number): boolean {
  const man = readManifestFile(dir);
  if (!man || (build !== undefined && man.build !== build)) return false;
  return man.files.every(f => { try { return statSync(join(dir, f.path)).size === f.size; } catch { return false; } });
}

export interface ActiveBuild { dir: string | null; build: number; version?: string }

/**
 * La build OTA a usar: la más nueva y completa de `otaDir` que sea más nueva que la incluida en el
 * instalador y que este shell pueda correr. null = usar la incluida.
 */
export function pickActive(otaDir: string, bundledBuild: number, shell: number = SHELL): { dir: string; build: number; version: string } | null {
  let names: string[] = [];
  try { names = readdirSync(otaDir); } catch { return null; }
  let best: { dir: string; build: number; version: string } | null = null;
  for (const name of names) {
    if (!/^\d+$/.test(name)) continue;
    const build = Number(name), dir = join(otaDir, name);
    if (build <= bundledBuild || (best && build <= best.build)) continue;
    const man = readManifestFile(dir);
    if (!man || man.build !== build || man.shell > shell || !isComplete(dir, build)) continue;
    best = { dir, build, version: man.version };
  }
  return best;
}

/**
 * Instala una build: baja a una carpeta temporal cada archivo que no esté ya (mismo SHA-256) en la
 * build en uso, verifica cada uno, y solo al final la mueve a otaDir/<build>. Si algo falla lanza y
 * no deja nada a medias. `fetchFile(path)` devuelve los bytes del archivo publicado.
 */
export async function installBuild(o: {
  man: OtaManifest; manText: string; otaDir: string; activeDir?: string | null;
  fetchFile: (path: string) => Promise<Buffer>; onProgress?: (done: number, total: number) => void;
}): Promise<string> {
  const { man, otaDir } = o;
  const tmp = join(otaDir, `tmp-${Date.now()}`);
  const final = join(otaDir, String(man.build));
  const have = new Map<string, string>();
  if (o.activeDir) for (const f of readManifestFile(o.activeDir)?.files ?? []) have.set(f.path, f.sha256);
  const reuse = (f: OtaFile) => !!o.activeDir && have.get(f.path) === f.sha256 && existsSync(join(o.activeDir, f.path));
  const total = man.files.reduce((n, f) => n + (reuse(f) ? 0 : f.size), 0);
  let done = 0;
  try {
    mkdirSync(tmp, { recursive: true });
    for (const f of man.files) {
      if (!isSafePath(f.path)) throw new Error('ruta inválida');
      const out = join(tmp, f.path);
      mkdirSync(dirname(out), { recursive: true });
      if (reuse(f)) { writeFileSync(out, readFileSync(join(o.activeDir!, f.path))); continue; }
      const buf = await o.fetchFile(f.path);
      if (!checkFile(buf, f)) throw new Error(`${f.path}: corrupto`);
      writeFileSync(out, buf);
      done += f.size;
      o.onProgress?.(done, total);
    }
    writeFileSync(join(tmp, 'ota.json'), o.manText);
    rmSync(final, { recursive: true, force: true });
    renameSync(tmp, final);
    return final;
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
}

/** Borra las builds viejas y restos de descargas: deja solo las de `keep` (la en uso y la nueva). */
export function prune(otaDir: string, keep: (string | null | undefined)[]) {
  const keepNames = new Set(keep.filter(Boolean).map(k => String(k).split(/[\\/]/).pop()));
  let names: string[] = [];
  try { names = readdirSync(otaDir); } catch { return; }
  for (const n of names) if (!keepNames.has(n)) rmSync(join(otaDir, n), { recursive: true, force: true });
}
