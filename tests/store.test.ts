import { describe, it, expect, beforeEach } from 'vitest';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Store } from '../src/server/store';
import type { Song } from '../src/shared/types';

const song = (id: string, title = 'Santo'): Song =>
  ({ id, title, sections: [{ id: 'v1', kind: 'verse', label: 'Estrofa 1', lines: ['a'] }], order: [], updatedAt: 1 });

let root: string;
beforeEach(() => { root = mkdtempSync(join(tmpdir(), 'avivo-')); });

describe('Store', () => {
  it('crea perfil por defecto', () => {
    const s = new Store(root);
    expect(s.profiles().length).toBe(1);
    expect(s.activeProfile()).toBe(s.profiles()[0].id);
  });

  it('guarda y lee canciones', () => {
    const s = new Store(root);
    s.saveSong(song('a'));
    expect(s.getSong('a')?.title).toBe('Santo');
    expect(s.listSongs()).toHaveLength(1);
    s.deleteSong('a');
    expect(s.listSongs()).toHaveLength(0);
  });

  it('skips corrupt file', () => {
    const s = new Store(root);
    s.saveSong(song('a'));
    writeFileSync(join(s.profileDir(), 'songs', 'bad.json'), '{no es json');
    expect(s.listSongs().map(x => x.id)).toEqual(['a']);
  });

  it('cambiar de perfil aísla canciones', () => {
    const s = new Store(root);
    s.saveSong(song('a'));
    const id = s.createProfile('Congregação Vila Ramos');
    s.setActiveProfile(id);
    expect(s.listSongs()).toHaveLength(0);
    expect(new Store(root).activeProfile()).toBe(id);
  });

  it('ids con ../ no escapan de la carpeta', () => {
    const s = new Store(root);
    expect(() => s.saveSong(song('../x'))).toThrow();
  });

  it('exporta e importa un perfil', async () => {
    const s = new Store(root);
    s.saveSong(song('a', 'Exportada'));
    const zip = await s.exportProfile(s.activeProfile());
    const id = await s.importProfile(zip, 'Copia');
    s.setActiveProfile(id);
    expect(s.listSongs()[0].title).toBe('Exportada');
    expect(s.profiles().find(p => p.id === id)?.name).toBe('Copia');
  });

  it('ajustes parciales se mezclan', () => {
    const s = new Store(root);
    s.saveSettings({ maxLines: 3 });
    s.saveSettings({ clickToLive: true });
    expect(s.getSettings()).toMatchObject({ maxLines: 3, clickToLive: true });
  });
});
