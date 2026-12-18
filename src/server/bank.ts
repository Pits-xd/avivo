import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Store } from './store';
import type { RouteModule } from './server';
import type { BankLang, Song, SongBank } from '../shared/types';
import { BANK_REMOVE } from '../shared/bankCleanup';
import { applyBankOps, buildBank, cleanBankSong, driveDownloadUrl, parseBank, type BankOp } from '../shared/bank';

export interface BankStatus { url: string; at: number | null; ok: boolean; error?: string; version: number | null; count: number; name: string | null; updatedAt: number | null }

/** Cada cuánto se revisa el banco mientras Avivo está abierto. */
const EVERY_MS = 6 * 60 * 60_000;

/**
 * Banco de letras de la INJ en Google Drive (lo publica Camilo). Toda iglesia lo recibe salvo que cambie
 * el enlace o lo borre (enlace vacío = sin banco). Se arma con `npm run bank`.
 */
// 1/12/2026: el banco organizado (v2) en el Drive de la iglesia (decominj). El viejo (1ciPvUo…) quedó en la papelera.
export const DEFAULT_BANK_URL = 'https://drive.google.com/file/d/1lJTbVhXtinN5ovLEN-9BIL6rFtjYB-ta/view';
/** Enlace del banco: el que guardó la iglesia o, si nunca lo tocó, el de la INJ. */
/**
 * Banco de canciones en español (Corario, Manantial de Inspiración, Lluvias de Bendición, infantiles), en el servidor de
 * Avivo (R2 avivo-descargas, /recursos/ en web/updates/worker.js): así llega también a las iglesias que solo reciben OTA.
 */
export const DEFAULT_BANK_ES_URL = 'https://avivo.igrejadonomedejesus.com/recursos/banco-es.json';
export const bankUrlOf = (store: Store, lang: BankLang = 'pt'): string => {
  const v = store.app()[lang === 'es' ? 'bankEsUrl' : 'bankUrl'];
  return v === undefined || v === null ? (lang === 'es' ? DEFAULT_BANK_ES_URL : DEFAULT_BANK_URL) : String(v);
};
const syncKey = (lang: BankLang) => (lang === 'es' ? 'bankSyncEs' : 'bankSync');

/** Baja el banco desde el enlace (Google Drive u otro) y lo guarda si cambió. */
export async function syncBank(store: Store, fetchImpl: typeof fetch = fetch, lang: BankLang = 'pt'): Promise<BankStatus> {
  const url = bankUrlOf(store, lang);
  const status = (patch: Partial<BankStatus>): BankStatus => {
    const b = store.bank(lang);
    const st: BankStatus = { url, at: Date.now(), ok: true, version: b?.version ?? null, count: b?.songs.length ?? 0, name: b?.name ?? null, updatedAt: b?.updatedAt ?? null, ...patch };
    store.saveApp({ [syncKey(lang)]: st });
    return st;
  };
  if (!url) return status({ ok: false, error: 'Falta el enlace del banco' });
  try {
    // x-avivo: el servidor de Avivo solo entrega /recursos/ a la app (Drive la ignora).
    const res = await fetchImpl(driveDownloadUrl(url), { redirect: 'follow', headers: { 'x-avivo': '1' } });
    if (!res.ok) return status({ ok: false, error: `El enlace respondió ${res.status}` });
    const text = await res.text();
    let json: unknown;
    try { json = JSON.parse(text); } catch {
      return status({ ok: false, error: 'El enlace no devolvió el archivo. En Drive: Compartir → "Cualquier persona con el enlace".' });
    }
    const bank = parseBank(json);
    // Solo se cambia por uno MÁS NUEVO: si el enlace todavía tiene el banco viejo, no pisa el que se instaló a mano.
    // Va al banco del enlace aunque el archivo diga otro idioma: cada enlace es de un banco.
    if (isNewer(bank, store.bank(lang))) store.saveBank({ ...bank, lang }, lang);
    return status({});
  } catch (e: any) {
    return status({ ok: false, error: String(e?.message ?? e) });
  }
}

// ---------------------------------------------------------------------------------------------------------------
// Modo administrador: publicar letras al banco por un Google Apps Script (scripts/banco-apps-script.gs).
// Los ajustes (URL + clave) viven en app.json, no en el perfil, y la clave nunca sale: ni en la copia de seguridad
// ni por la API (solo `hasKey`).
// ---------------------------------------------------------------------------------------------------------------

/** Mensaje en portugués y español (el servidor no sabe el idioma de quien lo lee). */
const bi = (pt: string, es: string) => `${pt} / ${es}`;
const SCRIPT_TIMEOUT_MS = 30_000;

export interface BankAdminConf { scriptUrl: string; key: string }
export interface BankAdminStatus { scriptUrl: string; hasKey: boolean; active: boolean; ok?: boolean; keyOk?: boolean; error?: string; name?: string | null; version?: number | null; count?: number }
export interface BankPublishResult { ok: boolean; error?: string; published?: number; version?: number; count?: number }

export function adminConf(store: Store): BankAdminConf {
  const a = (store.app().bankAdmin ?? {}) as Partial<BankAdminConf>;
  return { scriptUrl: String(a.scriptUrl ?? '').trim(), key: String(a.key ?? '') };
}
const isAdminActive = (c: BankAdminConf) => !!c.scriptUrl && !!c.key;
export const bankAdminActive = (store: Store) => isAdminActive(adminConf(store));

/** Lo que ve el cliente: nunca la clave. */
export function bankAdminState(store: Store): BankAdminStatus {
  const c = adminConf(store);
  return { scriptUrl: c.scriptUrl, hasKey: !!c.key, active: isAdminActive(c) };
}

/** Respuesta del script a JSON, o un error claro (Google devuelve una página HTML si el acceso no es "Qualquer pessoa"). */
async function readScript(res: Response): Promise<any> {
  if (!res.ok) throw new Error(bi(`O Apps Script respondeu ${res.status}`, `El Apps Script respondió ${res.status}`));
  const text = await res.text();
  try { return JSON.parse(text); } catch {
    throw new Error(bi('O Apps Script não devolveu dados. Confira a implantação: "Quem pode acessar" = Qualquer pessoa.', 'El Apps Script no devolvió datos. Revisa la implementación: "Quién tiene acceso" = Cualquier persona.'));
  }
}
const scriptError = (r: any): string => {
  const e = String(r?.error ?? '');
  if (e === 'clave') return bi('Chave de administrador incorreta', 'Clave de administrador incorrecta');
  return e || bi('O Apps Script recusou o pedido', 'El Apps Script rechazó el pedido');
};
const netError = (e: any): string =>
  e?.name === 'TimeoutError' || e?.name === 'AbortError'
    ? bi('O Apps Script demorou demais (30 s)', 'El Apps Script tardó demasiado (30 s)')
    : String(e?.message ?? e);

/** POST al script. Apps Script contesta con un 302; fetch lo sigue solo y ahí viene la respuesta. */
async function postScript(conf: BankAdminConf, ops: BankOp[], fetchImpl: typeof fetch): Promise<any> {
  const res = await fetchImpl(conf.scriptUrl, {
    method: 'POST',
    redirect: 'follow',
    // text/plain: así no hay consulta previa (preflight) que Apps Script no sabe contestar.
    headers: { 'content-type': 'text/plain;charset=utf-8' },
    body: JSON.stringify({ key: conf.key, ops }),
    signal: AbortSignal.timeout(SCRIPT_TIMEOUT_MS),
  });
  return readScript(res);
}

/** Guarda URL (+ clave si viene) y prueba la conexión. URL vacía = salir del modo administrador. */
export async function saveBankAdmin(store: Store, body: { scriptUrl?: string; key?: string }, fetchImpl: typeof fetch = fetch): Promise<BankAdminStatus> {
  const prev = adminConf(store);
  const scriptUrl = String(body.scriptUrl ?? prev.scriptUrl).trim();
  if (!scriptUrl) { store.saveApp({ bankAdmin: undefined }); return bankAdminState(store); }
  if (!/^https:\/\//i.test(scriptUrl)) return { ...bankAdminState(store), ok: false, error: bi('A URL do Apps Script deve começar com https://', 'La URL del Apps Script debe empezar con https://') };
  // Clave vacía o ausente = se conserva la que había (el cliente nunca la recibe de vuelta).
  const key = body.key ? String(body.key) : prev.key;
  const conf = { scriptUrl, key };
  store.saveApp({ bankAdmin: conf });
  const st: BankAdminStatus = { ...bankAdminState(store) };
  try {
    const g = await readScript(await fetchImpl(scriptUrl, { redirect: 'follow', signal: AbortSignal.timeout(SCRIPT_TIMEOUT_MS) }));
    if (!g?.ok) return { ...st, ok: false, error: scriptError(g) };
    Object.assign(st, { ok: true, name: g.name ?? null, version: g.version ?? null, count: g.count ?? 0 });
    if (key) {
      // ops vacías = el script solo comprueba la clave, no escribe nada.
      const k = await postScript(conf, [], fetchImpl);
      st.keyOk = !!k?.ok;
      if (!k?.ok) st.error = scriptError(k);
    }
  } catch (e: any) {
    return { ...st, ok: false, error: netError(e) };
  }
  return st;
}

/** Después de que el script aceptó: trae el banco nuevo de Drive; si Drive aún da la versión vieja, aplica lo mismo en local. */
async function refreshAfter(store: Store, ops: BankOp[], version: number | undefined, fetchImpl: typeof fetch) {
  await syncBank(store, fetchImpl).catch(() => {});
  const cur = store.bank();
  if (cur && version !== undefined && cur.version < version) {
    store.saveBank({ ...applyBankOps(cur, ops, Date.now()).bank, version });
  }
}

const lyricsOf = (s: Song) => JSON.stringify([s.title, s.author ?? '', s.key ?? '', s.sections, s.order ?? []]);

/** Publica (upsert) letras propias al banco y borra las copias locales: pasan a ser del banco, sin duplicar. */
export async function publishSongs(store: Store, ids: string[], fetchImpl: typeof fetch = fetch): Promise<BankPublishResult> {
  const conf = adminConf(store);
  if (!isAdminActive(conf)) return { ok: false, error: bi('Modo administrador desligado', 'Modo administrador apagado') };
  const mine = new Map(store.localSongs().map(s => [s.id, s]));
  const songs = [...new Set(ids)].map(id => mine.get(id)).filter((s): s is Song => !!s);
  if (!songs.length) return { ok: false, error: bi('Nenhuma letra sua para publicar', 'No hay letras tuyas para publicar') };
  const ops: BankOp[] = songs.map(s => ({ op: 'upsert', song: cleanBankSong(s) }));
  try {
    const r = await postScript(conf, ops, fetchImpl);
    if (!r?.ok) return { ok: false, error: scriptError(r) };
    for (const s of songs) store.deleteSong(s.id);
    await refreshAfter(store, ops, r.version, fetchImpl);
    return { ok: true, published: songs.length, version: r.version, count: r.count };
  } catch (e: any) {
    return { ok: false, error: netError(e) };
  }
}

/**
 * Unifica el formato de todo el banco (songTidy): sube solo las letras que cambian, de a 100 por llamada al Apps Script.
 * Con `dry` solo cuenta cuántas cambiarían.
 */
export async function tidyWholeBank(store: Store, dry: boolean, fetchImpl: typeof fetch = fetch): Promise<BankPublishResult & { changed?: number; removed?: string[] }> {
  const conf = adminConf(store);
  if (!isAdminActive(conf)) return { ok: false, error: bi('Modo administrador desligado', 'Modo administrador apagado') };
  const songs = store.bank()?.songs ?? [];
  const gone = new Set(BANK_REMOVE.map(x => x.id));
  const removed = songs.filter(s => gone.has(s.id)).map(s => s.title);
  const ops: BankOp[] = [
    ...songs.filter(s => gone.has(s.id)).map(s => ({ op: 'delete' as const, id: s.id })),
    ...songs.filter(s => !gone.has(s.id)).map(s => ({ s, t: cleanBankSong(s) })).filter(({ s, t }) => lyricsOf(s) !== lyricsOf(t)).map(({ t }) => ({ op: 'upsert' as const, song: t })),
  ];
  const changed = ops.length - removed.length;
  if (dry || !ops.length) return { ok: true, changed, removed, published: 0 };
  try {
    let last: any = null;
    for (let i = 0; i < ops.length; i += 100) {
      last = await postScript(conf, ops.slice(i, i + 100), fetchImpl);
      if (!last?.ok) return { ok: false, error: scriptError(last), published: i };
    }
    await refreshAfter(store, ops, last?.version, fetchImpl);
    return { ok: true, changed, removed, published: ops.length, version: last?.version, count: last?.count };
  } catch (e: any) {
    return { ok: false, error: netError(e) };
  }
}
/** Quita letras del banco para todas las iglesias. Si aquí había una copia propia, queda como letra propia común. */
export async function unpublishSongs(store: Store, ids: string[], fetchImpl: typeof fetch = fetch): Promise<BankPublishResult> {
  const conf = adminConf(store);
  if (!isAdminActive(conf)) return { ok: false, error: bi('Modo administrador desligado', 'Modo administrador apagado') };
  const clean = [...new Set(ids)].filter(id => /^[\w-]{1,64}$/.test(id));
  if (!clean.length) return { ok: false, error: bi('Nenhuma letra escolhida', 'Ninguna letra elegida') };
  const ops: BankOp[] = clean.map(id => ({ op: 'delete', id }));
  try {
    const r = await postScript(conf, ops, fetchImpl);
    if (!r?.ok) return { ok: false, error: scriptError(r) };
    for (const s of store.localSongs()) if (clean.includes(s.id) && s.fromBank) store.saveSong({ ...s, fromBank: false });
    await refreshAfter(store, ops, r.version, fetchImpl);
    return { ok: true, published: clean.length, version: r.version, count: r.count };
  } catch (e: any) {
    return { ok: false, error: netError(e) };
  }
}

/**
 * Guardado de una letra con el modo administrador activo. Si es del banco y el administrador cambió la letra
 * (no solo favorito/fondo/tema), se publica en vez de crear copia local. Si no corresponde o falla, published=false
 * (con el aviso si falló) y el llamador la guarda local como siempre.
 */
export async function publishEdited(store: Store, song: Song, fetchImpl: typeof fetch = fetch): Promise<{ published: boolean; warn?: string }> {
  if (!bankAdminActive(store) || !song?.id || !(song.bank || song.fromBank)) return { published: false };
  // El modo administrador publica solo en el banco en portugués: las del banco en español quedan como copia local.
  if (song.bankLang === 'es' || store.bank('es')?.songs.some(s => s.id === song.id)) return { published: false };
  const cur = store.getSong(song.id);
  if (cur && lyricsOf(cur) === lyricsOf(song)) return { published: false };
  const ops: BankOp[] = [{ op: 'upsert', song: cleanBankSong(song) }];
  try {
    const r = await postScript(adminConf(store), ops, fetchImpl);
    if (!r?.ok) return { published: false, warn: scriptError(r) };
    // Sin copia local: queda la del banco. (Solo si existe: deleteSong de una del banco la ocultaría.)
    if (store.localSongs().some(s => s.id === song.id)) store.deleteSong(song.id);
    await refreshAfter(store, ops, r.version, fetchImpl);
    return { published: true };
  } catch (e: any) {
    return { published: false, warn: netError(e) };
  }
}

export function bankStatus(store: Store, lang: BankLang = 'pt'): BankStatus {
  const saved = store.app()[syncKey(lang)] as BankStatus | undefined;
  const b = store.bank(lang);
  return { url: bankUrlOf(store, lang), at: saved?.at ?? null, ok: saved?.ok ?? !!b, error: saved?.error, version: b?.version ?? null, count: b?.songs.length ?? 0, name: b?.name ?? null, updatedAt: b?.updatedAt ?? null };
}

/** ¿El banco `b` es más nuevo que el instalado? */
export function isNewer(b: SongBank, cur: SongBank | null): boolean {
  return !cur || b.version > cur.version || (b.version === cur.version && b.updatedAt > cur.updatedAt);
}

const normTitle = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/^\s*\d{1,4}\s*[.\-–—:)]?\s*/, '').replace(/[^a-z0-9]+/g, '');
const normLyrics = (s: Song) => s.sections.flatMap(x => x.lines).join(' ').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '');

/**
 * Borra las letras propias que son copia de una del banco: mismo título y misma letra, o mismo título y sin letra.
 * Pasa cuando se importa el archivo del banco como canciones. Las copias editadas a propósito (fromBank) y las distintas no se tocan.
 */
export function removeBankDuplicates(store: Store): number {
  // Solo contra los bancos activos: una copia propia de un banco apagado es la única que la iglesia ve.
  const bank = store.bankSongs();
  const keys = new Set(bank.map(s => `${normTitle(s.title)}|${normLyrics(s)}`));
  const titles = new Set(bank.map(s => normTitle(s.title)));
  let n = 0;
  for (const s of store.localSongs()) {
    if (s.fromBank || bank.some(b => b.id === s.id)) continue;
    const t = normTitle(s.title);
    if (!titles.has(t)) continue;
    // Copia exacta, o copia vacía (solo el título: así quedaban al importar el archivo del banco como canciones).
    const lyr = normLyrics(s);
    if (!lyr || keys.has(`${t}|${lyr}`)) { store.deleteSong(s.id); n++; }
  }
  return n;
}

/** Instala un banco desde un archivo (Importar). Reemplaza el que había y limpia las copias duplicadas. */
export function installBank(store: Store, bank: SongBank): { version: number; count: number; removed: number } {
  store.saveBank(bank);
  return { version: bank.version, count: bank.songs.length, removed: removeBankDuplicates(store) };
}

/** Rutas del banco y revisión automática (al abrir y cada 6 h). */
/**
 * Banco que viene dentro del instalador (resources/banco/banco.json): una instalación nueva ya tiene todas las letras,
 * aunque no haya internet. Solo se instala si es más nuevo que el que ya hay.
 */
export function installBundledBank(store: Store, resourcesDir?: string) {
  for (const [lang, name] of [['pt', 'banco.json'], ['es', 'banco-es.json']] as const) {
    try {
      const file = join(resourcesDir ?? 'resources', 'banco', name);
      if (!existsSync(file)) continue;
      const bank = parseBank(JSON.parse(readFileSync(file, 'utf8')));
      if (isNewer(bank, store.bank(lang))) store.saveBank({ ...bank, lang }, lang);
    } catch { /* archivo dañado: se sigue con el que hay */ }
  }
}

/** Estado de los dos bancos y cuáles recibe esta compu. Los campos sueltos son los del banco en portugués (como antes). */
const allStatus = (store: Store) => ({ ...bankStatus(store, 'pt'), langs: store.bankLangs(), es: bankStatus(store, 'es') });
/** Sincroniza los bancos activos que tienen enlace. */
async function syncActive(store: Store) {
  const on = store.bankLangs();
  for (const lang of ['pt', 'es'] as const) if (on[lang] && bankUrlOf(store, lang)) await syncBank(store, fetch, lang);
}

export const bankRoutes: RouteModule = (app, { store, opts }) => {
  installBundledBank(store, opts.resourcesDir);
  app.get('/api/bank', (_q, res) => res.json(allStatus(store)));
  app.post('/api/bank', async (q, res) => {
    const lang: BankLang = q.body?.lang === 'es' ? 'es' : 'pt';
    store.saveApp({ [lang === 'es' ? 'bankEsUrl' : 'bankUrl']: String(q.body?.url ?? '').trim() });
    await syncBank(store, fetch, lang);
    res.json(allStatus(store));
  });
  app.post('/api/bank/sync', async (_q, res) => { await syncActive(store); res.json(allStatus(store)); });
  /** Qué bancos recibe esta compu: {pt?: boolean, es?: boolean}. Al encender uno, se baja si tiene enlace. */
  app.post('/api/bank/langs', async (q, res) => {
    const b = q.body ?? {};
    store.saveBankLangs({ ...(typeof b.pt === 'boolean' ? { pt: b.pt } : {}), ...(typeof b.es === 'boolean' ? { es: b.es } : {}) });
    await syncActive(store).catch(() => {});
    res.json(allStatus(store));
  });
  /** Vuelve a mostrar las del banco que esta iglesia había quitado. */
  app.post('/api/bank/unhide', (_q, res) => { store.unhideBank(); res.json({ ok: true }); });
  /** Quita las letras propias que son copia exacta de una del banco. */
  app.post('/api/bank/dedupe', (_q, res) => res.json({ ...allStatus(store), removed: removeBankDuplicates(store) }));
  /** Para el administrador: todas las letras que ve, listas para subir a Drive como el banco nuevo. */
  app.get('/api/bank/export', (_q, res) => {
    const prev = store.bank();
    const bank = buildBank(store.listSongs().filter(s => s.bankLang !== 'es'), prev?.name ?? 'Banco INJ', prev?.version ?? 0, Date.now());
    res.setHeader('content-type', 'application/json; charset=utf-8');
    res.setHeader('content-disposition', 'attachment; filename="banco-avivo.json"');
    res.end(JSON.stringify(bank));
  });

  // --- Modo administrador (los ajustes nunca devuelven la clave) ---
  app.get('/api/bank/admin', (_q, res) => res.json(bankAdminState(store)));
  app.post('/api/bank/admin', async (q, res) => res.json(await saveBankAdmin(store, q.body ?? {})));
  const idsOf = (b: any): string[] => (Array.isArray(b?.ids) ? b.ids.map(String) : []);
  app.post('/api/bank/publish', async (q, res) => res.json(await publishSongs(store, idsOf(q.body))));
  app.post('/api/bank/unpublish', async (q, res) => res.json(await unpublishSongs(store, idsOf(q.body))));
  app.post('/api/bank/tidy', async (q, res) => res.json(await tidyWholeBank(store, !!q.body?.dry)));

  // Al abrir y en cada revisión: sincroniza y limpia las copias del banco que quedaron como canciones propias.
  const clean = () => { try { removeBankDuplicates(store); } catch { /* nada */ } };
  const run = () => { syncActive(store).then(clean, clean); };
  setTimeout(run, 3000).unref?.();
  setInterval(run, EVERY_MS).unref?.();
};
