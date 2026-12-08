import { describe, it, expect } from 'vitest';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { familyFromNameTable, familiesOfFile, fontDirs } from '../src/server/fonts';

/** Tabla "name" mínima con los registros dados (platform, lang, nameId, texto). */
function nameTable(recs: [number, number, number, string][]): Buffer {
  const strs = recs.map(([p, , , s]) => (p === 3 ? Buffer.from(s, 'utf16le').swap16() : Buffer.from(s, 'latin1')));
  const head = Buffer.alloc(6 + recs.length * 12);
  head.writeUInt16BE(0, 0); head.writeUInt16BE(recs.length, 2); head.writeUInt16BE(head.length, 4);
  let off = 0;
  recs.forEach(([p, lang, id], i) => {
    const r = 6 + i * 12;
    head.writeUInt16BE(p, r); head.writeUInt16BE(p === 3 ? 1 : 0, r + 2); head.writeUInt16BE(lang, r + 4);
    head.writeUInt16BE(id, r + 6); head.writeUInt16BE(strs[i].length, r + 8); head.writeUInt16BE(off, r + 10);
    off += strs[i].length;
  });
  return Buffer.concat([head, ...strs]);
}

/** Archivo TrueType mínimo: cabecera + directorio con una sola tabla "name". */
function ttf(table: Buffer): Buffer {
  const h = Buffer.alloc(12 + 16);
  h.writeUInt32BE(0x00010000, 0); h.writeUInt16BE(1, 4);
  h.write('name', 12, 'latin1'); h.writeUInt32BE(28, 20); h.writeUInt32BE(table.length, 24);
  return Buffer.concat([h, table]);
}

describe('fuentes instaladas', () => {
  it('prefiere el nombre tipográfico (16) sobre el de familia (1)', () => {
    const t = nameTable([[3, 0x409, 1, 'Montserrat Light'], [3, 0x409, 16, 'Montserrat']]);
    expect(familyFromNameTable(t)).toBe('Montserrat');
  });

  it('usa el de familia si no hay tipográfico, inglés de Windows primero', () => {
    const t = nameTable([[3, 0x416, 1, 'Fonte'], [3, 0x409, 1, 'Bebas Neue'], [1, 0, 1, 'Mac Name']]);
    expect(familyFromNameTable(t)).toBe('Bebas Neue');
  });

  it('lee la familia desde un archivo .ttf', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'avivo-fonts-'));
    const p = join(dir, 'x.ttf');
    writeFileSync(p, ttf(nameTable([[3, 0x409, 1, 'Mi Fuente']])));
    expect(await familiesOfFile(p)).toEqual(['Mi Fuente']);
  });

  it('un archivo roto no tira error', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'avivo-fonts-'));
    const p = join(dir, 'roto.ttf');
    writeFileSync(p, Buffer.from('hola'));
    expect(await familiesOfFile(p)).toEqual([]);
  });

  it('incluye las fuentes del usuario en Windows', () => {
    const d = fontDirs('win32', { WINDIR: 'C:\\Windows', LOCALAPPDATA: 'C:\\Users\\x\\AppData\\Local' }, 'C:\\Users\\x');
    expect(d.some(x => x.includes('Microsoft') && x.endsWith('Fonts'))).toBe(true);
  });
});
