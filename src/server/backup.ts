// Copia de seguridad propia de Avivo (.avivo): todo el perfil — letras, textos, cultos, imágenes, videos, audios,
// fondos, temas, logo y configuraciones — en un solo archivo que solo Avivo sabe abrir.
//
// Formato:  "AVIVOBK" + versión (1 byte) + largo del manifiesto (uint32 BE) + manifiesto JSON + zip enmascarado.
// El zip va enmascarado con XOR (clave fija + posición): no es seguridad, es que no se abra como un .zip cualquiera
// ni se toque a mano. Se escribe y se lee por partes (streams): un culto con videos de varios GB no se carga en memoria.
import { createReadStream, createWriteStream, mkdirSync, readdirSync, rmSync, statSync } from 'node:fs';
import { open as openFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { tmpdir } from 'node:os';
import { Transform, type Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import yazl from 'yazl';
import yauzl from 'yauzl';
import type { Store } from './store';
import { newId } from './store';

export const BACKUP_MAGIC = Buffer.from('AVIVOBK', 'ascii');
export const BACKUP_VERSION = 1;
export const BACKUP_EXT = '.avivo';
const KEY = Buffer.from('Avivo·Igreja do Nome de Jesus·1Co12', 'utf8');

export interface BackupManifest {
  app: 'avivo';
  format: number;
  createdAt: number;
  profileName: string;
  appVersion?: string;
  counts: { songs: number; playlists: number; media: number; bytes: number };
  /** Ajustes de la compu que no viven en el perfil (enlace del banco de letras). */
  app_settings?: { bankUrl?: string };
}

/** Enmascara/desenmascara (es la misma operación) según la posición absoluta del byte. */
export function maskStream(): Transform {
  let pos = 0;
  return new Transform({
    transform(chunk: Buffer, _enc, cb) {
      const out = Buffer.allocUnsafe(chunk.length);
      for (let i = 0; i < chunk.length; i++) out[i] = chunk[i] ^ KEY[(pos + i) % KEY.length] ^ ((pos + i) & 0xff);
      pos += chunk.length;
      cb(null, out);
    },
  });
}

function walk(dir: string, rel = '', out: { abs: string; rel: string; size: number }[] = []) {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const abs = join(dir, e.name), r = rel ? `${rel}/${e.name}` : e.name;
    if (e.isDirectory()) walk(abs, r, out);
    else out.push({ abs, rel: r, size: statSync(abs).size });
  }
  return out;
}

/** Escribe la copia del perfil en `file`. Devuelve el manifiesto. */
export async function writeBackup(store: Store, profileId: string, file: string, appVersion?: string): Promise<BackupManifest> {
  const base = store.profileDir(profileId);
  // La clave de la Secretaría (secretaria.json) no sale del PC: no va en la copia.
  const files = walk(base).filter(f => f.rel !== 'profile.json' && !/(^|[\\/])secretaria\.json$/.test(f.rel));
  const profileName = store.profiles().find(p => p.id === profileId)?.name ?? 'Avivo';
  const manifest: BackupManifest = {
    app: 'avivo', format: BACKUP_VERSION, createdAt: Date.now(), profileName, appVersion,
    counts: {
      songs: files.filter(f => f.rel.startsWith('songs/')).length,
      playlists: files.filter(f => f.rel.startsWith('playlists/')).length,
      media: files.filter(f => f.rel.startsWith('media/')).length,
      bytes: files.reduce((n, f) => n + f.size, 0),
    },
    app_settings: { bankUrl: (store.app().bankUrl as string | undefined) || undefined },
  };
  const head = Buffer.from(JSON.stringify(manifest), 'utf8');
  const len = Buffer.alloc(4);
  len.writeUInt32BE(head.length);

  const zip = new yazl.ZipFile();
  // Videos e imágenes ya vienen comprimidos: guardarlos sin recomprimir es mucho más rápido.
  for (const f of files) zip.addFile(f.abs, f.rel, { compress: !/\.(mp4|mov|m4v|webm|mkv|jpe?g|png|webp|gif|mp3|m4a|aac|ogg|opus|zip)$/i.test(f.rel) });
  zip.end();

  mkdirSync(dirname(file), { recursive: true });
  const out = createWriteStream(file);
  out.write(Buffer.concat([BACKUP_MAGIC, Buffer.from([BACKUP_VERSION]), len, head]));
  await pipeline(zip.outputStream as Readable, maskStream(), out);
  return manifest;
}

/** Lee solo el manifiesto (para mostrar qué trae antes de restaurar). Lanza un error claro si no es una copia de Avivo. */
export async function readManifest(file: string): Promise<{ manifest: BackupManifest; dataStart: number }> {
  const fh = await openFile(file, 'r');
  try {
    const top = Buffer.alloc(12);
    await fh.read(top, 0, 12, 0);
    if (!top.subarray(0, 7).equals(BACKUP_MAGIC)) throw new Error('El archivo no es una copia de seguridad de Avivo');
    if (top[7] > BACKUP_VERSION) throw new Error('Esta copia es de una versión más nueva de Avivo: actualiza la app');
    const n = top.readUInt32BE(8);
    if (n > 1_000_000) throw new Error('Copia dañada');
    const head = Buffer.alloc(n);
    await fh.read(head, 0, n, 12);
    const manifest = JSON.parse(head.toString('utf8')) as BackupManifest;
    if (manifest.app !== 'avivo') throw new Error('El archivo no es una copia de seguridad de Avivo');
    return { manifest, dataStart: 12 + n };
  } finally { await fh.close(); }
}

/** Restaura una copia como perfil nuevo (no pisa nada). Devuelve el id del perfil creado. */
export async function restoreBackup(store: Store, file: string, name?: string): Promise<{ id: string; manifest: BackupManifest }> {
  const { manifest, dataStart } = await readManifest(file);
  const tmp = join(tmpdir(), `avivo-restore-${newId('r')}.zip`);
  try {
    await pipeline(createReadStream(file, { start: dataStart }), maskStream(), createWriteStream(tmp));
    const id = store.createProfile(name || manifest.profileName || 'Copia restaurada');
    const base = store.profileDir(id);
    await new Promise<void>((res, rej) => {
      yauzl.open(tmp, { lazyEntries: true }, (err, zf) => {
        if (err || !zf) return rej(err ?? new Error('Copia dañada'));
        zf.on('entry', (e: yauzl.Entry) => {
          const n = e.fileName;
          // Sin rutas absolutas ni ".." (zip-slip); profile.json lo escribe createProfile.
          if (n.endsWith('/') || n.includes('..') || n.startsWith('/') || /^[a-z]:/i.test(n) || n === 'profile.json') return zf.readEntry();
          zf.openReadStream(e, (er, rs) => {
            if (er || !rs) return rej(er);
            const out = join(base, n);
            mkdirSync(dirname(out), { recursive: true });
            rs.pipe(createWriteStream(out)).on('finish', () => zf.readEntry()).on('error', rej);
          });
        });
        zf.on('end', () => { zf.close(); res(); });
        zf.on('error', rej);
        zf.readEntry();
      });
    });
    // El enlace del banco solo se trae si esta compu todavía no tiene uno.
    if (manifest.app_settings?.bankUrl && !store.app().bankUrl) store.saveApp({ bankUrl: manifest.app_settings.bankUrl });
    return { id, manifest };
  } finally {
    rmSync(tmp, { force: true });
  }
}
