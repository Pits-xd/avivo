import { describe, it, expect } from 'vitest';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Store } from '../src/server/store';
import { installBank, installBundledBank, isNewer, removeBankDuplicates } from '../src/server/bank';
import type { Song } from '../src/shared/types';

const song = (id: string, title: string, line: string): Song => ({ id, title, updatedAt: 0, order: [], sections: [{ id: 'v1', kind: 'verse', label: 'Estrofa 1', lines: [line] }] });
const bank = (v: number, songs: Song[]) => ({ format: 'avivo-banco' as const, version: v, name: 'B', updatedAt: v, songs });

describe('banco instalado a mano', () => {
  it('borra las copias exactas importadas y deja las distintas', () => {
    const store = new Store(mkdtempSync(join(tmpdir(), 'avb-')));
    store.saveSong(song('x1', '001. Chuva de graça', 'Deus prometeu'));
    store.saveSong(song('x2', 'Chuva de graça', 'otra letra distinta'));
    store.saveSong(song('x3', 'Mi canción', 'algo'));
    store.saveSong({ id: 'x4', title: '001. Chuva de graça', updatedAt: 0, order: [], sections: [] });
    const r = installBank(store, bank(2, [song('b1', '001. Chuva de Graça', 'Deus prometeu')]));
    expect(r).toEqual({ version: 2, count: 1, removed: 2 });
    expect(store.localSongs().map(s => s.id).sort()).toEqual(['x2', 'x3']);
    expect(removeBankDuplicates(store)).toBe(0);
  });
  it('la sincronización solo cambia por uno más nuevo', () => {
    expect(isNewer(bank(1, []), bank(2, []))).toBe(false);
    expect(isNewer(bank(3, []), bank(2, []))).toBe(true);
    expect(isNewer(bank(1, []), null)).toBe(true);
  });
  it('una instalación nueva trae el banco del instalador (y no pisa uno más nuevo)', () => {
    const store = new Store(mkdtempSync(join(tmpdir(), 'avn-')));
    installBundledBank(store, 'resources');
    expect(store.bank()?.songs.length).toBeGreaterThan(300);
    store.saveBank({ ...store.bank()!, version: 99 });
    installBundledBank(store, 'resources');
    expect(store.bank()?.version).toBe(99);
  });
});
