import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import type { BibleData } from '../shared/bible/types';
import type { BibleMeta, SearchHit } from './bibles';

/**
 * Biblias con derechos por internet (API.Bible, cuenta de la iglesia): NAA, ARA, ARC, NVT y NVI.
 * Solo las versiones licenciadas en la cuenta (plan gratis: paquete SBB, NVT y paquete Biblica).
 * El texto no se guarda en disco: se pide por capítulo y queda en memoria mientras Avivo está abierto.
 * Cada capítulo mostrado se informa a FUMS (lo exige API.Bible para el conteo de las editoriales).
 */
export const API_VERSIONS: { id: string; abbr: string; name: string; lang: string }[] = [
  { id: '1368c5774fbd64c0-01', abbr: 'NAA', name: 'Nova Almeida Atualizada', lang: 'pt' },
  { id: 'afc24de218ef6e38-01', abbr: 'ARA', name: 'Almeida Revista e Atualizada', lang: 'pt' },
  { id: '3129f41d6c0103b0-01', abbr: 'ARC', name: 'Almeida Revista e Corrigida', lang: 'pt' },
  { id: '41a6caa722a21d88-01', abbr: 'NVT', name: 'Nova Versão Transformadora', lang: 'pt' },
  { id: '35b94e98b2e3a01a-01', abbr: 'NVI', name: 'Nova Versão Internacional', lang: 'pt' },
];

/** Códigos USFM de los 66 libros, en orden canónico (los que usa API.Bible: JHN.3.16). */
export const USFM = ('GEN EXO LEV NUM DEU JOS JDG RUT 1SA 2SA 1KI 2KI 1CH 2CH EZR NEH EST JOB PSA PRO ECC SNG ISA JER LAM EZK ' +
  'DAN HOS JOL AMO OBA JON MIC NAM HAB ZEP HAG ZEC MAL MAT MRK LUK JHN ACT ROM 1CO 2CO GAL EPH PHP COL 1TH 2TH 1TI 2TI ' +
  'TIT PHM HEB JAS 1PE 2PE 1JN 2JN 3JN JUD REV').split(' ');

const BASE = 'https://rest.api.bible/v1';
/**
 * Sin clave propia, Avivo usa la pasarela de la iglesia (web/updates/worker.js): la clave vive allá como secreto y
 * todas las iglesias ven las versiones con licencia. AVIVO_BIBLE_PROXY="" la apaga (pruebas).
 */
const PROXY = process.env.AVIVO_BIBLE_PROXY ?? 'https://avivo.igrejadonomedejesus.com/bible/v1';
const PREFIX = 'api-';
export const isApiId = (id: string) => id.startsWith(PREFIX);
const verOf = (id: string) => API_VERSIONS.find(v => PREFIX + v.abbr.toLowerCase() === id) ?? null;

/** Junta el texto de cada versículo del contenido JSON de API.Bible (sin los números de versículo). */
export function versesFromContent(content: unknown, book: number, chapter: number): string[] {
  const out: string[] = [];
  const prefix = `${USFM[book - 1]}.${chapter}.`;
  const walk = (nodes: any[]) => {
    for (const n of nodes ?? []) {
      if (n?.type === 'tag' && n.name === 'verse') continue; // el número del versículo
      if (n?.type === 'text' && typeof n.text === 'string') {
        const vid: string | undefined = n.attrs?.verseId;
        if (vid?.startsWith(prefix)) {
          const v = parseInt(vid.slice(prefix.length), 10);
          // Un versículo puede seguir en otro párrafo: se unen con espacio (los dobles se quitan al final).
          if (v > 0) out[v - 1] = out[v - 1] ? `${out[v - 1]} ${n.text}` : n.text;
        }
      }
      if (Array.isArray(n?.items)) walk(n.items);
    }
  };
  walk(Array.isArray(content) ? content : []);
  for (let i = 0; i < out.length; i++) out[i] = (out[i] ?? '').replace(/\s+/g, ' ').replace(/\s+([,.;:!?])/g, '$1').trim();
  return out;
}

export class ApiBible {
  private chapters = new Map<string, string[]>();
  private copyright = new Map<string, string>();
  private file: string;
  private session = randomUUID();
  /** Versos por capítulo de una Biblia incluida (para el buscador rápido sin pedir nada a internet). */
  constructor(root: string, private skeleton: () => BibleData | null) { this.file = join(root, 'apibible.json'); }

  private read(): { key?: string; device?: string } {
    try { return existsSync(this.file) ? JSON.parse(readFileSync(this.file, 'utf8')) : {}; } catch { return {}; }
  }
  key(): string { return this.read().key ?? ''; }
  /** Adónde se pide: con clave propia directo a API.Bible; sin ella, por la pasarela de la iglesia. */
  private route(): { base: string; headers: Record<string, string> } | null {
    const key = this.key();
    if (key) return { base: BASE, headers: { 'api-key': key } };
    return PROXY ? { base: PROXY, headers: {} } : null;
  }
  private device(): string {
    const c = this.read();
    if (c.device) return c.device;
    const device = randomUUID();
    writeFileSync(this.file, JSON.stringify({ ...c, device }));
    return device;
  }
  /** Guarda la clave si funciona (prueba pidiendo la lista de Biblias). */
  async setKey(key: string): Promise<boolean> {
    key = key.trim();
    if (key) {
      const r = await fetch(`${BASE}/bibles?language=por`, { headers: { 'api-key': key } }).catch(() => null);
      if (!r?.ok) return false;
    }
    writeFileSync(this.file, JSON.stringify({ ...this.read(), key }));
    this.chapters.clear();
    return true;
  }

  /** El aviso de copyright de cada versión (lo exige API.Bible): se pide una vez y queda en memoria. */
  private askedMeta = false;
  private loadCopyrights(rt: { base: string; headers: Record<string, string> }) {
    if (this.askedMeta) return;
    this.askedMeta = true;
    for (const v of API_VERSIONS) {
      fetch(`${rt.base}/bibles/${v.id}`, { headers: rt.headers }).then(r => (r.ok ? r.json() : null)).then((j: any) => {
        const c = String(j?.data?.copyright ?? '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
        if (c && !this.copyright.has(v.id)) this.copyright.set(v.id, c);
      }).catch(() => { this.askedMeta = false; });
    }
  }

  list(): BibleMeta[] {
    const rt = this.route();
    if (!rt) return [];
    this.loadCopyrights(rt);
    return API_VERSIONS.map(v => ({
      id: PREFIX + v.abbr.toLowerCase(), abbr: v.abbr, name: `${v.name} (internet)`, lang: v.lang,
      license: this.copyright.get(v.id) ?? `${v.name} (${v.abbr}) · via API.Bible`, builtin: true,
    }));
  }

  /** Cantidad de versículos por capítulo (estructura de una Biblia incluida en portugués). */
  counts(): number[][] { return (this.skeleton()?.books ?? []).map(bk => bk.map(ch => ch.length)); }
  chapterCount(book: number): number { return this.skeleton()?.books[book - 1]?.length ?? 0; }

  async chapter(id: string, book: number, chapter: number): Promise<string[] | null> {
    const v = verOf(id);
    const rt = this.route();
    if (!v || !rt || !USFM[book - 1]) return null;
    const k = `${v.id}|${book}|${chapter}`;
    const hit = this.chapters.get(k);
    if (hit) return hit;
    const url = `${rt.base}/bibles/${v.id}/chapters/${USFM[book - 1]}.${chapter}?content-type=json&include-notes=false&include-titles=false&include-chapter-numbers=false&include-verse-numbers=true&include-verse-spans=false`;
    const r = await fetch(url, { headers: rt.headers }).catch(() => null);
    if (!r?.ok) return null;
    const j: any = await r.json().catch(() => null);
    if (!j?.data) return null;
    const verses = versesFromContent(j.data.content, book, chapter);
    if (j.data.copyright) this.copyright.set(v.id, String(j.data.copyright).trim());
    this.chapters.set(k, verses);
    this.fums(j.meta?.fumsToken);
    return verses;
  }

  /** Informe de uso que pide API.Bible (FUMS). Si falla no pasa nada. */
  private fums(token?: string) {
    if (!token) return;
    const u = `https://fums.api.bible/f3?t=${encodeURIComponent(token)}&dId=${this.device()}&sId=${this.session}`;
    fetch(u).catch(() => {});
  }

  /** Arma un BibleData con solo los capítulos pedidos (para armar las diapositivas). */
  async partial(id: string, book: number, chapters: number[]): Promise<BibleData | null> {
    const v = verOf(id);
    if (!v) return null;
    const books: string[][][] = [];
    books[book - 1] = [];
    for (const c of chapters) {
      const vs = await this.chapter(id, book, c);
      if (!vs) return null;
      books[book - 1][c - 1] = vs;
    }
    return { id, abbr: v.abbr, name: v.name, lang: v.lang, license: this.copyright.get(v.id) ?? '', books };
  }

  async search(id: string, query: string, limit = 50): Promise<SearchHit[]> {
    const v = verOf(id);
    const rt = this.route();
    if (!v || !rt || !query.trim()) return [];
    const r = await fetch(`${rt.base}/bibles/${v.id}/search?query=${encodeURIComponent(query)}&limit=${limit}`, { headers: rt.headers }).catch(() => null);
    if (!r?.ok) return [];
    const j: any = await r.json().catch(() => null);
    this.fums(j?.meta?.fumsToken);
    return (j?.data?.verses ?? []).map((x: any) => {
      const [b, c, vv] = String(x.id ?? '').split('.');
      return { book: USFM.indexOf(b) + 1, chapter: +c, verse: +vv, text: String(x.text ?? '').replace(/\s+/g, ' ').trim() };
    }).filter((h: SearchHit) => h.book > 0 && h.chapter > 0 && h.verse > 0);
  }
}
