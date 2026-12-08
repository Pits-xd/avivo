import yauzl from 'yauzl';
import { createWriteStream, mkdirSync, existsSync, statSync } from 'node:fs';
import { basename, join } from 'node:path';

const IMG = /^files\/media\/image\/[^/]+\.(png|jpe?g|jfif|gif|webp|avif|bmp)$/i;
// Holyrics a veces guarda videos dentro de la carpeta de imágenes.
const VID = /^files\/(media\/video|media\/image|videos)\/[^/]+\.(mp4|mov|webm|m4v|mkv|avi)$/i;
const AUD = /^files\/media\/audio\/[^/]+\.(mp3|mpeg|m4a|wav|ogg|aac|flac|mp4)$/i;

/**
 * Copia SOLO los fondos (imágenes y videos) de un backup .hbac de Holyrics.
 * No toca database.db, .hly ni .bib (están cifrados y no se descifran).
 */
export function extractHbacMedia(hbacPath: string, destDir: string): Promise<{ images: number; videos: number; audios: number; skipped: number }> {
  mkdirSync(destDir, { recursive: true });
  const res = { images: 0, videos: 0, audios: 0, skipped: 0 };
  return new Promise((resolve, reject) => {
    yauzl.open(hbacPath, { lazyEntries: true }, (err, zf) => {
      if (err || !zf) return reject(err ?? new Error('no se pudo abrir el .hbac'));
      zf.on('entry', (e: yauzl.Entry) => {
        const name = e.fileName;
        const kind = name.includes('..') ? null : IMG.test(name) ? 'images' : VID.test(name) ? 'videos' : AUD.test(name) ? 'audios' : null;
        if (!kind) return zf.readEntry();
        // Audio .mp4/.mpeg de Holyrics: se guarda con extensión que Avivo reconoce como audio.
        const file = kind === 'audios' ? basename(name).replace(/\.mpeg$/i, '.mp3').replace(/\.mp4$/i, '.m4a') : basename(name);
        let out = join(destDir, file);
        // Ya importado (mismo nombre y tamaño, p. ej. el mismo video en dos carpetas o importar dos veces): se salta.
        if (existsSync(out)) {
          if (statSync(out).size === e.uncompressedSize) { res.skipped++; return zf.readEntry(); }
          out = join(destDir, `hly-${Date.now().toString(36)}-${file}`);
        }
        zf.openReadStream(e, (er, rs) => {
          if (er || !rs) return reject(er);
          rs.pipe(createWriteStream(out)).on('finish', () => { res[kind]++; zf.readEntry(); });
        });
      });
      zf.on('end', () => resolve(res));
      zf.on('error', reject);
      zf.readEntry();
    });
  });
}
