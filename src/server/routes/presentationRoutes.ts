import express from 'express';
import multer from 'multer';
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { basename, extname, join } from 'node:path';
import type { RouteModule } from '../server';
import { cleanName, newPresId, pageFile, parseManifest, PRES_DIR, PRES_ID, thumbFile, type PresManifest } from '../../shared/presentation';
import { cleanDir, convertToPdf, detectConverters, newWorkDir, OFFICE_EXT, realEnv, sweepOldWorkDirs } from '../presentations';

/**
 * Apresentações: carpeta <media>/presentations/<id>/ con p001.png…, t001.jpg… y manifest.json.
 * El cliente dibuja el PDF (pdf.js) y sube las páginas; el PowerPoint se convierte aquí a PDF y vuelve al cliente.
 */
export const presentationRoutes: RouteModule = (app, { store }) => {
  const root = () => { const d = join(store.mediaDir(), PRES_DIR); mkdirSync(d, { recursive: true }); return d; };
  const dirOf = (id: string) => (PRES_ID.test(id) ? join(root(), id) : null);
  const readManifest = (id: string): PresManifest | null => {
    const d = dirOf(id);
    if (!d) return null;
    try { return parseManifest(JSON.parse(readFileSync(join(d, 'manifest.json'), 'utf8'))); } catch { return null; }
  };
  sweepOldWorkDirs();

  app.get('/api/presentations/converter', (_q, res) => {
    const list = detectConverters(realEnv());
    res.json({ available: list.length > 0, kind: list[0]?.kind ?? null, all: list.map(c => c.kind) });
  });

  app.get('/api/presentations', (_q, res) => {
    const out: PresManifest[] = [];
    for (const n of readdirSync(root())) { const m = readManifest(n); if (m) out.push(m); }
    res.json(out.sort((a, b) => b.createdAt - a.createdAt));
  });

  app.get('/api/presentations/:id', (q, res) => {
    const m = readManifest(String(q.params.id));
    if (!m) return res.status(404).json({ error: 'Apresentação não encontrada' });
    res.json(m);
  });

  // PowerPoint/ODP -> PDF (el cliente lo dibuja). Una conversión a la vez: PowerPoint por COM no es reentrante.
  let busy = false;
  const upload = multer({
    storage: multer.diskStorage({
      destination: (_q, _f, cb) => cb(null, newWorkDir()),
      filename: (_q, f, cb) => cb(null, `in${extname(f.originalname).toLowerCase() || '.pptx'}`),
    }),
    fileFilter: (_q, f, cb) => cb(null, OFFICE_EXT.test(f.originalname)),
    limits: { fileSize: 500 * 1024 * 1024 },
  });
  app.post('/api/presentations/convert', upload.single('file'), async (q, res) => {
    const f = q.file;
    if (!f) return res.status(400).json({ error: 'Formato não suportado' });
    const work = join(f.path, '..');
    const done = () => cleanDir(work);
    const conv = detectConverters(realEnv())[0];
    if (!conv) { done(); return res.status(501).json({ error: 'no-converter' }); }
    if (busy) { done(); return res.status(429).json({ error: 'busy' }); }
    busy = true;
    try {
      const pdf = await convertToPdf(f.path, work, conv);
      res.on('close', done);
      res.type('application/pdf').sendFile(pdf, err => { if (err && !res.headersSent) res.status(500).json({ error: String(err) }); });
    } catch (e: any) {
      done();
      res.status(500).json({ error: String(e?.message ?? e) });
    } finally { busy = false; }
  });

  // Importar: 1) crear carpeta, 2) subir páginas, 3) escribir el manifiesto (recién ahí aparece en la lista).
  app.post('/api/presentations', (_q, res) => {
    const id = newPresId();
    mkdirSync(join(root(), id), { recursive: true });
    res.json({ id });
  });
  const raw = express.raw({ type: () => true, limit: '40mb' });
  app.put('/api/presentations/:id/page/:n', raw, (q, res) => {
    const d = dirOf(String(q.params.id));
    const n = Number(q.params.n);
    if (!d || !existsSync(d) || !Number.isInteger(n) || n < 1 || n > 2000) return res.status(400).json({ error: 'Página inválida' });
    if (!Buffer.isBuffer(q.body) || !q.body.length) return res.status(400).json({ error: 'Sem imagem' });
    writeFileSync(join(d, q.query.thumb ? thumbFile(n) : pageFile(n)), q.body);
    res.json({ ok: true });
  });
  app.put('/api/presentations/:id', (q, res) => {
    const id = String(q.params.id);
    const d = dirOf(id);
    if (!d || !existsSync(d)) return res.status(404).json({ error: 'Apresentação não encontrada' });
    const prev = readManifest(id);
    const m = parseManifest({ ...q.body, id, createdAt: prev?.createdAt ?? Date.now() });
    if (!m) return res.status(400).json({ error: 'Manifesto inválido' });
    for (let i = 1; i <= m.pages; i++) if (!existsSync(join(d, pageFile(i)))) return res.status(400).json({ error: `Falta a página ${i}` });
    writeFileSync(join(d, 'manifest.json'), JSON.stringify(m));
    res.json(m);
  });
  app.post('/api/presentations/:id/rename', (q, res) => {
    const id = String(q.params.id);
    const m = readManifest(id);
    if (!m) return res.status(404).json({ error: 'Apresentação não encontrada' });
    const next = { ...m, name: cleanName(String(q.body?.name ?? ''), m.name) };
    writeFileSync(join(dirOf(id)!, 'manifest.json'), JSON.stringify(next));
    res.json(next);
  });
  app.delete('/api/presentations/:id', (q, res) => {
    const d = dirOf(String(q.params.id));
    if (d && basename(d).startsWith('pr-')) rmSync(d, { recursive: true, force: true });
    res.json({ ok: true });
  });
};

