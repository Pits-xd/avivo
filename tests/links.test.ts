import { describe, expect, it } from 'vitest';
import { initialState } from '../src/shared/live';
import { DEFAULT_LINKS, linkShows, linkState, linksOf, slugify } from '../src/shared/links';
import type { LiveItem } from '../src/shared/types';

const song: LiveItem = { kind: 'song', title: 'A', slides: [{ label: '1', lines: ['x'] }] };
const img: LiveItem = { kind: 'image', title: 'I', mediaUrl: '/media/a.jpg', slides: [{ label: '', lines: [] }] };
const vid: LiveItem = { kind: 'video', title: 'V', mediaUrl: '/media/a.mp4', slides: [{ label: '', lines: [] }] };
const on = (item: LiveItem) => ({ ...initialState(), item });

describe('links de salida', () => {
  it('trae 6 links por defecto (con el palco y la transmisión)', () => {
    expect(linksOf({}).map(l => l.slug)).toEqual(['proyeccion', 'palco', 'texto', 'imagenes', 'videos', 'livestream']);
    expect(linksOf({ links: [], linksVer: 2 })).toEqual([]);
    expect(DEFAULT_LINKS.every(l => l.slug === slugify(l.slug))).toBe(true);
  });
  it('listas guardadas antes reciben el palco una sola vez', () => {
    const old = DEFAULT_LINKS.filter(l => l.kind !== 'stage');
    expect(linksOf({ links: old }).map(l => l.slug).slice(0, 2)).toEqual(['proyeccion', 'palco']);
    expect(linksOf({ links: old, linksVer: 2 }).some(l => l.kind === 'stage')).toBe(false); // lo borraron: no vuelve
    expect(linkState('stage', on(vid)).item?.kind).toBe('video');
  });
  it('cada link deja pasar solo lo suyo', () => {
    expect(linkShows('projection', on(vid))).toBe(true);
    expect(linkShows('text', on(song))).toBe(true);
    expect(linkShows('text', on(img))).toBe(false);
    expect(linkShows('images', on(img))).toBe(true);
    expect(linkShows('images', on(song))).toBe(false);
    expect(linkShows('videos', on(vid))).toBe(true);
    expect(linkShows('videos', on(img))).toBe(false);
  });
  it('lo que no le toca sale como nada al aire', () => {
    expect(linkState('images', on(song)).item).toBeNull();
    expect(linkState('videos', on(vid)).item?.kind).toBe('video');
    expect(linkState('text', on(img)).item).toBeNull();
    const s = on(song);
    expect(linkState('projection', s)).toBe(s);
  });
  it('slug limpio', () => {
    expect(slugify('Sólo Imágenes TV 2')).toBe('solo-imagenes-tv-2');
    expect(slugify('   ')).toBe('link');
  });
});

import { newTheme } from '../src/shared/theme';
describe('links personalizados', () => {
  const bible: LiveItem = { kind: 'bible', title: 'João 3', slides: [{ label: '3:16', lines: ['x'] }] };
  it('lo que no deja pasar sale como nada al aire', () => {
    expect(linkState('projection', on(bible), false, { show: { bible: false } }).item).toBeNull();
    expect(linkState('projection', on(song), false, { show: { bible: false } }).item?.kind).toBe('song');
    const msg = { ...on(song), message: { text: 'Carro', until: null } };
    expect(linkState('projection', msg, false, { show: { alert: false } }).message).toBeNull();
  });
  it('tema propio: su letra y, si no tiene fondo, solo el texto', () => {
    const th = { ...newTheme('Solo texto'), id: 'st' };
    delete (th as { bg?: unknown }).bg;
    const s = linkState('projection', on(song), false, { theme: th, bg: 'transparent' });
    expect(s.item?.theme?.id).toBe('st');
    expect(s.background.type).toBe('none');
    expect(linkState('projection', on(vid), false, { theme: th }).item?.theme).toBeUndefined(); // videos no cambian
  });
});
