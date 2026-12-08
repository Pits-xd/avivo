import { describe, it, expect } from 'vitest';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { applyBankOps } from '../src/shared/bank';
import { Store } from '../src/server/store';
import { saveBankAdmin, bankAdminState, publishSongs, unpublishSongs, publishEdited, syncBank } from '../src/server/bank';
import { writeBackup } from '../src/server/backup';
import type { Song, SongBank } from '../src/shared/types';

const song = (id: string, title: string, line = 'Santo'): Song => ({ id, title, sections: [{ id: 'v1', kind: 'verse', label: 'Estrofa', lines: [line] }], order: [], updatedAt: 1 });
const SCRIPT = 'https://script.google.com/macros/s/AKfyc/exec';
const DRIVE = 'https://drive.google.com/file/d/1AbCdEfGhIjKlMnOp/view';
const KEY = 'clave-secreta-123';

/** Apps Script simulado: guarda el "archivo de Drive" en memoria y aplica las mismas operaciones que el .gs. */
function fakeWorld(initial: SongBank, opts: { driveStale?: boolean } = {}) {
  let file = initial;
  const calls: { url: string; method: string; body?: any }[] = [];
  const reply = (obj: unknown, ok = true, status = 200) => ({ ok, status, text: async () => (typeof obj === 'string' ? obj : JSON.stringify(obj)) });
  const impl = (async (url: string, init: any = {}) => {
    const method = init.method ?? 'GET';
    const body = init.body ? JSON.parse(init.body) : undefined;
    calls.push({ url, method, body });
    if (url === SCRIPT && method === 'GET') return reply({ ok: true, name: file.name, version: file.version, count: file.songs.length, updatedAt: file.updatedAt });
    if (url === SCRIPT) {
      if (body.key !== KEY) return reply({ ok: false, error: 'clave' });
      if (!body.ops.length) return reply({ ok: true, check: true, version: file.version, count: file.songs.length });
      file = applyBankOps(file, body.ops, Date.now()).bank;
      return reply({ ok: true, version: file.version, count: file.songs.length });
    }
    // Descarga del banco desde Drive
    return reply(opts.driveStale ? initial : file);
  }) as unknown as typeof fetch;
  return { impl, calls, file: () => file };
}
const bankOf = (songs: Song[], version = 1): SongBank => ({ format: 'avivo-banco', version, name: 'Banco INJ', updatedAt: version * 1000, songs });
const newStore = () => {
  const st = new Store(mkdtempSync(join(tmpdir(), 'avivo-admin-')));
  st.saveApp({ bankUrl: DRIVE });
  return st;
};
const enable = async (st: Store, f: typeof fetch) => saveBankAdmin(st, { scriptUrl: SCRIPT, key: KEY }, f);

describe('applyBankOps (misma lógica que el .gs)', () => {
  it('upsert reemplaza o agrega, delete quita, sube versión y ordena por título', () => {
    const b = bankOf([song('a1', 'Zeta'), song('b2', 'Beta')], 3);
    const r = applyBankOps(b, [
      { op: 'upsert', song: { ...song('a1', 'Alfa'), favorite: true, bank: true } },
      { op: 'upsert', song: song('c3', 'Canto 10') },
      { op: 'upsert', song: song('c4', 'Canto 2') },
      { op: 'delete', id: 'b2' },
      { op: 'upsert', song: { id: '../mal', title: 'x', sections: [] } as any },
      { op: 'delete', id: 'no-existe' },
    ], 5000, 'Otro');
    expect(r.bank.songs.map(s => s.id)).toEqual(['a1', 'c4', 'c3']); // Alfa, Canto 2, Canto 10
    expect(r.bank.songs[0]).not.toHaveProperty('favorite');
    expect(r.bank.songs[0]).not.toHaveProperty('bank');
    expect(r.bank.version).toBe(4);
    expect(r.bank.updatedAt).toBe(5000);
    expect(r.bank.name).toBe('Otro');
    expect(r.applied).toBe(5);
    expect(r.skipped).toBe(1);
    expect(b.songs).toHaveLength(2); // no muta el original
  });
});

describe('modo administrador del banco', () => {
  it('guarda URL y clave, prueba la conexión y nunca devuelve la clave', async () => {
    const w = fakeWorld(bankOf([song('a1', 'A')], 2));
    const st = newStore();
    const r = await enable(st, w.impl);
    expect(r.ok).toBe(true);
    expect(r.keyOk).toBe(true);
    expect(r.count).toBe(1);
    expect(r.active).toBe(true);
    expect(JSON.stringify(r)).not.toContain(KEY);
    expect(JSON.stringify(bankAdminState(st))).not.toContain(KEY);
    expect(bankAdminState(st).hasKey).toBe(true);
    // Guardar otra vez solo con la URL conserva la clave.
    await saveBankAdmin(st, { scriptUrl: SCRIPT }, w.impl);
    expect(bankAdminState(st).hasKey).toBe(true);
    // URL vacía = salir del modo.
    await saveBankAdmin(st, { scriptUrl: '' }, w.impl);
    expect(bankAdminState(st).active).toBe(false);
  });

  it('clave mala: lo dice y no publica nada', async () => {
    const w = fakeWorld(bankOf([song('a1', 'A')]));
    const st = newStore();
    const r = await saveBankAdmin(st, { scriptUrl: SCRIPT, key: 'mala' }, w.impl);
    expect(r.keyOk).toBe(false);
    expect(r.error).toMatch(/Chave|Clave/);
    st.saveSong(song('m1', 'Minha'));
    const p = await publishSongs(st, ['m1'], w.impl);
    expect(p.ok).toBe(false);
    expect(p.error).toMatch(/incorret/);
    expect(w.file().songs).toHaveLength(1);
    expect(st.localSongs().map(s => s.id)).toEqual(['m1']); // sigue local
  });

  it('publicar: sube las letras limpias, borra las copias locales y quedan como del banco', async () => {
    const w = fakeWorld(bankOf([song('a1', 'Aleluia')], 1));
    const st = newStore();
    await enable(st, w.impl);
    st.saveSong({ ...song('m1', 'Minha letra'), favorite: true });
    const r = await publishSongs(st, ['m1', 'no-existe'], w.impl);
    expect(r.ok).toBe(true);
    expect(r.published).toBe(1);
    const sent = w.calls.filter(c => c.method === 'POST' && c.body.ops.length).at(-1)!;
    expect(sent.body.key).toBe(KEY);
    expect(sent.body.ops[0].op).toBe('upsert');
    expect(sent.body.ops[0].song).not.toHaveProperty('favorite');
    expect(w.file().songs.map(s => s.id)).toEqual(['a1', 'm1']);
    expect(st.localSongs()).toHaveLength(0);
    const all = st.listSongs();
    expect(all.map(s => s.id)).toEqual(['a1', 'm1']);
    expect(all.every(s => s.bank)).toBe(true);
  });

  it('si Drive aún trae la versión vieja, igual se ve lo publicado', async () => {
    const w = fakeWorld(bankOf([song('a1', 'Aleluia')], 1), { driveStale: true });
    const st = newStore();
    await enable(st, w.impl);
    st.saveSong(song('m1', 'Minha'));
    await publishSongs(st, ['m1'], w.impl);
    expect(st.listSongs().map(s => s.id).sort()).toEqual(['a1', 'm1']);
  });

  it('quitar del banco: manda delete y la letra deja de verse', async () => {
    const w = fakeWorld(bankOf([song('a1', 'A'), song('b2', 'B')], 1));
    const st = newStore();
    await enable(st, w.impl);
    const r = await unpublishSongs(st, ['a1'], w.impl);
    expect(r.ok).toBe(true);
    expect(w.file().songs.map(s => s.id)).toEqual(['b2']);
    expect(st.listSongs().map(s => s.id)).toEqual(['b2']);
  });

  it('editar una letra del banco siendo admin la publica; si falla, guarda local y avisa', async () => {
    const w = fakeWorld(bankOf([song('a1', 'Aleluia', 'original')], 1));
    const st = newStore();
    await enable(st, w.impl);
    await syncBank(st, w.impl);
    const edited = { ...st.getSong('a1')!, sections: song('a1', 'x', 'cambiada').sections };
    const r = await publishEdited(st, edited, w.impl);
    expect(r.published).toBe(true);
    expect(w.file().songs[0].sections[0].lines[0]).toBe('cambiada');
    expect(st.localSongs()).toHaveLength(0);
    expect(st.getSong('a1')!.sections[0].lines[0]).toBe('Cambiada') // el banco pone cada línea con mayúscula al inicio (textCase);

    // Solo favorito: no se publica (es un dato de esta iglesia).
    const calls = w.calls.length;
    const fav = await publishEdited(st, { ...st.getSong('a1')!, favorite: true }, w.impl);
    expect(fav.published).toBe(false);
    expect(w.calls.length).toBe(calls);

    // Falla de red: no publica y devuelve el aviso.
    const down = (async () => { throw new Error('sin red'); }) as unknown as typeof fetch;
    const bad = await publishEdited(st, { ...st.getSong('a1')!, title: 'Nuevo título' }, down);
    expect(bad.published).toBe(false);
    expect(bad.warn).toMatch(/sin red/);
  });

  it('la clave no sale en la copia de seguridad .avivo', async () => {
    const w = fakeWorld(bankOf([song('a1', 'A')]));
    const st = newStore();
    await enable(st, w.impl);
    st.saveSong(song('m1', 'Minha'));
    const file = join(mkdtempSync(join(tmpdir(), 'avivo-bkx-')), 'c.avivo');
    const m = await writeBackup(st, st.activeProfile(), file);
    const raw = readFileSync(file);
    expect(JSON.stringify(m)).not.toContain(KEY);
    expect(raw.includes(Buffer.from(KEY))).toBe(false);
    expect(JSON.stringify(m)).not.toContain('bankAdmin');
  });
});
