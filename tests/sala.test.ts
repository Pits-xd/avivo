import { tr } from '../src/client/i18n';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { buildCatalogs, buildSalaState, createPublisher, findSong, handleRequest, norm, stateKey, type HandlerDeps } from '../src/client/sala/core';
import { initialState } from '../src/shared/live';
import type { LiveItem, LiveState, PlaylistEntry, Song } from '../src/shared/types';
import type { SalaState } from '../src/shared/sala';
import { newTheme } from '../src/shared/theme';

const song = (id: string, title: string): Song => ({ id, title, sections: [], order: [], updatedAt: 0 });
const item: LiveItem = { kind: 'song', title: 'Santo', slides: [{ label: 'Coro', lines: ['Santo', 'Santo'] }, { label: 'V1', lines: ['a'] }] };

describe('buildSalaState', () => {
  it('compacta el vivo y el culto', () => {
    const live: LiveState = { ...initialState(), item, index: 1, mode: 'black' };
    const s = buildSalaState(live, { items: [{ id: 'e1', kind: 'song', title: 'Santo' }] });
    expect(s).toEqual({ title: 'Santo', kind: 'song', index: 1, mode: 'black',
      slides: [{ label: 'Coro', text: 'Santo\nSanto' }, { label: 'V1', text: 'a' }], playlist: [{ id: 'e1', title: 'Santo', kind: 'song' }] });
  });
  it('sin nada en vivo', () => {
    const s = buildSalaState(initialState(), null);
    expect(s.title).toBeNull(); expect(s.slides).toEqual([]); expect(s.playlist).toEqual([]);
  });
});

describe('findSong', () => {
  const songs = [song('a1', 'Grande é o Senhor'), song('b2', 'Grande Deus'), song('c3', 'Santo, Santo')];
  it('por id', () => expect(findSong(songs, 'b2')?.title).toBe('Grande Deus'));
  it('ignora acentos y mayúsculas', () => expect(findSong(songs, 'GRANDE E O SENHOR')?.id).toBe('a1'));
  it('empieza con: gana el título más corto', () => expect(findSong(songs, 'grande')?.id).toBe('b2'));
  it('todas las palabras', () => expect(findSong(songs, 'senhor grande')?.id).toBe('a1'));
  it('sin parecido', () => { expect(findSong(songs, 'zzz')).toBeNull(); expect(findSong(songs, '  ')).toBeNull(); });
  it('norm', () => expect(norm('  Ñandú, ¡Ya! ')).toBe('nandu ya'));
});

describe('createPublisher', () => {
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); });
  const base = (i: number) => ({ ...buildSalaState(initialState(), null), index: i });

  it('manda solo si cambió y sube rev', () => {
    const sent: SalaState[] = [];
    const p = createPublisher(s => sent.push(s), 250);
    p.push(base(0)); vi.advanceTimersByTime(0);
    p.push(base(0)); vi.advanceTimersByTime(1000);
    expect(sent.map(s => s.rev)).toEqual([1]);
    p.push(base(1)); vi.advanceTimersByTime(300);
    expect(sent.map(s => s.rev)).toEqual([1, 2]);
  });
  it('máximo 4 por segundo y queda el último', () => {
    const sent: SalaState[] = [];
    const p = createPublisher(s => sent.push(s), 250);
    for (let i = 0; i < 20; i++) { p.push(base(i)); vi.advanceTimersByTime(10); }
    vi.advanceTimersByTime(1000);
    expect(sent.length).toBeLessThanOrEqual(5);
    expect(sent.at(-1)!.index).toBe(19);
  });
  it('resend vuelve a mandar lo mismo', () => {
    const sent: SalaState[] = [];
    const p = createPublisher(s => sent.push(s), 250);
    p.push(base(3)); vi.advanceTimersByTime(300);
    p.resend(); vi.advanceTimersByTime(300);
    expect(sent.map(s => s.index)).toEqual([3, 3]);
  });
});

describe('handleRequest', () => {
  const entries: PlaylistEntry[] = [{ id: 'e1', kind: 'song', title: 'Santo' }];
  let liveItem: LiveItem | null = item;
  let anns: LiveItem[] = [{ kind: 'text', title: 'Retiro', slides: [{ label: 'a', lines: ['x'] }] }];
  const mk = () => {
    const log: string[] = [];
    liveItem = item; anns = [{ kind: 'text', title: 'Retiro', slides: [{ label: 'a', lines: ['x'] }] }];
    const d: HandlerDeps = {
      send: c => { log.push(`cmd:${c.t}${c.t === 'background' ? `:${c.bg.type}:${c.bg.value}` : c.t === 'announcements' ? `:${c.action}:${c.items?.length ?? 0}` : c.t === 'show' ? `:${c.item.theme?.id}:${c.index}` : ''}`); },
      songs: () => [song('a1', 'Grande Deus')],
      playlist: () => ({ items: entries }),
      maxLines: () => 4,
      songItem: s => ({ kind: 'song', title: s.title, slides: [{ label: 'x', lines: ['x'] }], refId: s.id }),
      resolveEntry: async e => (e.id === 'e1' ? item : null),
      goLive: (it, i) => { log.push(`live:${it?.title}:${i}`); },
      live: () => ({ item: liveItem, index: 1 }),
      themes: () => [{ ...newTheme('Dorado'), id: 't1', bg: { type: 'generated', value: 'aurora' } }, { ...newTheme('Simple'), id: 't2' }],
      media: () => [{ name: 'Foto 1.jpg', url: '/media/Foto%201.jpg', type: 'image' }, { name: 'Intro.mp4', url: '/media/Intro.mp4', type: 'video' }, { name: 'a.mp3', url: '/media/a.mp3', type: 'audio' }],
      backgrounds: () => [{ id: 'aurora', name: 'Aurora' }],
      announcements: () => anns,
      bible: async r => (r === 'jo 3 16' ? { item: { kind: 'bible', title: 'João 3', slides: [{ label: '3:15', lines: [] }, { label: '3:16', lines: [] }] }, index: 1 } : null),
    };
    return { d, log };
  };
  it('cmd permitido', async () => { const { d, log } = mk(); expect(await handleRequest({ t: 'cmd', cmd: { t: 'next' } }, d)).toBe(tr('próximo', 'siguiente')); expect(log).toEqual(['cmd:next']); });
  it('cmd no permitido', async () => {
    const { d, log } = mk();
    await expect(handleRequest({ t: 'cmd', cmd: { t: 'background', bg: { type: 'none', value: '' } } }, d)).rejects.toThrow();
    expect(log).toEqual([]);
  });
  it('verse', async () => { const { d, log } = mk(); expect(await handleRequest({ t: 'verse', ref: 'jo 3 16' }, d)).toBe('João 3:16'); expect(log).toEqual(['live:João 3:1']); });
  it('verse inexistente', async () => { const { d } = mk(); await expect(handleRequest({ t: 'verse', ref: 'zz' }, d)).rejects.toThrow(/zz/); });
  it('song por título', async () => { const { d, log } = mk(); expect(await handleRequest({ t: 'song', query: 'grande' }, d)).toBe('Grande Deus'); expect(log).toEqual(['live:Grande Deus:0']); });
  it('song inexistente', async () => { const { d } = mk(); await expect(handleRequest({ t: 'song', query: 'nada' }, d)).rejects.toThrow(); });
  it('entry', async () => { const { d, log } = mk(); expect(await handleRequest({ t: 'entry', id: 'e1' }, d)).toBe('Santo'); expect(log).toEqual(['live:Santo:0']); });
  it('entry que no existe', async () => { const { d } = mk(); await expect(handleRequest({ t: 'entry', id: 'zz' }, d)).rejects.toThrow(); });
  it('theme: reenvía el ítem con el tema y su fondo', async () => {
    const { d, log } = mk();
    expect(await handleRequest({ t: 'theme', id: 't1' }, d)).toBe('tema Dorado');
    expect(log).toEqual(['cmd:show:t1:1', 'cmd:background:generated:aurora']);
  });
  it('theme sin fondo no cambia el fondo', async () => { const { d, log } = mk(); await handleRequest({ t: 'theme', id: 't2' }, d); expect(log).toEqual(['cmd:show:t2:1']); });
  it('theme inexistente o sin nada en vivo', async () => {
    const { d, log } = mk();
    await expect(handleRequest({ t: 'theme', id: 'zz' }, d)).rejects.toThrow(/tema/);
    liveItem = null;
    await expect(handleRequest({ t: 'theme', id: 't1' }, d)).rejects.toThrow(/en vivo|ao vivo/);
    expect(log).toEqual([]);
  });
  it('media: foto y video al vivo, audio no', async () => {
    const { d } = mk();
    const lives: (LiveItem | null)[] = [];
    d.goLive = it => { lives.push(it); };
    expect(await handleRequest({ t: 'media', name: 'Foto 1.jpg' }, d)).toBe('Foto 1');
    expect(lives[0]).toEqual({ kind: 'image', title: 'Foto 1', slides: [{ label: 'Foto 1', lines: [] }], mediaUrl: '/media/Foto%201.jpg', refId: '/media/Foto%201.jpg' });
    await handleRequest({ t: 'media', name: 'Intro.mp4' }, d);
    expect(lives[1]?.kind).toBe('video');
    await expect(handleRequest({ t: 'media', name: 'a.mp3' }, d)).rejects.toThrow();
    await expect(handleRequest({ t: 'media', name: 'nada.png' }, d)).rejects.toThrow(/nada/);
  });
  it('background: generado y de media', async () => {
    const { d, log } = mk();
    expect(await handleRequest({ t: 'background', id: 'aurora' }, d)).toBe(tr('fundo Aurora', 'fondo Aurora'));
    expect(await handleRequest({ t: 'background', id: 'media:Intro.mp4' }, d)).toBe(tr('fundo Intro', 'fondo Intro'));
    expect(await handleRequest({ t: 'background', id: 'media:Foto 1.jpg' }, d)).toBe(tr('fundo Foto 1', 'fondo Foto 1'));
    expect(log).toEqual(['cmd:background:generated:aurora', 'cmd:background:video:/media/Intro.mp4', 'cmd:background:image:/media/Foto%201.jpg']);
    await expect(handleRequest({ t: 'background', id: 'zz' }, d)).rejects.toThrow();
    await expect(handleRequest({ t: 'background', id: 'media:zz.png' }, d)).rejects.toThrow();
  });
  it('announcements: iniciar con los guardados, detener, y sin anuncios falla', async () => {
    const { d, log } = mk();
    await handleRequest({ t: 'announcements', action: 'start' }, d);
    await handleRequest({ t: 'announcements', action: 'stop' }, d);
    expect(log).toEqual(['cmd:announcements:start:1', 'cmd:announcements:stop:0']);
    anns = [];
    await expect(handleRequest({ t: 'announcements', action: 'start' }, d)).rejects.toThrow(/anuncios|avisos/);
  });
  it('text: aviso rápido al vivo', async () => {
    const { d } = mk();
    const lives: (LiveItem | null)[] = [];
    d.goLive = it => { lives.push(it); };
    expect(await handleRequest({ t: 'text', title: ' Culto ', text: 'Hola\n\nHermanos' }, d)).toBe('Culto');
    expect(lives[0]).toMatchObject({ kind: 'text', title: 'Culto' });
    expect(lives[0]!.slides.filter(s => s.role !== 'blank').map(s => s.lines)).toEqual([['Hola'], ['Hermanos']]);
    await handleRequest({ t: 'text', title: '', text: 'x' }, d);
    expect(lives[1]!.title).toBe('Aviso');
    await expect(handleRequest({ t: 'text', title: 'a', text: '  ' }, d)).rejects.toThrow();
  });
});

describe('catálogos', () => {
  const songs = [song('b', 'Zion'), { ...song('a', 'Ágape'), author: 'Ana' }, song('c', 'Bendito')];
  const src = {
    songs, themes: [{ ...newTheme('Dorado'), id: 't1' }], media: [{ name: 'f.jpg', type: 'image' as const }, { name: 'a.mp3', type: 'audio' as const }, { name: 'v.mp4', type: 'video' as const }],
    backgrounds: [{ id: 'aurora', name: 'Aurora' }], announcements: [item],
  };
  it('ordena canciones, deja solo imagen/video y nombres', () => {
    const c = buildCatalogs(src);
    expect(c.songs).toEqual([{ id: 'a', title: 'Ágape', author: 'Ana' }, { id: 'c', title: 'Bendito' }, { id: 'b', title: 'Zion' }]);
    expect(c.themes).toEqual([{ id: 't1', name: 'Dorado' }]);
    expect(c.media).toEqual([{ name: 'f.jpg', type: 'image' }, { name: 'v.mp4', type: 'video' }]);
    expect(c.backgrounds).toEqual([{ id: 'aurora', name: 'Aurora' }]);
    expect(c.announcements).toEqual([{ title: 'Santo' }]);
  });
  it('tope de 1500 canciones y estado total bajo 450 KB', () => {
    const many = Array.from({ length: 4000 }, (_, i) => ({ ...song(`id${i}`, `Canción número ${i} con título largo de ejemplo`), author: 'Autor Ejemplo' }));
    const cat = buildCatalogs({ ...src, songs: many, media: Array.from({ length: 3000 }, (_, i) => ({ name: `archivo-largo-${i}.jpg`, type: 'image' as const })) });
    expect(cat.songs!.length).toBeLessThanOrEqual(1500);
    const st = { ...buildSalaState({ ...initialState(), item, index: 0 }, null, cat), rev: 1 };
    expect(JSON.stringify(st).length).toBeLessThan(450_000);
  });
  it('buildSalaState con catálogos: announcing y themeId', () => {
    const cat = buildCatalogs(src);
    const live: LiveState = { ...initialState(), item: { ...item, theme: { ...newTheme('Dorado'), id: 't1' } }, announcements: { running: true, items: [], intervalMs: 8000, pos: 0 } };
    const s = buildSalaState(live, null, cat);
    expect(s.announcing).toBe(true); expect(s.themeId).toBe('t1'); expect(s.songs).toBe(cat.songs);
    expect(buildSalaState(initialState(), null, cat).themeId).toBeNull();
  });
  it('stateKey: mismo contenido, misma clave; cambia si cambia un catálogo', () => {
    const live = initialState();
    expect(stateKey(buildSalaState(live, null, buildCatalogs(src)))).toBe(stateKey(buildSalaState(live, null, buildCatalogs(src))));
    expect(stateKey(buildSalaState(live, null, buildCatalogs(src)))).not.toBe(stateKey(buildSalaState(live, null, buildCatalogs({ ...src, themes: [] }))));
  });
});
