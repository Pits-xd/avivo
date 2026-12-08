import multer from 'multer';
import { tmpdir } from 'node:os';
import { existsSync, rmSync } from 'node:fs';
import type { RouteModule } from '../server';
import { detectAndParse } from '../../shared/import';
import { extractHbacMedia } from '../hbacMedia';
import type { Song } from '../../shared/types';
import { parseBank } from '../../shared/bank';
import { installBank } from '../bank';

const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();

export const importRoutes: RouteModule = (app, { store }) => {
  const mem = multer({ storage: multer.memoryStorage(), limits: { fileSize: 20 * 1024 * 1024 } });
  const disk = multer({ dest: tmpdir() });

  /** Importa canciones. Con títulos repetidos devuelve {duplicates} hasta que llegue onDuplicate. */
  app.post('/api/import', mem.array('files'), (req, res) => {
    const onDup = req.body?.onDuplicate as 'replace' | 'copy' | 'skip' | undefined;
    const songs: Song[] = [];
    const errors: string[] = [];
    let bank: ReturnType<typeof installBank> | undefined;
    for (const f of (req.files as Express.Multer.File[]) ?? []) {
      const name = Buffer.from(f.originalname, 'latin1').toString('utf8');
      // El archivo del banco de letras (banco-*.json) no se importa como canciones: se instala como banco.
      const text = f.buffer.toString('utf8').replace(/^\uFEFF/, '');
      if (/^\s*\{/.test(text) && text.includes('"avivo-banco"')) {
        try { bank = installBank(store, parseBank(JSON.parse(text))); } catch (e: any) { errors.push(`${name}: ${e.message}`); }
        continue;
      }
      try { songs.push(...detectAndParse(name, f.buffer.toString('utf8'))); } catch (e: any) { errors.push(`${name}: ${e.message}`); }
    }
    const existing = new Map(store.listSongs().map(s => [norm(s.title), s]));
    const duplicates = songs.filter(s => existing.has(norm(s.title))).map(s => s.title);
    if (duplicates.length && !onDup) return res.json({ duplicates, imported: 0, errors, ...(bank ? { bank } : {}) });
    let imported = 0;
    for (const s of songs) {
      const old = existing.get(norm(s.title));
      if (old && onDup === 'skip') continue;
      if (old && onDup === 'replace') { s.id = old.id; if (old.bank) s.fromBank = true; }
      if (old && onDup === 'copy') s.title = `${s.title} (2)`;
      store.saveSong(s);
      imported++;
    }
    res.json({ imported, errors, duplicates: [], ...(bank ? { bank } : {}) });
  });

  /** Fondos desde un backup .hbac: por ruta local (Electron) o subiendo el archivo. */
  app.post('/api/import/hbac', disk.single('file'), async (req, res) => {
    const path = req.file?.path ?? String(req.body?.path ?? '');
    if (!path || !existsSync(path)) return res.status(400).json({ error: 'No encuentro el archivo .hbac' });
    try {
      res.json(await extractHbacMedia(path, store.mediaDir()));
    } finally {
      if (req.file) rmSync(req.file.path, { force: true });
    }
  });
};
