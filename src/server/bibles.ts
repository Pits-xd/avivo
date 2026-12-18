import { closeSync, existsSync, mkdirSync, openSync, readdirSync, readFileSync, readSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { BibleData } from '../shared/bible/types';

export interface BibleMeta { id: string; abbr: string; name: string; lang: string; license: string; builtin: boolean }
export interface SearchHit { book: number; chapter: number; verse: number; text: string }

const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/**
 * Biblias completas que quedan en memoria (las últimas usadas). Antes se guardaban TODAS para siempre: solo armar la
 * lista de versiones cargaba las 14 (~90 MB que nunca se soltaban). Cada Biblia completa pesa 5-8 MB en memoria.
 */
const KEEP = 3;
/** Textos sin acentos para buscar: pesan casi lo mismo que la Biblia; solo se guarda el de la última búsqueda. */
const KEEP_NORM = 1;

type Meta = Omit<BibleMeta, 'builtin'>;

/** Lee solo el comienzo del archivo para sacar nombre, sigla, idioma y licencia (sin cargar los libros). */
function readHeader(path: string): Meta | null {
  try {
    const fd = openSync(path, 'r');
    const buf = Buffer.alloc(8192);
    const n = readSync(fd, buf, 0, buf.length, 0);
    closeSync(fd);
    const head = buf.subarray(0, n).toString('utf8');
    const cut = head.indexOf(',"books":');
    if (cut < 0) return null;
    const m = JSON.parse(head.slice(0, cut) + '}') as Partial<Meta>;
    return typeof m.name === 'string' && typeof m.abbr === 'string' ? { id: '', abbr: m.abbr, name: m.name, lang: m.lang ?? '', license: m.license ?? '' } : null;
  } catch { return null; }
}

/** Mapa que recuerda el orden de uso y suelta lo más viejo. */
function touch<V>(map: Map<string, V>, key: string, val: V, max: number) {
  map.delete(key);
  map.set(key, val);
  while (map.size > max) map.delete(map.keys().next().value as string);
}

/** Biblias incluidas (resources/bibles) + importadas por el usuario (data/bibles). */
export class Bibles {
  private cache = new Map<string, BibleData>();
  private normCache = new Map<string, string[][][]>();
  private meta = new Map<string, Meta | null>();
  private builtinDirs: string[];
  /** builtinDir: una carpeta o varias (las incluidas y las que llegan por internet, data/bibles-rede). */
  constructor(builtinDir: string | string[], private userDir: string) {
    this.builtinDirs = Array.isArray(builtinDir) ? builtinDir : [builtinDir];
    mkdirSync(userDir, { recursive: true });
  }

  private files(): { id: string; path: string; builtin: boolean }[] {
    const read = (dir: string, builtin: boolean) => existsSync(dir)
      ? readdirSync(dir).filter(f => f.endsWith('.json')).map(f => ({ id: f.slice(0, -5), path: join(dir, f), builtin }))
      : [];
    return [...this.builtinDirs.flatMap(d => read(d, true)), ...read(this.userDir, false)];
  }

  list(): BibleMeta[] {
    return this.files().map(f => {
      if (!this.meta.has(f.id)) {
        // Sin cabecera legible (p. ej. una importada con los libros primero): se carga una vez y se suelta.
        const h = readHeader(f.path) ?? (() => { const b = this.load(f.path); return b ? { id: '', abbr: b.abbr, name: b.name, lang: b.lang, license: b.license } : null; })();
        this.meta.set(f.id, h);
      }
      const m = this.meta.get(f.id);
      return m ? { ...m, id: f.id, builtin: f.builtin } : null;
    }).filter((x): x is BibleMeta => !!x);
  }

  private load(path: string): BibleData | null {
    try { return JSON.parse(readFileSync(path, 'utf8')) as BibleData; } catch { console.warn(`[bibles] no se pudo leer ${path}`); return null; }
  }

  get(id: string): BibleData | null {
    const hit = this.cache.get(id);
    if (hit) { touch(this.cache, id, hit, KEEP); return hit; }
    const f = this.files().find(x => x.id === id);
    if (!f) return null;
    const b = this.load(f.path);
    if (!b) return null;
    b.id = id;
    touch(this.cache, id, b, KEEP);
    return b;
  }

  /** Busca versículos que contengan todas las palabras (sin acentos). */
  search(id: string, query: string, limit = 50): SearchHit[] {
    const b = this.get(id);
    const words = norm(query).split(/\s+/).filter(Boolean);
    if (!b || !words.length) return [];
    let n = this.normCache.get(id);
    if (!n) n = b.books.map(bk => bk.map(ch => ch.map(norm)));
    touch(this.normCache, id, n, KEEP_NORM);
    const hits: SearchHit[] = [];
    for (let bi = 0; bi < n.length; bi++) for (let ci = 0; ci < n[bi].length; ci++) for (let vi = 0; vi < n[bi][ci].length; vi++) {
      const t = n[bi][ci][vi];
      if (words.every(w => t.includes(w))) {
        hits.push({ book: bi + 1, chapter: ci + 1, verse: vi + 1, text: b.books[bi][ci][vi] });
        if (hits.length >= limit) return hits;
      }
    }
    return hits;
  }

  save(b: BibleData): string {
    let id = b.id, i = 2;
    while (this.files().some(f => f.id === id)) id = `${b.id}-${i++}`;
    // La cabecera (nombre, sigla…) va antes de los libros: así la lista no tiene que cargar la Biblia entera.
    const { books, ...head } = b;
    writeFileSync(join(this.userDir, `${id}.json`), JSON.stringify({ ...head, id, books }));
    return id;
  }
}
