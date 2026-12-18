import { tidySong } from './songTidy';
import type { BankLang, Song, SongBank } from './types';
import { fixSongCase } from './textCase';

/**
 * Banco central de letras: el administrador exporta un archivo y lo sube a Google Drive;
 * cada Avivo lo baja solo. Las letras propias de cada iglesia quedan aparte y nunca se pisan.
 */

/** Convierte un enlace de "compartir" de Google Drive en uno de descarga directa. Otros enlaces quedan igual. */
export function driveDownloadUrl(link: string): string {
  const s = link.trim();
  if (!s) return '';
  const id = s.match(/\/file\/d\/([\w-]{10,})/)?.[1] ?? s.match(/[?&]id=([\w-]{10,})/)?.[1];
  if (id && /drive\.google\.com|docs\.google\.com/.test(s)) return `https://drive.google.com/uc?export=download&id=${id}`;
  return s;
}

const isSong = (x: any): x is Song =>
  x && typeof x.id === 'string' && /^[\w-]{1,64}$/.test(x.id) && typeof x.title === 'string' && Array.isArray(x.sections);

/** Idioma de un banco: 'es' solo si lo dice; cualquier otro (o ninguno) es el de portugués. */
export const bankLangOf = (b: { lang?: unknown } | null | undefined): BankLang => (b?.lang === 'es' ? 'es' : 'pt');

/** Lee y limpia un archivo de banco. Lanza un error claro si no es un banco de Avivo. */
export function parseBank(raw: unknown): SongBank {
  const b = raw as Partial<SongBank> | null;
  if (!b || b.format !== 'avivo-banco' || !Array.isArray(b.songs)) throw new Error('El archivo no es un banco de letras de Avivo');
  const songs = b.songs.filter(isSong).map(s => {
    const { fromBank: _f, bank: _b, bankLang: _l, favorite: _fav, bg: _bg, themeId: _t, ...rest } = s;
    // Mismo formato en todas: ninguna línea toda en mayúsculas (ver textCase.ts).
    return fixSongCase({ ...rest, order: Array.isArray(s.order) ? s.order : [] });
  });
  return { format: 'avivo-banco', version: Number(b.version) || 0, name: String(b.name ?? 'Banco'), updatedAt: Number(b.updatedAt) || 0, songs, lang: bankLangOf(b) };
}

/** Arma el archivo del banco con las canciones que ve el administrador (sin datos de su iglesia: favoritos, fondos, temas). */
export function buildBank(songs: Song[], name: string, prevVersion: number, now: number, lang: BankLang = 'pt'): SongBank {
  const clean = songs.map(s => {
    const { fromBank: _f, bank: _b, bankLang: _l, favorite: _fav, bg: _bg, themeId: _t, ...rest } = s;
    return rest as Song;
  });
  return { format: 'avivo-banco', version: prevVersion + 1, name, updatedAt: now, songs: clean, ...(lang === 'es' ? { lang } : {}) };
}

/**
 * Lo que ve una iglesia: sus letras + las del banco que no tapó con una copia propia ni ocultó.
 * Las del banco van marcadas con bank: true.
 */
export function mergeSongs(local: Song[], bank: Song[], hidden: string[] = []): Song[] {
  const mine = new Set(local.map(s => s.id));
  const hide = new Set(hidden);
  const fromBank = bank.filter(s => !mine.has(s.id) && !hide.has(s.id)).map(s => ({ ...s, bank: true }));
  return [...local, ...fromBank].sort((a, b) => a.title.localeCompare(b.title, 'pt'));
}

/** Una operación del administrador sobre el banco: agregar/reemplazar una letra o quitarla. */
export type BankOp = { op: 'upsert'; song: Song } | { op: 'delete'; id: string };

/** Quita lo propio de cada iglesia (favorito, fondo, tema, marcas de banco) de una letra antes de publicarla. */
export function cleanBankSong(s: Song): Song {
  const { fromBank: _f, bank: _b, bankLang: _l, favorite: _fav, bg: _bg, themeId: _t, ...rest } = s;
  // Todo lo que entra al banco va con el formato unificado (songTidy.ts): títulos parejos, líneas limpias.
  return tidySong({ ...rest, order: Array.isArray(s.order) ? s.order : [] } as Song);
}

/**
 * Aplica las operaciones del administrador al banco, una por una: upsert reemplaza por id o agrega, delete quita.
 * Sube la versión, pone la fecha y ordena por título. Las operaciones inválidas se saltan (se cuentan en `skipped`).
 * Hay una copia de esta lógica en scripts/banco-apps-script.gs: si cambias una, cambia la otra.
 */
export function applyBankOps(bank: SongBank, ops: BankOp[], now: number, name?: string): { bank: SongBank; applied: number; skipped: number } {
  let songs = [...bank.songs];
  let applied = 0, skipped = 0;
  for (const o of ops) {
    if (o && o.op === 'upsert' && isSong(o.song)) {
      const s = cleanBankSong(o.song);
      const i = songs.findIndex(x => x.id === s.id);
      if (i >= 0) songs[i] = s; else songs.push(s);
      applied++;
    } else if (o && o.op === 'delete' && typeof o.id === 'string' && /^[\w-]{1,64}$/.test(o.id)) {
      songs = songs.filter(x => x.id !== o.id);
      applied++;
    } else skipped++;
  }
  songs.sort((a, b) => a.title.localeCompare(b.title, 'pt', { numeric: true }));
  return { bank: { ...bank, name: name || bank.name, version: (Number(bank.version) || 0) + 1, updatedAt: now, songs }, applied, skipped };
}
