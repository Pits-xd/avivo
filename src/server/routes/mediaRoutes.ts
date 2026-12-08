import multer from 'multer';
import { readdirSync, rmSync, existsSync, statSync, renameSync } from 'node:fs';
import { join, extname, basename } from 'node:path';
import type { RouteModule } from '../server';
import { VideoOptimizer, findBins } from '../videoOptimize';
import { MediaLib, convertIfNeeded, thumbFile } from '../mediaLib';
import { mediaKind, needsConversion, renamedFile } from '../../shared/mediaFormats';

const safeName = (n: string) => basename(Buffer.from(n, 'latin1').toString('utf8')).replace(/[^\w.\- ()áéíóúãõâêôçñÁÉÍÓÚÃÕÂÊÔÇÑ]/g, '_');
const known = (f: string) => !f.startsWith('.') && mediaKind(f) !== null;
/** Windows: el archivo está abierto (sonando en otra ventana) o quedó "a medio borrar". */
const inUse = (e: unknown) => ['EPERM', 'EBUSY', 'EACCES'].includes((e as NodeJS.ErrnoException)?.code ?? '');
const IN_USE_MSG = 'O arquivo está em uso (tocando ou aberto). Pare o áudio/vídeo e tente de novo; se continuar, feche e abra o Avivo. / El archivo está en uso (sonando o abierto). Para el audio/video e inténtalo otra vez; si sigue, cierra y abre Avivo.';

/** Medios del perfil: imágenes, videos y audios en data/profiles/<id>/media, servidos en /media/<archivo>. */
export const mediaRoutes: RouteModule = (app, { store }) => {
  const up = multer({
    storage: multer.diskStorage({
      destination: (_q, _f, cb) => cb(null, store.mediaDir()),
      filename: (_q, f, cb) => {
        let name = safeName(f.originalname);
        if (existsSync(join(store.mediaDir(), name))) name = `${basename(name, extname(name))}-${Date.now().toString(36)}${extname(name)}`;
        cb(null, name);
      },
    }),
    // Todo formato conocido entra; los que el navegador no abre se convierten después (si hay ffmpeg).
    fileFilter: (_q, f, cb) => cb(null, mediaKind(f.originalname) !== null),
    limits: { fileSize: 4 * 1024 * 1024 * 1024 },
  });

  // Videos que no se ven negros: se revisan al subirlos y se convierten en segundo plano (src/server/videoOptimize.ts).
  const optimizer = new VideoOptimizer(() => store.mediaDir());
  const lib = new MediaLib();

  app.get('/api/media/optimize', (_q, res) => { res.json({ available: optimizer.available(), jobs: optimizer.list() }); });
  app.post('/api/media/:name/optimize', (q, res) => {
    const name = basename(q.params.name);
    if (mediaKind(name) !== 'video' || !existsSync(join(store.mediaDir(), name))) return res.status(404).json({ error: 'Video no encontrado' });
    const job = optimizer.consider(name);
    if (!job) return res.status(501).json({ error: 'ffmpeg no disponible' });
    res.json(job);
  });

  app.get('/api/media', (_q, res) => {
    const dir = store.mediaDir();
    const files = readdirSync(dir).filter(known).sort((a, b) => a.localeCompare(b, 'pt', { numeric: true, sensitivity: 'base' }));
    const info = lib.info(dir, files);
    res.json(files.map(name => {
      let size = 0, mtime = 0;
      try { const st = statSync(join(dir, name)); size = st.size; mtime = Math.round(st.mtimeMs); } catch { return null; /* se borró o quedó a medio borrar */ }
      const i = info[name];
      return {
        name, url: `/media/${encodeURIComponent(name)}`, type: mediaKind(name)!, size, mtime,
        ...(i?.durationMs ? { durationMs: i.durationMs } : {}),
        ...(i?.thumb ? { thumb: `/media-thumb/${encodeURIComponent(name)}?v=${mtime}&r=2` } : {}),
      };
    }).filter(Boolean));
  });

  /** Miniatura de un video (la arma MediaLib en segundo plano con ffmpeg). */
  app.get('/media-thumb/:name', (q, res) => {
    const f = thumbFile(store.mediaDir(), basename(q.params.name));
    // Sin caché para el "no está" (la miniatura se arma en segundo plano y aparece después). `r` cambia si hubo que
    // invalidar miniaturas viejas guardadas en caché (1.2.0 respondía 404 con caché de un día).
    if (!existsSync(f)) return res.status(404).setHeader('cache-control', 'no-store').end();
    res.setHeader('cache-control', 'max-age=86400');
    // La carpeta .thumbs empieza con punto: sin dotfiles 'allow', express responde 404.
    res.sendFile(f, { dotfiles: 'allow' });
  });

  app.post('/api/media', up.single('file'), async (q, res) => {
    if (!q.file) return res.status(400).json({ error: 'Formato não suportado / Formato no soportado' });
    const dir = store.mediaDir();
    let name = q.file.filename;
    try {
      const kind = mediaKind(name);
      if (kind === 'video') {
        // Los videos raros (AVI, WMV, MKV…) solo se ven después de convertirlos.
        if (needsConversion(name) && !findBins()) {
          rmSync(join(dir, name), { force: true });
          return res.status(415).json({ error: `Este formato de vídeo precisa do conversor, que vem no instalador novo. / Este formato de video necesita el conversor, que viene en el instalador nuevo.` });
        }
        optimizer.consider(name);
      } else {
        name = await convertIfNeeded(dir, name);
      }
      if (kind !== 'image') lib.enqueue(dir, name);
      res.json({ name, url: `/media/${encodeURIComponent(name)}` });
    } catch (e) {
      res.status(415).json({ error: e instanceof Error ? e.message : String(e) });
    }
  });

  /** Renombrar: conserva la extensión; no pisa otro archivo. */
  app.post('/api/media/:name/rename', (q, res) => {
    const dir = store.mediaDir();
    const from = basename(q.params.name);
    const to = renamedFile(from, String(q.body?.to ?? ''));
    if (!existsSync(join(dir, from))) return res.status(404).json({ error: 'Arquivo não encontrado / Archivo no encontrado' });
    if (!to) return res.status(400).json({ error: 'Nome inválido / Nombre inválido' });
    if (to === from) return res.json({ name: to, url: `/media/${encodeURIComponent(to)}` });
    if (existsSync(join(dir, to))) return res.status(409).json({ error: 'Já existe um arquivo com esse nome / Ya existe un archivo con ese nombre' });
    try { renameSync(join(dir, from), join(dir, to)); } catch (e) {
      if (inUse(e)) return res.status(409).json({ error: IN_USE_MSG });
      throw e;
    }
    lib.forget(dir, from);
    if (mediaKind(to) !== 'image') lib.enqueue(dir, to);
    res.json({ name: to, url: `/media/${encodeURIComponent(to)}` });
  });

  app.delete('/api/media/:name', (q, res) => {
    const name = basename(q.params.name);
    try { rmSync(join(store.mediaDir(), name), { force: true }); } catch (e) {
      if (inUse(e)) return res.status(409).json({ error: IN_USE_MSG });
      throw e;
    }
    lib.forget(store.mediaDir(), name);
    res.json({ ok: true });
  });
};
