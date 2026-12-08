import { describe, it, expect } from 'vitest';
import { handleRequest, moveTo, type HandlerDeps } from '../src/client/sala/core';
import { parseRequest } from '../src/shared/sala';
import type { PlaylistEntry } from '../src/shared/types';

function mk(start: PlaylistEntry[] = [{ id: 'e1', kind: 'song', title: 'Santo', refId: 's1' }, { id: 'e2', kind: 'song', title: 'Digno', refId: 's2' }]) {
  let items = start;
  const live: string[] = [];
  const d: HandlerDeps = {
    send: () => {}, songs: () => [{ id: 'a1', title: 'Grande Deus', sections: [], order: [], updatedAt: 0 }],
    playlist: () => ({ items }), maxLines: () => 4, songItem: s => ({ kind: 'song', title: s.title, slides: [] }),
    resolveEntry: async () => null, goLive: it => { live.push(String(it?.title)); }, live: () => ({ item: null, index: 0 }),
    themes: () => [], media: () => [{ name: 'Foto.jpg', url: '/media/Foto.jpg', type: 'image' }], backgrounds: () => [], announcements: () => [],
    bible: async r => (r.startsWith('jo 3') ? { item: { kind: 'bible', title: 'João 3', slides: [{ label: '3:15', lines: ['a'] }, { label: '3:16', lines: ['b'] }, { label: '3:17', lines: ['c'] }, { label: '3:18', lines: ['d'] }] }, index: 1 } : null),
    setPlaylistItems: x => { items = x; },
  };
  return { d, get: () => items, live };
}

describe('armar el culto desde el celular', () => {
  it('valida los pedidos', () => {
    expect(parseRequest({ t: 'cultoAdd', song: 'a1' })).toEqual({ t: 'cultoAdd', song: 'a1' });
    expect(parseRequest({ t: 'cultoAdd' })).toBeNull();
    expect(parseRequest({ t: 'cultoAdd', song: 'x'.repeat(500) })).toBeNull();
    expect(parseRequest({ t: 'cultoMove', id: 'e1', to: 1.5 })).toBeNull();
    expect(parseRequest({ t: 'cultoRemove', id: 'e1' })).toEqual({ t: 'cultoRemove', id: 'e1' });
  });
  it('agrega canción, versículos, foto y texto al final sin proyectar', async () => {
    const { d, get, live } = mk();
    await handleRequest({ t: 'cultoAdd', song: 'grande' }, d);
    await handleRequest({ t: 'cultoAdd', verse: 'jo 3 16-17' }, d);
    await handleRequest({ t: 'cultoAdd', media: 'Foto.jpg' }, d);
    await handleRequest({ t: 'cultoAdd', title: 'Ceia', text: 'Santa Ceia' }, d);
    const it = get();
    expect(it.map(e => [e.kind, e.title])).toEqual([['song', 'Santo'], ['song', 'Digno'], ['song', 'Grande Deus'], ['announcement', 'João 3:16-17'], ['image', 'Foto.jpg'], ['text', 'Ceia']]);
    expect(it[3].data.slides.map((s: any) => s.label)).toEqual(['3:16', '3:17']);
    expect(it[2].refId).toBe('a1');
    expect(new Set(it.map(e => e.id)).size).toBe(it.length);
    expect(live).toEqual([]);
  });
  it('quita y mueve', async () => {
    const { d, get } = mk();
    await handleRequest({ t: 'cultoMove', id: 'e2', to: 0 }, d);
    expect(get().map(e => e.id)).toEqual(['e2', 'e1']);
    await handleRequest({ t: 'cultoRemove', id: 'e2' }, d);
    expect(get().map(e => e.id)).toEqual(['e1']);
    await expect(handleRequest({ t: 'cultoRemove', id: 'zz' }, d)).rejects.toThrow();
  });
  it('sin permiso del anfitrión', async () => {
    const { d } = mk();
    delete d.setPlaylistItems;
    await expect(handleRequest({ t: 'cultoAdd', song: 'grande' }, d)).rejects.toThrow();
  });
  it('moveTo acota', () => {
    expect(moveTo([1, 2, 3], 0, 99)).toEqual([2, 3, 1]);
    expect(moveTo([1, 2, 3], 2, -5)).toEqual([3, 1, 2]);
  });
});
