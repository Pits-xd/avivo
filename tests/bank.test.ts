import { describe, it, expect } from 'vitest';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { driveDownloadUrl, parseBank, buildBank, mergeSongs } from '../src/shared/bank';
import { Store } from '../src/server/store';
import { syncBank } from '../src/server/bank';
import type { Song, SongBank } from '../src/shared/types';

const song = (id: string, title: string, line = 'Santo'): Song => ({ id, title, sections: [{ id: 'v1', kind: 'verse', label: 'Estrofa', lines: [line] }], order: [], updatedAt: 1 });
const bankOf = (songs: Song[], version = 1): SongBank => ({ format: 'avivo-banco', version, name: 'Banco INJ', updatedAt: version * 1000, songs });
const fakeFetch = (body: unknown, ok = true) => (async () => ({ ok, status: ok ? 200 : 404, text: async () => (typeof body === 'string' ? body : JSON.stringify(body)) })) as unknown as typeof fetch;

describe('banco de letras', () => {
  it('convierte enlaces de compartir de Drive en descarga directa', () => {
    expect(driveDownloadUrl('https://drive.google.com/file/d/1AbCdEfGhIjKlMnOp/view?usp=sharing')).toBe('https://drive.google.com/uc?export=download&id=1AbCdEfGhIjKlMnOp');
    expect(driveDownloadUrl('https://drive.google.com/open?id=1AbCdEfGhIjKlMnOp')).toBe('https://drive.google.com/uc?export=download&id=1AbCdEfGhIjKlMnOp');
    expect(driveDownloadUrl('https://example.com/banco.json')).toBe('https://example.com/banco.json');
  });

  it('rechaza archivos que no son un banco y limpia datos de cada iglesia', () => {
    expect(() => parseBank({ songs: [] })).toThrow();
    const b = parseBank({ ...bankOf([{ ...song('a1', 'A'), favorite: true, themeId: 't' }, { id: 'x' } as any]) });
    expect(b.songs).toHaveLength(1);
    expect(b.songs[0].favorite).toBeUndefined();
    expect(b.songs[0].themeId).toBeUndefined();
  });

  it('las propias tapan a las del banco y las ocultas no se ven', () => {
    const list = mergeSongs([{ ...song('a1', 'Aleluia', 'mía'), fromBank: true }], [song('a1', 'Aleluia'), song('b2', 'Bendito'), song('c3', 'Cristo')], ['c3']);
    expect(list.map(s => s.id)).toEqual(['a1', 'b2']);
    expect(list[0].bank).toBeUndefined();
    expect(list[1].bank).toBe(true);
  });

  it('exportar sube la versión y no lleva favoritos ni fondos', () => {
    const b = buildBank([{ ...song('a1', 'A'), favorite: true, bank: true, bg: { type: 'color', value: '#000' } }], 'Banco INJ', 4, 99);
    expect(b.version).toBe(5);
    expect(b.songs[0]).not.toHaveProperty('favorite');
    expect(b.songs[0]).not.toHaveProperty('bank');
    expect(b.songs[0]).not.toHaveProperty('bg');
  });
});

describe('banco en el servidor', () => {
  const newStore = () => new Store(mkdtempSync(join(tmpdir(), 'avivo-banco-')));

  it('baja el banco por el enlace y lo muestra junto a las letras propias', async () => {
    const st = newStore();
    st.saveSong(song('m1', 'Minha'));
    st.saveApp({ bankUrl: 'https://drive.google.com/file/d/1AbCdEfGhIjKlMnOp/view' });
    const r = await syncBank(st, fakeFetch(bankOf([song('a1', 'Aleluia')])));
    expect(r.ok).toBe(true);
    expect(r.count).toBe(1);
    expect(st.listSongs().map(s => s.title)).toEqual(['Aleluia', 'Minha']);
  });

  it('editar una del banco guarda una copia propia; borrar la copia devuelve la del banco', async () => {
    const st = newStore();
    st.saveBank(bankOf([song('a1', 'Aleluia', 'original')]));
    st.saveSong({ ...st.getSong('a1')!, sections: [{ id: 'v1', kind: 'verse', label: 'Estrofa', lines: ['cambiada'] }] });
    expect(st.getSong('a1')!.sections[0].lines[0]).toBe('cambiada');
    expect(st.getSong('a1')!.fromBank).toBe(true);
    expect(st.bank()!.songs[0].sections[0].lines[0]).toBe('original');
    st.deleteSong('a1');
    expect(st.getSong('a1')!.bank).toBe(true);
    // Borrar la del banco solo la oculta en esta iglesia.
    st.deleteSong('a1');
    expect(st.getSong('a1')).toBeNull();
    expect(st.bank()!.songs).toHaveLength(1);
  });

  it('un banco nuevo no borra las letras propias; un enlace roto se informa', async () => {
    const st = newStore();
    st.saveSong(song('m1', 'Minha'));
    st.saveApp({ bankUrl: 'https://x' });
    await syncBank(st, fakeFetch(bankOf([song('a1', 'A')], 1)));
    await syncBank(st, fakeFetch(bankOf([song('b2', 'B')], 2)));
    expect(st.listSongs().map(s => s.id).sort()).toEqual(['b2', 'm1']);
    const bad = await syncBank(st, fakeFetch('<html>Entrar no Google</html>'));
    expect(bad.ok).toBe(false);
    expect(bad.error).toMatch(/Cualquier persona/);
    expect(st.bank()!.version).toBe(2);
  });
});
