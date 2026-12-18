// Asistencia: quien cuenta entra por /contagem con un código del día (no recibe el PIN del control remoto).
// El operador ve y edita todo por /api/att (con el PIN de siempre desde otra máquina; sin PIN en la misma compu).
import { randomBytes, randomInt } from 'node:crypto';
import { join } from 'node:path';
import express from 'express';
import QRCode from 'qrcode';
import { DEFAULT_GROUPS, attFromInput, attMerge, attTotal, localDate, newCount, type AttCount, type AttGroup } from '../shared/attendance';
import { createPinLimiter, PIN_LOCK_MSG } from './pin';
import { lanIp, type RouteModule } from './server';
import { readJson, writeJson, type Store } from './store';
import { createSecretaria, SecError } from './secretaria';
import { PORTAL_URL, secTotals } from '../shared/secretaria';

interface AttFile {
  code: string; codeDate: string; groups: AttGroup[]; counts: AttCount[];
  /** Sala de hoy en la nube: nombre secreto (va en el link), llave de Avivo y último aviso leído. */
  cloud?: { room: string; key: string; date: string; seq: number };
}

const HISTORY_MAX = 400;
const cleanName = (s: unknown, max = 60) => String(s ?? '').replace(/[\u0000-\u001f]/g, '').trim().slice(0, max);

function cleanGroups(input: unknown): AttGroup[] | null {
  if (!Array.isArray(input)) return null;
  const seen = new Set<string>();
  const out: AttGroup[] = [];
  for (const g of input.slice(0, 30)) {
    const id = cleanName(g?.id, 40).replace(/[^\w-]/g, '');
    const name = cleanName(g?.name);
    if (!id || !name || seen.has(id)) continue;
    seen.add(id);
    out.push({ id, name });
  }
  return out.length ? out : null;
}

export const attendanceRoutes: RouteModule = (app, { store, opts, toOperators }) => {
  const file = (s: Store) => join(s.profileDir(), 'asistencia.json');
  const now = () => (opts.now ?? Date.now)();
  const limit = createPinLimiter(opts.now);
  // Además del límite por IP: muchos códigos malos en total (cualquier IP) cambian el código y avisan al operador.
  const GLOBAL_FAILS = 20, GLOBAL_WINDOW_MS = 10 * 60_000;
  let fails: number[] = [];

  /** Lee el archivo y renueva el código si cambió el día. */
  function load(): AttFile {
    const f = readJson<AttFile>(file(store)) ?? { code: '', codeDate: '', groups: DEFAULT_GROUPS, counts: [] };
    if (!Array.isArray(f.groups) || !f.groups.length) f.groups = DEFAULT_GROUPS;
    if (!Array.isArray(f.counts)) f.counts = [];
    const today = localDate(now());
    if (f.codeDate !== today || !/^\d{4}$/.test(f.code)) {
      f.code = String(randomInt(1000, 10000));
      f.codeDate = today;
      writeJson(file(store), f);
    }
    return f;
  }
  const save = (f: AttFile) => writeJson(file(store), { ...f, counts: f.counts.slice(-HISTORY_MAX) });
  const todayOf = (f: AttFile) => f.counts.find(c => c.date === localDate(now())) ?? null;

  // ---- Por internet (sala en avivo.igrejadonomedejesus.com, src/shared/attRoom.ts) -------------------------------
  // Para quien cuenta sin el Wi-Fi de la iglesia. Avivo sube código, grupos y cuenta; lee cada 4 s los cambios del
  // celular y los avisos. Sin internet todo sigue por la red local como antes.
  const cloud = opts.attCloud?.replace(/\/+$/, '') || '';
  let cloudOk = false;
  let cloudRev = 0;
  let pollUntil = 0;
  let busy = false;
  function room(f: AttFile) {
    const today = localDate(now());
    if (f.cloud?.date !== today) {
      f.cloud = { room: randomBytes(16).toString('base64url'), key: randomBytes(24).toString('base64url'), date: today, seq: 0 };
      cloudRev = 0;
      save(f);
    }
    return f.cloud;
  }
  const setOk = (ok: boolean) => { if (ok !== cloudOk) { cloudOk = ok; toOperators({ type: 'att', event: 'net' }); } };
  /** Sube el estado. Con `withCount` también la cuenta de hoy (lo que hizo el operador o la red local manda). */
  async function cloudPush(withCount: boolean) {
    if (!cloud) return;
    const f = load();
    const c = room(f);
    try {
      const r = await fetch(`${cloud}/att/v1/${c.room}/host`, {
        method: 'PUT', headers: { 'content-type': 'application/json', 'x-avivo-key': c.key },
        body: JSON.stringify({ code: f.code, date: c.date, groups: f.groups, ...(withCount ? { count: todayOf(f) } : {}) }),
        signal: AbortSignal.timeout(8000),
      });
      if (r.ok) cloudRev = Number((await r.json()).rev) || cloudRev;
      setOk(r.ok);
    } catch { setOk(false); }
  }
  /** Lee la sala: avisos nuevos al operador y la cuenta si la cambió el celular. */
  async function cloudPoll() {
    if (!cloud || busy) return;
    busy = true;
    try {
      let f = load();
      const c = room(f);
      const r = await fetch(`${cloud}/att/v1/${c.room}/host?since=${c.seq ?? 0}`, { headers: { 'x-avivo-key': c.key }, signal: AbortSignal.timeout(8000) });
      if (r.status === 404) { await cloudPush(true); return; }
      if (!r.ok) { setOk(false); return; }
      setOk(true);
      const j = await r.json();
      f = load();
      if (j.last === 'phone' && j.rev > cloudRev && j.count?.date === localDate(now())) {
        const t = attMerge(j.count, f.groups);
        f.counts = [...f.counts.filter(x => x.date !== t.date), t].sort((a, b) => a.date.localeCompare(b.date));
      }
      cloudRev = Math.max(cloudRev, Number(j.rev) || 0);
      if (f.cloud) f.cloud.seq = Number(j.seq) || f.cloud.seq;
      save(f);
      for (const e of j.events ?? []) toOperators({ type: 'att', event: e.event, by: e.by, total: e.total });
    } catch { setOk(false); } finally { busy = false; }
  }
  const wake = () => { pollUntil = now() + 8 * 3600_000; };
  if (cloud) {
    // Al abrir Avivo con una sala de hoy (Avivo se cerró en medio del conteo), sigue escuchando.
    if (readJson<AttFile>(file(store))?.cloud?.date === localDate(now())) wake();
    const t = setInterval(() => { if (now() < pollUntil) void cloudPoll(); }, opts.attPollMs ?? 4000);
    t.unref?.();
  }

  /** Guarda la cuenta de hoy (crea o reemplaza) con lo que llegó. */
  function putToday(f: AttFile, body: any, by: string | undefined): AttCount {
    const date = localDate(now());
    const prev = todayOf(f);
    let c = attMerge(prev ?? newCount(date, f.groups), f.groups);
    c = attFromInput(c, body?.groups);
    if (typeof body?.title === 'string') c = { ...c, title: cleanName(body.title, 80) };
    if (typeof body?.lead === 'string') c = { ...c, lead: cleanName(body.lead, 80) };
    if (typeof body?.preach === 'string') c = { ...c, preach: cleanName(body.preach, 80) };
    c = { ...c, at: now(), by: by ?? c.by };
    f.counts = [...f.counts.filter(x => x.date !== date), c].sort((a, b) => a.date.localeCompare(b.date));
    save(f);
    return c;
  }

  async function status(f: AttFile, host: string) {
    const lan = `http://${host}/contagem?c=${f.code}`;
    // Con internet, el link sirve desde cualquier red (datos del celular incluidos); sin internet, el de la red local.
    const net = cloud && cloudOk && f.cloud?.date === localDate(now()) ? 'internet' : 'wifi';
    const link = net === 'internet' ? `${cloud}/contagem?s=${f.cloud!.room}&c=${f.code}` : lan;
    return {
      code: f.code, url: link, net, lan, groups: f.groups, today: todayOf(f), history: f.counts.slice(-60).reverse(),
      qr: await QRCode.toDataURL(link, { margin: 1, width: 220 }),
    };
  }
  // El link usa el IP de la red aunque el operador abra Avivo como localhost.
  const hostFor = (q: express.Request) => {
    const h = q.get('host') ?? '';
    return /^(localhost|127\.|\[::1\])/.test(h) || !h ? `${lanIp()}:${q.socket.localPort}` : h;
  };

  // ---- Secretaría del portal (src/server/secretaria.ts) ----------------------------------------------------------
  // Opcional: sin clave, todo sigue como antes. Con clave, la lista de nombres marca en el culto de hoy del portal,
  // las marcas de los porteros suman al total (named) y cada guardado manda los totales.
  const sec = createSecretaria(() => store.profileDir(), (opts.portalUrl ?? PORTAL_URL).replace(/\/+$/, ''));
  const tipoOf = (f: AttFile) => todayOf(f)?.title.trim() || 'Culto';
  const todayCulto = () => { const f = load(); return sec.culto(localDate(now()), tipoOf(f)); };
  /** Las marcas del portal pasan al registro de hoy como "con nombre en la lista". */
  function setNamed(n: number) {
    const f = load();
    const date = localDate(now());
    const prev = todayOf(f);
    if ((prev?.named ?? 0) === n) return;
    const c: AttCount = { ...(prev ? attMerge(prev, f.groups) : newCount(date, f.groups)), named: n, at: now() };
    f.counts = [...f.counts.filter(x => x.date !== date), c].sort((a, b) => a.date.localeCompare(b.date));
    save(f);
    toOperators({ type: 'att', event: 'update', by: c.by ?? '', total: attTotal(c) });
    void cloudPush(true);
  }
  let totalsTimer: ReturnType<typeof setTimeout> | undefined;
  /** Cada guardado del registro manda los totales a la Secretaría (agrupado: uno cada 3 s como mucho). */
  function pushTotals() {
    if (!sec.info().connected) return;
    clearTimeout(totalsTimer);
    totalsTimer = setTimeout(async () => {
      try {
        const f = load();
        const t = todayOf(f);
        if (!t) return;
        const c = await todayCulto();
        const [m, people] = await Promise.all([sec.marks(c.id), sec.people(c.date)]);
        await sec.totals(c.id, secTotals(t, m.nomes, people));
      } catch { /* sin internet o sin clave: el registro queda guardado aquí igual */ }
    }, opts.secPushMs ?? 3000);
    (totalsTimer as { unref?: () => void }).unref?.();
  }
  const secFail = (res: express.Response, e: unknown) => {
    const err = e instanceof SecError ? e : new SecError(500, String((e as Error)?.message ?? e));
    res.status(err.status).json({ error: err.message, info: sec.info() });
  };
  /** Lista para la pantalla de conteo: personas (sin datos de contacto), marcas del culto de hoy y el culto. */
  async function secList() {
    const c = await todayCulto();
    const [people, marks] = await Promise.all([sec.people(c.date), sec.marks(c.id)]);
    setNamed(marks.nomes.length);
    return { culto: c, people, marks };
  }
  async function secMarks() {
    const c = await todayCulto();
    const marks = await sec.marks(c.id);
    setNamed(marks.nomes.length);
    return { culto: c, marks };
  }
  async function secMark(body: any) {
    const pessoa = cleanName(body?.pessoa, 80);
    if (!pessoa) throw new SecError(400, 'pessoa');
    const c = await todayCulto();
    const marks = await sec.mark(c.id, pessoa, body?.sim !== false);
    setNamed(marks.nomes.length);
    pushTotals();
    return { culto: c, marks };
  }
  async function secFoto(id: string, res: express.Response) {
    const p = await sec.foto(cleanName(id, 80));
    res.set({ 'content-type': p.type, 'cache-control': 'private, max-age=3600' }).send(p.body);
  }

  // ---- Operador (pasa por el PIN de /api) -------------------------------------------------------------------------
  const api = express.Router();
  api.use(express.json({ limit: '64kb' }));
  api.get('/sec', (_q, res) => { res.json(sec.info()); });
  api.put('/sec', async (q, res) => { try { res.json(await sec.setKey(q.body?.key)); } catch (e) { secFail(res, e); } });
  api.delete('/sec', (_q, res) => { sec.clear(); setNamed(0); res.json(sec.info()); });
  // Elegir otro culto del día en la Secretaría (por nombre: lo busca o lo crea).
  api.post('/sec/culto', async (q, res) => {
    try { await sec.culto(localDate(now()), cleanName(q.body?.tipo, 80) || tipoOf(load()), true); res.json(await secList()); } catch (e) { secFail(res, e); }
  });
  api.get('/sec/list', async (_q, res) => { try { res.json(await secList()); } catch (e) { secFail(res, e); } });
  api.get('/sec/marks', async (_q, res) => { try { res.json(await secMarks()); } catch (e) { secFail(res, e); } });
  api.post('/sec/mark', async (q, res) => { try { res.json(await secMark(q.body)); } catch (e) { secFail(res, e); } });
  api.get('/sec/foto/:id', async (q, res) => { try { await secFoto(q.params.id, res); } catch (e) { secFail(res, e); } });
  api.get('/att', async (q, res) => {
    if (cloud) { wake(); if (!cloudOk) void cloudPoll(); }
    res.json(await status(load(), hostFor(q)));
  });
  api.put('/att/groups', async (q, res) => {
    const f = load();
    const g = cleanGroups(q.body?.groups);
    if (!g) { res.status(400).json({ error: 'grupos inválidos' }); return; }
    f.groups = g;
    const t = todayOf(f);
    if (t) f.counts = f.counts.map(c => (c === t ? attMerge(c, g) : c));
    save(f);
    void cloudPush(false);
    res.json(await status(f, hostFor(q)));
  });
  api.put('/att/count', async (q, res) => {
    const f = load();
    const c = putToday(f, q.body, typeof q.body?.by === 'string' ? cleanName(q.body.by) : undefined);
    toOperators({ type: 'att', event: 'update', by: c.by ?? '', total: attTotal(c) });
    void cloudPush(true);
    pushTotals();
    res.json(await status(f, hostFor(q)));
  });
  api.delete('/att/count/:date', async (q, res) => {
    const f = load();
    f.counts = f.counts.filter(c => c.date !== q.params.date);
    save(f);
    if (q.params.date === localDate(now())) void cloudPush(true);
    res.json(await status(f, hostFor(q)));
  });
  app.use('/api', api);

  // ---- Quien cuenta (sin PIN, con el código del día) -------------------------------------------------------------
  const pub = express.Router();
  pub.use(express.json({ limit: '16kb' }));
  pub.use((q, res, next) => {
    const ip = q.socket.remoteAddress ?? '?';
    if (limit.lockedFor(ip)) { res.status(429).json({ error: PIN_LOCK_MSG }); return; }
    const f = load();
    // El código viene en el cuerpo; la foto (GET, en un <img>) lo trae en ?c=.
    if (String(q.body?.code ?? q.query.c ?? '') !== f.code) {
      limit.fail(ip);
      const t = now();
      fails = [...fails.filter(x => t - x < GLOBAL_WINDOW_MS), t];
      if (fails.length >= GLOBAL_FAILS) {
        fails = [];
        f.code = String(randomInt(1000, 10000));
        save(f);
        toOperators({ type: 'att', event: 'rotated' });
        void cloudPush(false);
      }
      res.status(403).json({ error: 'código' });
      return;
    }
    limit.ok(ip);
    res.locals.f = f;
    res.locals.name = cleanName(q.body?.name) || 'Contador';
    next();
  });
  pub.post('/join', (_q, res) => {
    const f: AttFile = res.locals.f;
    const t = todayOf(f);
    res.json({ groups: f.groups, count: t ? attMerge(t, f.groups) : newCount(localDate(now()), f.groups), date: localDate(now()) });
    toOperators({ type: 'att', event: 'join', by: res.locals.name });
  });
  // El celular se pone al día cada tanto (grupos nuevos, correcciones del operador) sin avisar a nadie.
  pub.post('/state', (_q, res) => {
    const f: AttFile = res.locals.f;
    const t = todayOf(f);
    res.json({ count: t ? attMerge(t, f.groups) : newCount(localDate(now()), f.groups) });
  });
  pub.put('/count', (q, res) => {
    const c = putToday(res.locals.f, { ...q.body, done: undefined }, res.locals.name);
    toOperators({ type: 'att', event: 'update', by: c.by ?? '', total: attTotal(c) });
    void cloudPush(true);
    pushTotals();
    res.json({ count: c });
  });
  pub.post('/done', (_q, res) => {
    const f: AttFile = res.locals.f;
    const t = todayOf(f);
    if (!t) { res.status(400).json({ error: 'nada contado' }); return; }
    const c = { ...t, done: true, at: now(), by: res.locals.name };
    f.counts = f.counts.map(x => (x === t ? c : x));
    save(f);
    toOperators({ type: 'att', event: 'done', by: c.by, total: attTotal(c) });
    void cloudPush(true);
    pushTotals();
    res.json({ count: c });
  });
  // Lista de nombres para quien cuenta por la red local (la sala por internet no la tiene: la clave no sale del PC).
  pub.post('/sec/list', async (_q, res) => { if (!sec.info().connected) { res.json({ off: true }); return; } try { res.json(await secList()); } catch (e) { secFail(res, e); } });
  pub.post('/sec/marks', async (_q, res) => { try { res.json(await secMarks()); } catch (e) { secFail(res, e); } });
  pub.post('/sec/mark', async (q, res) => { try { res.json(await secMark(q.body)); } catch (e) { secFail(res, e); } });
  pub.get('/sec/foto/:id', async (q, res) => { try { await secFoto(q.params.id, res); } catch (e) { secFail(res, e); } });
  app.use('/contagem-api', pub);
};
