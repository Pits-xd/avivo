// Puente entre la asistencia de Avivo y la Secretaría del portal (/area/api/porta).
// La clave del portal se guarda solo en este PC (secretaria.json del perfil, fuera de la copia de seguridad) y
// nunca sale hacia los navegadores ni a los logs: todas las llamadas al portal las hace este servidor.
import { join } from 'node:path';
import { cleanMarks, cleanPessoas, isSecKey, type SecInfo, type SecMarks, type SecPessoa, type SecTotals } from '../shared/secretaria';
import { readJson, writeJson } from './store';

export const SEC_FILE = 'secretaria.json';

interface SecFile {
  key?: string;
  cong?: { id: string; nome: string };
  culto?: { id: string; tipo: string; date: string };
}

export class SecError extends Error {
  constructor(public status: number, msg: string) { super(msg); }
}
const ERR_KEY = 'Chave inválida ou desconectada. Gere outra em Secretaria › Agenda › Conectar Avivo.';
const ERR_NET = 'Sem conexão com a Secretaria (confira a internet).';

export interface Secretaria {
  info(): SecInfo;
  setKey(key: string): Promise<SecInfo>;
  clear(): void;
  /** Culto de hoy en la Secretaría (lo busca o lo crea con ese nombre). */
  culto(date: string, tipo: string, force?: boolean): Promise<{ id: string; tipo: string; date: string }>;
  people(date: string): Promise<SecPessoa[]>;
  marks(cultoId: string): Promise<SecMarks>;
  mark(cultoId: string, pessoa: string, sim: boolean): Promise<SecMarks & { ja?: boolean }>;
  totals(cultoId: string, body: SecTotals): Promise<SecMarks>;
  foto(pessoa: string): Promise<{ type: string; body: Buffer }>;
}

export function createSecretaria(dir: () => string, portal: string, fetchImpl: typeof fetch = fetch): Secretaria {
  const file = () => join(dir(), SEC_FILE);
  const read = (): SecFile => readJson<SecFile>(file()) ?? {};
  const write = (f: SecFile) => writeJson(file(), f);
  let lastError = '';
  const peopleCache = new Map<string, { at: number; list: SecPessoa[] }>();

  async function call(path: string, init: RequestInit = {}, key = read().key): Promise<Response> {
    if (!key) throw new SecError(409, 'Secretaria não conectada');
    let r: Response;
    try {
      r = await fetchImpl(`${portal}/area/api/porta${path}`, {
        ...init,
        headers: { authorization: `Bearer ${key}`, ...(init.body ? { 'content-type': 'application/json' } : {}), ...(init.headers ?? {}) },
        signal: AbortSignal.timeout(10_000),
      });
    } catch { lastError = ERR_NET; throw new SecError(502, ERR_NET); }
    if (r.status === 401 || r.status === 403) { lastError = ERR_KEY; throw new SecError(401, ERR_KEY); }
    if (!r.ok) { lastError = `Secretaria respondeu ${r.status}`; throw new SecError(502, lastError); }
    lastError = '';
    return r;
  }
  const json = async (path: string, init?: RequestInit, key?: string) => (await call(path, init, key)).json() as Promise<any>;

  return {
    info() {
      const f = read();
      return { connected: !!f.key, ...(f.cong ? { cong: f.cong } : {}), ...(f.culto ? { culto: f.culto } : {}), ...(lastError ? { error: lastError } : {}) };
    },
    async setKey(raw) {
      const key = String(raw ?? '').trim();
      if (!isSecKey(key)) throw new SecError(400, 'A chave começa com avv_ (copie inteira da Secretaria).');
      const j = await json('', {}, key);
      const cong = j?.cong && j.cong.id ? { id: String(j.cong.id), nome: String(j.cong.nome ?? '') } : undefined;
      write({ key, cong });
      peopleCache.clear();
      return this.info();
    },
    clear() { write({}); peopleCache.clear(); lastError = ''; },
    async culto(date, tipo, force = false) {
      const f = read();
      const t = tipo.trim() || 'Culto';
      // Uno por día: escribir el título letra por letra no crea un culto por cada letra. Cambiarlo es explícito.
      if (f.culto && f.culto.date === date && (!force || f.culto.tipo === t)) return f.culto;
      const j = await json('', { method: 'POST', body: JSON.stringify({ data: date, tipo: t }) });
      const id = String(j?.id ?? j?.culto?.id ?? '');
      if (!id) throw new SecError(502, 'A Secretaria não devolveu o culto');
      const c = { id, tipo: t, date };
      write({ ...read(), culto: c });
      return c;
    },
    async people(date) {
      const hit = peopleCache.get(date);
      if (hit && Date.now() - hit.at < 60_000) return hit.list;
      const j = await json(`?data=${encodeURIComponent(date)}`);
      if (j?.cong?.id) { const f = read(); if (f.key) write({ ...f, cong: { id: String(j.cong.id), nome: String(j.cong.nome ?? '') } }); }
      const list = cleanPessoas(j?.pessoas);
      peopleCache.set(date, { at: Date.now(), list });
      return list;
    },
    async marks(id) { return cleanMarks(await json(`/${encodeURIComponent(id)}`)); },
    async mark(id, pessoa, sim) {
      const j = await json(`/${encodeURIComponent(id)}`, { method: 'POST', body: JSON.stringify({ pessoa, sim }) });
      return { ...cleanMarks(j), ja: !!j?.ja };
    },
    async totals(id, body) { return cleanMarks(await json(`/${encodeURIComponent(id)}/totais`, { method: 'POST', body: JSON.stringify(body) })); },
    async foto(pessoa) {
      const r = await call(`/foto/${encodeURIComponent(pessoa)}`);
      const type = r.headers.get('content-type') ?? 'image/jpeg';
      if (!/^image\//.test(type)) throw new SecError(502, 'foto inválida');
      return { type, body: Buffer.from(await r.arrayBuffer()) };
    },
  };
}
