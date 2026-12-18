import { describe, it, expect } from 'vitest';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Store } from '../src/server/store';
import { installBank, installBundledBank, publishEdited, syncBank } from '../src/server/bank';
import { parseBank } from '../src/shared/bank';
import type { Song } from '../src/shared/types';

const song = (id: string, title: string, line: string): Song => ({ id, title, updatedAt: 0, order: [], sections: [{ id: 'v1', kind: 'verse', label: 'Estrofa 1', lines: [line] }] });
const bank = (v: number, songs: Song[], lang?: 'es') => ({ format: 'avivo-banco' as const, version: v, name: 'B', updatedAt: v, songs, ...(lang ? { lang } : {}) });
const newStore = () => new Store(mkdtempSync(join(tmpdir(), 'avl-')));

describe('bancos por idioma (portugués y español)', () => {
  it('sin elegir nada: solo el banco en portugués', () => {
    const store = newStore();
    installBank(store, bank(1, [song('p1', 'Chuva de graça', 'Deus prometeu')]));
    installBank(store, bank(1, [song('es-1', 'Por fe', 'Por fe yo sé')], 'es'));
    expect(store.bankLangs()).toEqual({ pt: true, es: false });
    expect(store.listSongs().map(s => s.id)).toEqual(['p1']);
    expect(store.getSong('es-1')).toBeNull();
  });

  it('cada iglesia elige: español solo, los dos o ninguno', () => {
    const store = newStore();
    installBank(store, bank(1, [song('p1', 'Chuva de graça', 'Deus prometeu')]));
    installBank(store, bank(1, [song('es-1', 'Por fe', 'Por fe yo sé')], 'es'));
    store.saveBankLangs({ es: true });
    const both = store.listSongs();
    expect(both.map(s => s.id).sort()).toEqual(['es-1', 'p1']);
    expect(both.find(s => s.id === 'es-1')).toMatchObject({ bank: true, bankLang: 'es' });
    expect(both.find(s => s.id === 'p1')).toMatchObject({ bank: true, bankLang: 'pt' });
    store.saveBankLangs({ pt: false });
    expect(store.listSongs().map(s => s.id)).toEqual(['es-1']);
    store.saveBankLangs({ es: false });
    expect(store.listSongs()).toEqual([]);
  });

  it('los bancos no se pisan entre sí ni con las letras propias', () => {
    const store = newStore();
    store.saveSong(song('mia', 'Mi canción', 'algo'));
    installBank(store, bank(5, [song('p1', 'A', 'x')]));
    installBank(store, bank(2, [song('es-1', 'B', 'y')], 'es'));
    expect(store.bank('pt')?.version).toBe(5);
    expect(store.bank('es')?.version).toBe(2);
    store.saveBankLangs({ es: true });
    expect(store.listSongs().map(s => s.id).sort()).toEqual(['es-1', 'mia', 'p1']);
  });

  it('ocultar una del banco en español la oculta solo aquí', () => {
    const store = newStore();
    installBank(store, bank(1, [song('es-1', 'Por fe', 'Por fe yo sé')], 'es'));
    store.saveBankLangs({ es: true });
    store.deleteSong('es-1');
    expect(store.listSongs()).toEqual([]);
    expect(store.bank('es')?.songs).toHaveLength(1);
  });

  it('parseBank guarda el idioma; sin él es portugués', () => {
    expect(parseBank(bank(1, [], 'es')).lang).toBe('es');
    expect(parseBank(bank(1, [])).lang).toBe('pt');
    expect(parseBank({ ...bank(1, []), lang: 'xx' }).lang).toBe('pt');
  });

  it('el instalador trae los dos bancos', () => {
    const store = newStore();
    const res = mkdtempSync(join(tmpdir(), 'avr-'));
    mkdirSync(join(res, 'banco'));
    writeFileSync(join(res, 'banco', 'banco.json'), JSON.stringify(bank(3, [song('p1', 'A', 'x')])));
    writeFileSync(join(res, 'banco', 'banco-es.json'), JSON.stringify(bank(4, [song('es-1', 'B', 'y')], 'es')));
    installBundledBank(store, res);
    expect(store.bank('pt')?.songs.map(s => s.id)).toEqual(['p1']);
    expect(store.bank('es')?.songs.map(s => s.id)).toEqual(['es-1']);
  });

  it('el enlace del banco en español baja a su propio banco', async () => {
    const store = newStore();
    store.saveApp({ bankEsUrl: 'https://ejemplo.test/banco-es.json' });
    const fake = (async () => new Response(JSON.stringify(bank(7, [song('es-9', 'Coro', 'z')])))) as unknown as typeof fetch;
    const st = await syncBank(store, fake, 'es');
    expect(st).toMatchObject({ ok: true, version: 7, count: 1 });
    expect(store.bank('es')?.lang).toBe('es');
    expect(store.bank('pt')).toBeNull();
  });

  it('el modo administrador no publica las del banco en español en el de portugués', async () => {
    const store = newStore();
    installBank(store, bank(1, [song('es-1', 'Por fe', 'Por fe yo sé')], 'es'));
    store.saveApp({ bankAdmin: { scriptUrl: 'https://script.google.com/macros/s/x/exec', key: 'k' } });
    let called = false;
    const fake = (async () => { called = true; return new Response('{}'); }) as unknown as typeof fetch;
    const r = await publishEdited(store, { ...song('es-1', 'Por fe', 'otra letra'), bank: true, bankLang: 'es' }, fake);
    expect(r.published).toBe(false);
    expect(called).toBe(false);
  });
});
