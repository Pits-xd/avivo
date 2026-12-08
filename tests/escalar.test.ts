import { describe, it, expect } from 'vitest';
import {
  catalogFromMedia, catalogSignature, checkVersion, convertItems, findMedia, editedByHand, entriesSig, escalarClient, EscalarError, findSong, listFrom, localDate, normalizeBase,
  playlistFromService, shouldWatch, songFromEscalar, DEFAULT_ESCALAR_BASE, type EscalarItem, type EscalarService, type EscalarSong,
} from '../src/shared/escalar';
import type { Song } from '../src/shared/types';

const item = (o: Partial<EscalarItem>): EscalarItem => ({ id: 'i', kind: 'item', title: 'T', color: null, minutes: null, who: null, note: null, key: null, bibleRef: null, mediaFile: null, song: null, ...o });
const esong = (o: Partial<EscalarSong> = {}): EscalarSong => ({ id: 'c1', title: 'Grande é o Senhor', artist: 'Adhemar de Campos', originalKey: 'G', bpm: 72, lyrics: 'Grande é o Senhor\nE mui digno de louvor\n\nCoro\nAleluia\nAleluia', chords: null, youtubeUrl: null, cifraUrl: null, source: 'church', ...o });
const local = (o: Partial<Song> = {}): Song => ({ id: 's1', title: 'Grande é o Senhor', author: 'Adhemar de Campos', sections: [], order: [], updatedAt: 0, ...o });
const ctx = (songs: Song[] = [], extra = {}) => ({ songs, media: [{ name: 'Aviso Missões.mp4', url: '/media/a.mp4', type: 'video' as const }, { name: 'Foto.jpg', url: '/media/f.jpg', type: 'image' as const }], bibleVersion: 'naa', ...extra });

describe('Escalar: culto → lista', () => {
  it('convierte todos los tipos en orden', () => {
    const { items, newSongs } = convertItems([
      item({ id: 'a', kind: 'header', title: 'Louvor', color: '#2c46c9' }),
      item({ id: 'b', kind: 'countdown', title: 'Contagem', minutes: 5 }),
      item({ id: 'c', kind: 'song', title: 'Grande é o Senhor', minutes: 6, who: 'Bia', key: 'A', song: esong() }),
      item({ id: 'd', kind: 'bible_ref', title: 'Leitura', bibleRef: 'jo 3 16', who: 'Ana' }),
      item({ id: 'e', kind: 'media', title: 'Aviso', mediaFile: 'aviso missoes.mp4' }),
      item({ id: 'f', kind: 'item', title: 'Pregação', who: null, note: 'Pr. Marcos' }),
    ], ctx());
    expect(items.map(e => e.kind)).toEqual(['header', 'countdown', 'song', 'bible', 'video', 'text']);
    expect(items[0].title).toBe('Louvor');
    expect(items[1].data.minutes).toBe(5);
    expect(items[2].data.esc).toMatchObject({ key: 'A', minutes: 6, who: 'Bia' });
    expect(items[3]).toMatchObject({ title: 'João 3:16', data: { ref: 'jo 3 16', version: 'naa' } });
    expect(items[4].data.url).toBe('/media/a.mp4');
    expect(items[5].data.text).toBe('Pregação\nPr. Marcos');
    expect(newSongs).toHaveLength(1);
    expect(new Set(items.map(e => e.id)).size).toBe(items.length);
  });

  it('cuenta regresiva: qué pasa al llegar a cero (thenKind)', () => {
    const { items } = convertItems([
      item({ id: 'a', kind: 'countdown', title: 'C1', minutes: 5 }),
      item({ id: 'b', kind: 'countdown', title: 'C2', minutes: 5, thenKind: 'logo' }),
      item({ id: 'c', kind: 'countdown', title: 'C3', minutes: 5, thenKind: 'next' }),
      item({ id: 'd', kind: 'countdown', title: 'C4', minutes: 5, thenKind: 'media', mediaName: 'Foto' }),
      item({ id: 'e', kind: 'countdown', title: 'C5', minutes: 5, thenKind: 'countdown', thenMinutes: 3 }),
      item({ id: 'f', kind: 'countdown', title: 'C6', minutes: 5, thenKind: 'media', mediaName: 'No existe' }),
    ], ctx());
    expect(items.map(e => e.kind)).toEqual(['countdown', 'countdown', 'countdown', 'countdown', 'image', 'countdown', 'countdown', 'countdown', 'marker']);
    expect(items[0].data.then).toBeUndefined();
    expect(items[1].data.then).toBe('logo');
    expect(items[2].data.then).toBe('next');
    expect(items[3].data.then).toBe('next');
    expect(items[4].data.url).toBe('/media/f.jpg');
    expect(items[6].data.minutes).toBe(3);
    expect(items[8].data.missingMedia).toBe('No existe');
    expect(new Set(items.map(e => e.id)).size).toBe(items.length);
  });

  it('canción que ya existe: no se duplica (por id o por título + autor sin acentos)', () => {
    const s = local({ id: 'hl1', title: '012. GRANDE E O SENHOR', author: 'adhemar de campos' });
    expect(findSong([s], esong())?.id).toBe('hl1');
    expect(findSong([local({ id: 'c1', title: 'otra' })], esong())?.id).toBe('c1');
    expect(findSong([local({ author: 'Otro Autor' })], esong())).toBeUndefined();
    expect(findSong([local({ author: undefined })], esong())?.id).toBe('s1');
    const r = convertItems([item({ kind: 'song', song: esong() })], ctx([local()]));
    expect(r.newSongs).toHaveLength(0);
    expect(r.items[0]).toMatchObject({ kind: 'song', refId: 's1' });
  });

  it('canción nueva: letra con etiquetas en español y sin repetirla dos veces en el mismo culto', () => {
    const s = songFromEscalar(esong());
    expect(s.title).toBe('Grande é o Senhor');
    expect(s.author).toBe('Adhemar de Campos');
    expect(s.key).toBe('G');
    expect(s.sections.map(x => x.label)).toEqual(['Estrofa 1', 'Coro']);
    expect(s.id).not.toBe('c1');
    const r = convertItems([item({ id: '1', kind: 'song', song: esong() }), item({ id: '2', kind: 'song', song: esong() })], ctx());
    expect(r.newSongs).toHaveLength(1);
    expect(r.items[0].refId).toBe(r.items[1].refId);
  });

  it('música livre (song null) queda como marcador', () => {
    const r = convertItems([item({ kind: 'song', title: 'Louvor 2', song: null, key: 'D' })], ctx());
    expect(r.items[0].kind).toBe('marker');
    expect(r.items[0].title).toContain('Música livre — a definir');
    expect(r.items[0].data.esc.key).toBe('D');
    expect(convertItems([item({ kind: 'song', song: null })], ctx([], { lang: 'es' })).items[0].title).toContain('Música libre');
  });

  it('cita bíblica inválida y medio que no existe quedan como marcador', () => {
    const r = convertItems([item({ kind: 'bible_ref', title: 'Leitura', bibleRef: 'xx 99' }), item({ kind: 'media', title: 'Vídeo', mediaFile: 'no-esta.mp4' }), item({ kind: 'media', title: 'Foto', mediaFile: 'Foto.jpg' })], ctx());
    expect(r.items.map(e => e.kind)).toEqual(['marker', 'marker', 'image']);
    expect(r.items[1].title).toContain('no-esta.mp4');
  });

  it('playlistFromService guarda id y version; conserva el id al reemplazar', () => {
    const svc: EscalarService = { id: 'svc1', title: 'Culto de domingo', date: '2026-12-06', startsAt: '19:00', status: 'published', version: 4, note: 'Ceia', items: [item({ kind: 'header', title: 'Louvor' })] };
    const { playlist } = playlistFromService(svc, ctx(), { id: 'pl9' }, 1000);
    expect(playlist).toMatchObject({ id: 'pl9', name: 'Culto de domingo', date: '2026-12-06', notes: 'Ceia' });
    expect(playlist.escalar).toMatchObject({ serviceId: 'svc1', version: 4, startsAt: '19:00', importedAt: 1000 });
    expect(editedByHand(playlist)).toBe(false);
    expect(editedByHand({ ...playlist, items: [...playlist.items, { id: 'x', kind: 'text', title: 'Extra' }] })).toBe(true);
    expect(editedByHand({ items: [] })).toBe(false);
    expect(entriesSig(playlist.items)).toBe(playlist.escalar!.sig);
  });
});

describe('Escalar: versión', () => {
  const saved = { serviceId: 's1', version: 4, sig: '', title: '', date: '2026-12-06', startsAt: null, importedAt: 0 };
  const row = (id: string, version: number) => ({ id, title: 't', date: '2026-12-06', startsAt: null, status: 'published', version, note: null });
  it('igual, cambió o desapareció', () => {
    expect(checkVersion(saved, [row('s1', 4), row('s2', 9)])).toEqual({ kind: 'same' });
    expect(checkVersion(saved, [row('s1', 5)])).toEqual({ kind: 'changed', version: 5 });
    expect(checkVersion(saved, [row('s2', 9)])).toEqual({ kind: 'gone' });
  });
  it('solo vigila cultos recientes y pide desde la fecha local', () => {
    expect(shouldWatch(undefined, '2026-12-06')).toBe(false);
    expect(shouldWatch(saved, '2026-12-06')).toBe(true);
    expect(shouldWatch(saved, '2026-12-07')).toBe(true);
    expect(shouldWatch(saved, '2026-12-08')).toBe(false);
    expect(listFrom(saved, '2026-12-08')).toBe('2026-12-06');
    expect(listFrom(saved, '2026-12-01')).toBe('2026-12-01');
    expect(localDate(new Date(2026, 0, 5))).toBe('2026-01-05');
    expect(localDate(new Date(2026, 0, 1), -1)).toBe('2025-12-31');
  });
});

describe('Escalar: cliente HTTP', () => {
  const reply = (status: number, body: unknown) => async () => new Response(JSON.stringify(body), { status });
  it('normaliza la dirección', () => {
    expect(normalizeBase('')).toBe(DEFAULT_ESCALAR_BASE);
    expect(normalizeBase('localhost:8787/')).toBe('https://localhost:8787');
    expect(normalizeBase('http://localhost:8787/api/avivo/')).toBe('http://localhost:8787');
  });
  it('vincula y guarda lo necesario', async () => {
    const calls: { url: string; init?: RequestInit }[] = [];
    const c = escalarClient(async (url, init) => { calls.push({ url, init }); return new Response(JSON.stringify({ token: 'avv_x', name: 'PC', church: { id: '1', name: 'INJ' }, congregation: null }), { status: 200 }); });
    const l = await c.link('http://localhost:8787', ' 123456 ', 'PC');
    expect(l).toEqual({ base: 'http://localhost:8787', token: 'avv_x', name: 'PC', church: 'INJ', congregation: null });
    expect(calls[0].url).toBe('http://localhost:8787/api/avivo/link');
    expect(JSON.parse(String(calls[0].init?.body))).toEqual({ code: '123456', name: 'PC' });
    await c.services(l, '2026-12-03');
    expect(calls[1].url).toBe('http://localhost:8787/api/avivo/services?from=2026-12-03');
    expect((calls[1].init?.headers as Record<string, string>).authorization).toBe('Bearer avv_x');
  });
  it('errores: código, límite, token revocado, sin red', async () => {
    const link = { base: 'http://x', token: 't', name: '', church: '', congregation: null };
    await expect(escalarClient(reply(400, { error: 'invalid_code' })).link('http://x', '1', '')).rejects.toMatchObject({ status: 400, code: 'invalid_code' });
    await expect(escalarClient(reply(429, { error: 'too_many' })).link('http://x', '1', '')).rejects.toMatchObject({ status: 429, code: 'too_many' });
    await expect(escalarClient(reply(401, { error: 'unauthorized' })).me(link)).rejects.toMatchObject({ status: 401 });
    const off = escalarClient(async () => { throw new TypeError('fail'); });
    const e = await off.services(link, '2026-12-03').catch(x => x);
    expect(e).toBeInstanceOf(EscalarError);
    expect(e.offline).toBe(true);
  });
});

describe('medios: biblioteca de Avivo ↔ Escalar', () => {
  it('arma el catálogo: id = archivo, nombre sin extensión, duración en segundos', () => {
    const c = catalogFromMedia([
      { name: 'Loop Adoração.mp4', type: 'video', durationMs: 61_400 },
      { name: 'Foto.jpg', type: 'image' },
      { name: 'Fundo.mp3', type: 'audio', durationMs: 0 },
    ]);
    expect(c).toEqual([
      { id: 'Loop Adoração.mp4', name: 'Loop Adoração', kind: 'video', duration: 61 },
      { id: 'Foto.jpg', name: 'Foto', kind: 'image' },
      { id: 'Fundo.mp3', name: 'Fundo', kind: 'audio' },
    ]);
  });

  it('la firma no cambia con el orden y sí con un archivo nuevo', () => {
    const a = catalogFromMedia([{ name: 'a.jpg', type: 'image' }, { name: 'b.mp4', type: 'video' }]);
    const b = catalogFromMedia([{ name: 'b.mp4', type: 'video' }, { name: 'a.jpg', type: 'image' }]);
    expect(catalogSignature(a)).toBe(catalogSignature(b));
    expect(catalogSignature([...a, { id: 'c.png', name: 'c', kind: 'image' }])).not.toBe(catalogSignature(a));
  });

  it('busca primero por mediaId y después por nombre', () => {
    const media = ctx().media;
    expect(findMedia(media, { mediaId: 'Foto.jpg', mediaName: 'Aviso Missões', mediaFile: null })?.url).toBe('/media/f.jpg');
    expect(findMedia(media, { mediaId: 'borrado.mp4', mediaName: 'aviso missoes', mediaFile: 'aviso missoes' })?.url).toBe('/media/a.mp4');
    expect(findMedia(media, { mediaId: null, mediaName: null, mediaFile: null })).toBeUndefined();
  });

  it('un medio del catálogo entra como video en la lista; si se borró, queda marcado', () => {
    const r = convertItems([
      item({ kind: 'media', title: 'Loop', mediaId: 'Aviso Missões.mp4', mediaName: 'Aviso Missões', mediaKind: 'video', mediaFile: 'Aviso Missões' }),
      item({ kind: 'media', title: 'Loop 2', mediaId: 'nada.mp4', mediaName: 'Nada', mediaKind: 'video', mediaFile: 'Nada' }),
    ], ctx());
    const items = r.items;
    expect(items[0].kind).toBe('video');
    expect(items[1].kind).toBe('marker');
    expect(items[1].title).toContain('Nada');
  });

  it('publica el catálogo con PUT /api/avivo/media y el token', async () => {
    const calls: { url: string; init?: RequestInit }[] = [];
    const c = escalarClient(async (url, init) => { calls.push({ url, init }); return new Response(JSON.stringify({ count: 1, syncedAt: 'x' }), { status: 200 }); });
    const r = await c.publishMedia({ base: 'https://e', token: 'avv_t', name: 'A', church: 'C', congregation: null }, [{ id: 'a.jpg', name: 'a', kind: 'image' }]);
    expect(r.count).toBe(1);
    expect(calls[0].url).toBe('https://e/api/avivo/media');
    expect(calls[0].init?.method).toBe('PUT');
    expect((calls[0].init?.headers as Record<string, string>).authorization).toBe('Bearer avv_t');
    expect(JSON.parse(String(calls[0].init?.body)).items).toHaveLength(1);
  });
});
