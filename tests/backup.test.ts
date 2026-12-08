import { describe, it, expect } from 'vitest';
import { mkdtempSync, writeFileSync, readFileSync, existsSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Store } from '../src/server/store';
import { writeBackup, restoreBackup, readManifest, BACKUP_MAGIC } from '../src/server/backup';

const dir = () => mkdtempSync(join(tmpdir(), 'avivo-bk-'));

describe('copia de seguridad .avivo', () => {
  it('guarda todo el perfil y lo restaura idéntico como perfil nuevo', async () => {
    const st = new Store(dir());
    const pid = st.activeProfile();
    st.saveSong({ id: 's1', title: 'Aleluia', sections: [{ id: 'v1', kind: 'verse', label: 'Estrofa', lines: ['Aleluia'] }], order: [], updatedAt: 1 });
    st.savePlaylist({ id: 'pl1', name: 'Culto', date: '2026-11-30', items: [] });
    st.saveSettings({ maxLines: 3 } as any);
    const video = Buffer.alloc(300_000, 7); // "video" binario
    writeFileSync(join(st.mediaDir(), 'intro.mp4'), video);
    mkdirSync(join(st.profileDir(), 'logos'), { recursive: true });
    writeFileSync(join(st.profileDir(), 'logos', 'logo.png'), Buffer.from([1, 2, 3]));
    st.saveApp({ bankUrl: 'https://drive.google.com/file/d/abcdefghijk/view' });

    const file = join(dir(), 'copia.avivo');
    const m = await writeBackup(st, pid, file);
    expect(m.counts.songs).toBe(1);
    expect(m.counts.media).toBe(1);

    // No es un zip a la vista: empieza con nuestra firma y el video no aparece tal cual.
    const raw = readFileSync(file);
    expect(raw.subarray(0, 7).equals(BACKUP_MAGIC)).toBe(true);
    expect(raw.includes(Buffer.from('PK\x03\x04', 'binary'))).toBe(false);

    const st2 = new Store(dir());
    const { id } = await restoreBackup(st2, file);
    st2.setActiveProfile(id);
    expect(st2.getSong('s1')!.title).toBe('Aleluia');
    expect(st2.listPlaylists()[0].name).toBe('Culto');
    expect((st2.getSettings() as any).maxLines).toBe(3);
    expect(readFileSync(join(st2.mediaDir(), 'intro.mp4')).equals(video)).toBe(true);
    expect(existsSync(join(st2.profileDir(), 'logos', 'logo.png'))).toBe(true);
    expect(st2.app().bankUrl).toBe('https://drive.google.com/file/d/abcdefghijk/view');
  });

  it('rechaza archivos que no son una copia de Avivo', async () => {
    const f = join(dir(), 'x.avivo');
    writeFileSync(f, 'PK\x03\x04 esto es un zip cualquiera');
    await expect(readManifest(f)).rejects.toThrow(/no es una copia/);
  });
});
