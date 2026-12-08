import multer from 'multer';
import { join, resolve } from 'node:path';
import type { RouteModule } from '../server';
import { Bibles } from '../bibles';
import { ApiBible, isApiId } from '../apiBible';
import { resolveRef } from '../../shared/bible/reference';
import { parseReference } from '../../shared/bible/reference';
import { versesToSlides } from '../../shared/bible/slides';
import { parseOpenSong, parseZefania } from '../../shared/bible/importers';

export const bibleRoutes: RouteModule = (app, { opts }) => {
  const bibles = new Bibles(join(opts.resourcesDir ?? resolve('resources'), 'bibles'), join(opts.root, 'bibles'));
  // Biblias con derechos por internet (API.Bible): NAA, ARA, ARC, NVT, NVI. La estructura de capítulos sale de una Biblia incluida en portugués.
  const online = new ApiBible(opts.root, () => bibles.get('blivre') ?? bibles.get('nbv-pt'));
  const up = multer({ storage: multer.memoryStorage(), limits: { fileSize: 60 * 1024 * 1024 } });

  app.get('/api/bibles', (_q, res) => { res.json([...online.list(), ...bibles.list()]); });

  /** Clave de API.Bible (solo desde esta máquina o con PIN): GET dice si hay; PUT la prueba y la guarda. */
  app.get('/api/apibible', (_q, res) => { res.json({ hasKey: !!online.key() }); });
  app.put('/api/apibible', async (q, res) => {
    const ok = await online.setKey(String(q.body?.key ?? ''));
    ok ? res.json({ ok: true, versions: online.list().map(v => v.abbr) }) : res.status(400).json({ error: 'Clave de API.Bible inválida o sin internet.' });
  });

  /** Cantidad de versículos por capítulo de toda la Biblia (para el buscador rápido). */
  app.get('/api/bibles/:id/counts', (q, res) => {
    if (isApiId(q.params.id)) return res.json(online.counts());
    const b = bibles.get(q.params.id);
    res.json((b?.books ?? []).map(bk => bk.map(ch => ch.length)));
  });

  /** Capítulo completo: { verses: string[] }. */
  app.get('/api/bibles/:id/:book/:chapter', async (q, res) => {
    if (isApiId(q.params.id)) {
      const vs = await online.chapter(q.params.id, +q.params.book, +q.params.chapter);
      return vs ? res.json({ verses: vs, chapters: online.chapterCount(+q.params.book) }) : res.status(502).json({ verses: [], error: 'Sem internet ou sem acesso à API.Bible.' });
    }
    const b = bibles.get(q.params.id);
    const verses = b?.books[+q.params.book - 1]?.[+q.params.chapter - 1];
    verses ? res.json({ verses, chapters: b!.books[+q.params.book - 1].length }) : res.status(404).json({ verses: [] });
  });

  app.get('/api/bibles/:id/search', async (q, res) => {
    if (isApiId(q.params.id)) return res.json(await online.search(q.params.id, String(q.query.q ?? '')));
    res.json(bibles.search(q.params.id, String(q.query.q ?? '')));
  });

  /** Diapositivas listas para mandar al vivo: { ref: "jo 3 16" | {book,chapter,from,to}, version, version2? }. */
  app.post('/api/bibles/slides', async (q, res) => {
    const ref = typeof q.body?.ref === 'string' ? parseReference(q.body.ref) : q.body?.ref;
    if (!ref) return res.status(404).json({ slides: [] });
    // Una versión de internet trae solo el capítulo que hace falta.
    const load = (id: string) => (isApiId(id) ? online.partial(id, ref.book, [ref.chapter]) : Promise.resolve(bibles.get(id)));
    const b = await load(String(q.body?.version ?? ''));
    if (!b || !resolveRef(b, ref)) return res.status(404).json({ slides: [], error: isApiId(String(q.body?.version ?? '')) ? 'Sem internet ou sem acesso à API.Bible.' : undefined });
    const second = q.body?.version2 ? await load(String(q.body.version2)) : null;
    res.json({ ref, slides: versesToSlides(b, ref, { second }) });
  });

  /** Importar Biblia Zefania u OpenSong (XML). */
  app.post('/api/bibles/import', up.single('file'), (q, res) => {
    const xml = q.file?.buffer.toString('utf8') ?? '';
    const lang = String(q.body?.lang ?? 'pt');
    const name = String(q.body?.name ?? q.file?.originalname?.replace(/\.[^.]+$/, '') ?? 'Biblia');
    const data = xml.includes('<XMLBIBLE') ? parseZefania(xml, lang) : xml.includes('<bible') ? parseOpenSong(xml, name, lang) : null;
    if (!data) return res.status(400).json({ error: 'Formato no reconocido. Usa Zefania XML u OpenSong XML.' });
    res.json({ id: bibles.save(data) });
  });
};
