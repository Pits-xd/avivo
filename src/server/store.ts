import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync, createWriteStream } from 'node:fs';
import { dirname, join } from 'node:path';
import yazl from 'yazl';
import yauzl from 'yauzl';
import type { BankLang, Playlist, PlayLog, Song, SongBank } from '../shared/types';
import { BANK_LANGS } from '../shared/types';
import { bankLangOf, mergeSongs } from '../shared/bank';

export interface Settings {
  maxLines: number;
  clickToLive: boolean;
  fontFamily: string;
  bibleVersion: string;
  bibleVersion2: string | null;
  [k: string]: unknown;
}
export const DEFAULT_SETTINGS: Settings = {
  maxLines: 4, clickToLive: true, fontFamily: 'Montserrat', bibleVersion: '', bibleVersion2: null,
};

export interface Profile { id: string; name: string }

const SAFE_ID = /^[\w-]{1,80}$/;
export function assertId(id: string) {
  if (!SAFE_ID.test(id)) throw new Error(`id inválido: ${id}`);
}
export function newId(prefix = ''): string {
  return prefix + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}

/** Escribe JSON de forma atómica: archivo temporal + renombrar. */
export function writeJson(file: string, data: unknown) {
  mkdirSync(dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.tmp`;
  writeFileSync(tmp, JSON.stringify(data, null, 2));
  renameSync(tmp, file);
}
export function readJson<T>(file: string): T | null {
  try { return JSON.parse(readFileSync(file, 'utf8')) as T; } catch (e) {
    if (existsSync(file)) console.warn(`[store] archivo dañado, se ignora: ${file}`);
    return null;
  }
}

/** Datos locales por perfil (congregación): data/profiles/<id>/{songs,playlists,media,settings.json}. */
export class Store {
  constructor(readonly root: string) {
    mkdirSync(join(root, 'profiles'), { recursive: true });
    if (!this.profiles().length) {
      const id = this.createProfile('INJ Principal');
      this.setActiveProfile(id);
    }
  }

  private appFile() { return join(this.root, 'app.json'); }
  app(): { activeProfile?: string; pin?: string; [k: string]: unknown } {
    return readJson(this.appFile()) ?? {};
  }
  saveApp(patch: Record<string, unknown>) { writeJson(this.appFile(), { ...this.app(), ...patch }); }

  profiles(): Profile[] {
    const dir = join(this.root, 'profiles');
    return readdirSync(dir, { withFileTypes: true })
      .filter(d => d.isDirectory())
      .map(d => readJson<Profile>(join(dir, d.name, 'profile.json')))
      .filter((p): p is Profile => !!p)
      .sort((a, b) => a.name.localeCompare(b.name));
  }
  activeProfile(): string {
    const id = this.app().activeProfile;
    const list = this.profiles();
    return id && list.some(p => p.id === id) ? id : list[0]?.id;
  }
  setActiveProfile(id: string) {
    assertId(id);
    if (!existsSync(join(this.root, 'profiles', id, 'profile.json'))) throw new Error('perfil no existe');
    this.saveApp({ activeProfile: id });
  }
  createProfile(name: string): string {
    const id = newId('p');
    const dir = join(this.root, 'profiles', id);
    for (const sub of ['songs', 'playlists', 'media']) mkdirSync(join(dir, sub), { recursive: true });
    writeJson(join(dir, 'profile.json'), { id, name });
    return id;
  }
  renameProfile(id: string, name: string) {
    assertId(id);
    writeJson(join(this.root, 'profiles', id, 'profile.json'), { id, name });
  }
  profileDir(id = this.activeProfile()) { return join(this.root, 'profiles', id); }
  mediaDir() { const d = join(this.profileDir(), 'media'); mkdirSync(d, { recursive: true }); return d; }

  private list<T>(sub: string): T[] {
    const dir = join(this.profileDir(), sub);
    if (!existsSync(dir)) return [];
    return readdirSync(dir).filter(f => f.endsWith('.json'))
      .map(f => readJson<T>(join(dir, f))).filter((x): x is T => !!x);
  }

  /** Letras propias de este perfil (sin las del banco). */
  localSongs(): Song[] {
    return this.list<Song>('songs').sort((a, b) => a.title.localeCompare(b.title, 'pt'));
  }
  /** Lo que ve la iglesia: sus letras + el banco central (src/shared/bank.ts). */
  listSongs(): Song[] {
    return mergeSongs(this.localSongs(), this.bankSongs(), this.bankHidden());
  }
  getSong(id: string): Song | null {
    assertId(id);
    const mine = readJson<Song>(join(this.profileDir(), 'songs', `${id}.json`));
    if (mine) return mine;
    const b = this.bankSongs().find(s => s.id === id);
    return b && !this.bankHidden().includes(id) ? { ...b, bank: true } : null;
  }
  /** Guardar una del banco crea una copia propia con el mismo id: el banco no se toca. */
  saveSong(song: Song) {
    assertId(song.id);
    const { bank, ...rest } = song;
    writeJson(join(this.profileDir(), 'songs', `${song.id}.json`), { ...rest, ...(bank || song.fromBank ? { fromBank: true } : {}), updatedAt: Date.now() });
  }
  /** Borra la propia; si era copia de una del banco, vuelve a verse la del banco. Borrar una del banco solo la oculta aquí. */
  deleteSong(id: string) {
    assertId(id);
    const file = join(this.profileDir(), 'songs', `${id}.json`);
    if (existsSync(file)) { rmSync(file, { force: true }); return; }
    if (BANK_LANGS.some(l => this.bank(l)?.songs.some(s => s.id === id))) writeJson(this.hiddenFile(), [...new Set([...this.bankHidden(), id])]);
  }

  // Bancos centrales de letras (uno por idioma), los mismos para todos los perfiles de esta compu.
  // banco.json = portugués (el de la INJ, el de siempre); banco-es.json = español.
  private bankFile(lang: BankLang = 'pt') { return join(this.root, 'banco', lang === 'es' ? 'banco-es.json' : 'banco.json'); }
  private hiddenFile() { return join(this.profileDir(), 'bank-hidden.json'); }
  bank(lang: BankLang = 'pt'): SongBank | null { return readJson<SongBank>(this.bankFile(lang)); }
  saveBank(b: SongBank, lang: BankLang = bankLangOf(b)) { mkdirSync(join(this.root, 'banco'), { recursive: true }); writeJson(this.bankFile(lang), b); }
  /** Qué bancos recibe esta compu. Sin elegir: solo el de portugués. */
  bankLangs(): Record<BankLang, boolean> {
    const v = this.app().bankLangs as Partial<Record<BankLang, boolean>> | undefined;
    return { pt: v?.pt ?? true, es: v?.es ?? false };
  }
  saveBankLangs(v: Partial<Record<BankLang, boolean>>) { this.saveApp({ bankLangs: { ...this.bankLangs(), ...v } }); }
  /** Las letras de los bancos activos, cada una con el idioma de su banco. */
  bankSongs(): Song[] {
    const on = this.bankLangs();
    return BANK_LANGS.filter(l => on[l]).flatMap(l => (this.bank(l)?.songs ?? []).map(s => ({ ...s, bankLang: l })));
  }
  bankHidden(): string[] { return readJson<string[]>(this.hiddenFile()) ?? []; }
  unhideBank() { rmSync(this.hiddenFile(), { force: true }); }

  listPlaylists(): Playlist[] {
    return this.list<Playlist>('playlists').sort((a, b) => b.date.localeCompare(a.date));
  }
  savePlaylist(p: Playlist) { assertId(p.id); writeJson(join(this.profileDir(), 'playlists', `${p.id}.json`), p); }
  deletePlaylist(id: string) { assertId(id); rmSync(join(this.profileDir(), 'playlists', `${id}.json`), { force: true }); }

  /** Historial de canciones proyectadas (Relatório → Músicas tocadas). Solo una entrada por canción cada 10 min. */
  logPlay(songId: string, title: string, at = Date.now()) {
    const file = join(this.profileDir(), 'plays.json');
    const list = readJson<PlayLog[]>(file) ?? [];
    if (list.some(p => p.songId === songId && at - p.at < 10 * 60_000)) return;
    list.push({ songId, title, at });
    writeJson(file, list.slice(-5000));
  }
  plays(songId?: string): PlayLog[] {
    const list = readJson<PlayLog[]>(join(this.profileDir(), 'plays.json')) ?? [];
    return (songId ? list.filter(p => p.songId === songId) : list).sort((a, b) => b.at - a.at);
  }

  getSettings(): Settings {
    return { ...DEFAULT_SETTINGS, ...(readJson<Partial<Settings>>(join(this.profileDir(), 'settings.json')) ?? {}) };
  }
  saveSettings(patch: Partial<Settings>) {
    writeJson(join(this.profileDir(), 'settings.json'), { ...this.getSettings(), ...patch });
  }

  /** Perfil completo en un .zip (canciones, playlists, medios, ajustes). */
  exportProfile(id: string): Promise<Buffer> {
    assertId(id);
    const base = this.profileDir(id);
    const zip = new yazl.ZipFile();
    const walk = (dir: string, rel: string) => {
      for (const e of readdirSync(dir, { withFileTypes: true })) {
        const abs = join(dir, e.name), r = rel ? `${rel}/${e.name}` : e.name;
        if (e.isDirectory()) walk(abs, r); else zip.addFile(abs, r);
      }
    };
    walk(base, '');
    zip.end();
    return new Promise((res, rej) => {
      const chunks: Buffer[] = [];
      zip.outputStream.on('data', (c: Buffer) => chunks.push(c)).on('end', () => res(Buffer.concat(chunks))).on('error', rej);
    });
  }

  importProfile(buf: Buffer, name: string): Promise<string> {
    const id = this.createProfile(name);
    const base = this.profileDir(id);
    return new Promise((res, rej) => {
      yauzl.fromBuffer(buf, { lazyEntries: true }, (err, zf) => {
        if (err || !zf) return rej(err);
        zf.on('entry', (e: yauzl.Entry) => {
          const name = e.fileName;
          // Sin rutas absolutas ni ".." (zip-slip); profile.json se reescribe con el nuevo id.
          if (name.endsWith('/') || name.includes('..') || name.startsWith('/') || name === 'profile.json') return zf.readEntry();
          zf.openReadStream(e, (er, rs) => {
            if (er || !rs) return rej(er);
            const out = join(base, name);
            mkdirSync(dirname(out), { recursive: true });
            rs.pipe(createWriteStream(out)).on('finish', () => zf.readEntry());
          });
        });
        zf.on('end', () => { writeJson(join(base, 'profile.json'), { id, name }); res(id); });
        zf.on('error', rej);
        zf.readEntry();
      });
    });
  }
}
