import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { BANK_REMOVE } from '../src/shared/bankCleanup';

// El banco de letras no va en el repositorio público (letras con derechos): sin él, se salta.
const BANK = resolve(__dirname, '../resources/banco/banco.json');

describe.skipIf(!existsSync(BANK))('limpieza del banco', () => {
  const bank = JSON.parse(readFileSync(BANK, 'utf8'));
  const songs: { id: string; title: string }[] = bank.songs ?? bank;

  it('cada letra a quitar existe en el banco con ese título', () => {
    for (const x of BANK_REMOVE) expect(songs.find(s => s.id === x.id)?.title, x.id).toBe(x.title);
  });

  it('la versión "Essa é a Igreja do Senhor" se queda', () => {
    const keep = songs.filter(s => /igreja do senhor/i.test(s.title) && !BANK_REMOVE.some(x => x.id === s.id));
    expect(keep.length).toBeGreaterThan(0);
  });
});
