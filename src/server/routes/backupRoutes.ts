import { createWriteStream, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { pipeline } from 'node:stream/promises';
import type { RouteModule } from '../server';
import { newId } from '../store';
import { BACKUP_EXT, restoreBackup, writeBackup } from '../backup';

const pad = (n: number) => String(n).padStart(2, '0');
const stamp = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const safe = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^\w-]+/g, '-').replace(/^-+|-+$/g, '').toLowerCase() || 'avivo';

/** Copia de seguridad .avivo: guardar todo el perfil y restaurarlo como perfil nuevo. */
export const backupRoutes: RouteModule = (app, { store }) => {
  app.get('/api/backup', async (q, res) => {
    const id = String(q.query.profile || store.activeProfile());
    const tmp = join(tmpdir(), `avivo-backup-${newId('b')}${BACKUP_EXT}`);
    try {
      const m = await writeBackup(store, id, tmp, process.env.AVIVO_VERSION);
      res.download(tmp, `avivo-${safe(m.profileName)}-${stamp()}${BACKUP_EXT}`, () => rmSync(tmp, { force: true }));
    } catch (e: any) {
      rmSync(tmp, { force: true });
      res.status(500).json({ error: String(e?.message ?? e) });
    }
  });

  app.post('/api/backup/restore', async (q, res) => {
    const tmp = join(tmpdir(), `avivo-upload-${newId('u')}${BACKUP_EXT}`);
    try {
      await pipeline(q, createWriteStream(tmp));
      const { id, manifest } = await restoreBackup(store, tmp, q.query.name ? String(q.query.name) : undefined);
      res.json({ id, manifest });
    } catch (e: any) {
      res.status(400).json({ error: String(e?.message ?? e) });
    } finally {
      rmSync(tmp, { force: true });
    }
  });
};
