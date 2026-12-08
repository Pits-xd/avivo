import { describe, expect, it } from 'vitest';
import yazl from 'yazl';
import yauzl from 'yauzl';
import { zipSync, strToU8 } from 'fflate';
import { backupReminder, buildProfileZip, daysSinceBackup, readProfileZip, safeEntry, DAY_MS } from '../src/shared/profileZip';

const sample = () => ({
  songs: { s1: { id: 's1', title: 'Grande é o Senhor' }, 's-2': { id: 's-2', title: 'Ñandú' } },
  playlists: { pl1: { id: 'pl1', name: 'Culto', date: '2026-11-29', items: [] } },
  media: { 'fondo.jpg': new Uint8Array([255, 216, 255, 0, 1, 2, 3]), 'loop.mp4': new Uint8Array(5000).fill(7) },
  settings: { maxLines: 3, themes: [{ id: 't1', name: 'Oscuro' }] },
  plays: [{ songId: 's1', title: 'Grande é o Senhor', at: 123 }],
});

describe('profileZip', () => {
  it('ida y vuelta conserva todo', () => {
    const back = readProfileZip(buildProfileZip(sample(), { id: 'p1', name: 'INJ' }));
    const s = sample();
    expect(back.songs).toEqual(s.songs);
    expect(back.playlists).toEqual(s.playlists);
    expect(back.settings).toEqual(s.settings);
    expect(back.plays).toEqual(s.plays);
    expect(Object.keys(back.media).sort()).toEqual(['fondo.jpg', 'loop.mp4']);
    expect([...back.media['fondo.jpg']]).toEqual([...s.media['fondo.jpg']]);
    expect(back.media['loop.mp4'].length).toBe(5000);
  });

  it('usa la misma estructura que la app de escritorio', () => {
    const entries = new Set<string>();
    const zip = buildProfileZip(sample(), { id: 'p1', name: 'INJ' });
    return new Promise<void>((res, rej) => yauzl.fromBuffer(Buffer.from(zip), { lazyEntries: true }, (err, zf) => {
      if (err || !zf) return rej(err);
      zf.on('entry', e => { entries.add(e.fileName); zf.readEntry(); });
      zf.on('end', () => {
        expect([...entries].sort()).toEqual(['media/fondo.jpg', 'media/loop.mp4', 'playlists/pl1.json', 'plays.json', 'profile.json', 'settings.json', 'songs/s-2.json', 'songs/s1.json']);
        res();
      });
      zf.readEntry();
    }));
  });

  it('lee un zip hecho por la app de escritorio (yazl)', async () => {
    const z = new yazl.ZipFile();
    z.addBuffer(Buffer.from(JSON.stringify({ id: 'p9', name: 'Desk' })), 'profile.json');
    z.addBuffer(Buffer.from(JSON.stringify({ id: 'sx', title: 'Desde escritorio' })), 'songs/sx.json');
    z.addBuffer(Buffer.from('hola'), 'media/a.mp3');
    z.addBuffer(Buffer.from(JSON.stringify({ maxLines: 5 })), 'settings.json');
    z.end();
    const chunks: Buffer[] = [];
    await new Promise<void>(res => z.outputStream.on('data', c => chunks.push(c)).on('end', () => res()));
    const d = readProfileZip(new Uint8Array(Buffer.concat(chunks)));
    expect(d.songs.sx).toEqual({ id: 'sx', title: 'Desde escritorio' });
    expect(new TextDecoder().decode(d.media['a.mp3'])).toBe('hola');
    expect(d.settings).toEqual({ maxLines: 5 });
    expect(d.plays).toBeUndefined();
  });

  it('ignora rutas peligrosas (zip-slip)', () => {
    const zip = zipSync({ '../evil.json': strToU8('{}'), 'songs/ok.json': strToU8('{"id":"ok"}'), 'media/../x.jpg': strToU8('x') });
    const d = readProfileZip(zip);
    expect(Object.keys(d.songs)).toEqual(['ok']);
    expect(Object.keys(d.media)).toEqual([]);
    expect(safeEntry('/abs')).toBe(false);
    expect(safeEntry('a/../b')).toBe(false);
    expect(safeEntry('media/a.jpg')).toBe(true);
  });

  it('rechaza lo que no es una copia de Avivo', () => {
    expect(() => readProfileZip(new Uint8Array([1, 2, 3, 4]))).toThrow(/zip válido/);
    expect(() => readProfileZip(zipSync({ 'otra-cosa.txt': strToU8('hola') }))).toThrow(/copia de seguridad/);
    expect(() => readProfileZip(zipSync({ 'songs/a.json': strToU8('{no es json') }))).toThrow(/dañado/);
  });
});

describe('recordatorio de copia', () => {
  const now = Date.UTC(2026, 10, 29);
  it('cuenta días enteros', () => {
    expect(daysSinceBackup(now - 3 * DAY_MS - 5000, now)).toBe(3);
    expect(daysSinceBackup(undefined, now)).toBeNull();
    expect(daysSinceBackup(now + DAY_MS, now)).toBe(0);
  });
  it('avisa desde los 7 días o si nunca hubo copia', () => {
    expect(backupReminder(now - 6 * DAY_MS, now)).toBeNull();
    expect(backupReminder(now - 9 * DAY_MS, now)).toMatch(/Hace 9 días que no guardas una copia/);
    expect(backupReminder(undefined, now)).toMatch(/Todavía no/);
  });
});
