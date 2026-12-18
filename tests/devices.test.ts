import { describe, expect, it } from 'vitest';
import { PROFILES, allowed, chatOnly, cleanPerms, menuFor, profileOf, tabsFor, DEV_RE } from '../src/shared/devices';

describe('permisos por celular', () => {
  it('el operador puede todo', () => {
    const p = PROFILES.operador;
    expect(allowed(p, { t: 'cmd', cmd: { t: 'next' } })).toBe(true);
    expect(allowed(p, { t: 'song', query: 'x' })).toBe(true);
    expect(allowed(p, { t: 'cultoMove', id: 'a', to: 1 })).toBe(true);
  });

  it('el pastor: Biblia, avisos y pasar versículos solo si la Biblia está al aire', () => {
    const p = PROFILES.pastor;
    expect(allowed(p, { t: 'verse', ref: 'jo 3 16' })).toBe(true);
    expect(allowed(p, { t: 'text', title: 'a', text: 'b' })).toBe(true);
    expect(allowed(p, { t: 'cmd', cmd: { t: 'message', text: 'oi' } as never })).toBe(true);
    expect(allowed(p, { t: 'cmd', cmd: { t: 'next' } }, 'bible')).toBe(true);
    expect(allowed(p, { t: 'cmd', cmd: { t: 'next' } }, 'song')).toBe(false);
    expect(allowed(p, { t: 'song', query: 'x' })).toBe(false);
    expect(allowed(p, { t: 'cmd', cmd: { t: 'mode', mode: 'black' } as never })).toBe(false);
    expect(allowed(p, { t: 'media', name: 'a.jpg' })).toBe(false);
  });

  it('música y só chat no proyectan nada', () => {
    for (const p of [PROFILES.musica, PROFILES.chat]) {
      expect(allowed(p, { t: 'cmd', cmd: { t: 'next' } }, 'song')).toBe(false);
      expect(allowed(p, { t: 'verse', ref: 'sl 23' })).toBe(false);
    }
    expect(chatOnly(PROFILES.chat)).toBe(true);
    expect(chatOnly(PROFILES.musica)).toBe(false); // música ve la letra
    expect(chatOnly(PROFILES.pastor)).toBe(false);
  });

  it('permisos limpios y el perfil que corresponde', () => {
    expect(cleanPerms(['chat', 'bible', 'x', 'bible'])).toEqual(['view', 'bible', 'chat']);
    expect(cleanPerms(['chat'])).toEqual(['chat']);
    expect(cleanPerms('todo')).toEqual([]);
    expect(profileOf(['chat', 'messages', 'bible'])).toBe('pastor');
    expect(profileOf(['bible'])).toBeNull();
    // Los celulares guardados antes de `view` siguen reconocidos.
    expect(profileOf(['live', 'songs', 'bible', 'media', 'messages', 'culto', 'chat'])).toBe('operador');
    expect(profileOf([])).toBeNull();
  });

  it('pestañas del celular según lo que puede', () => {
    expect(tabsFor(PROFILES.operador)).toEqual(['vivo', 'biblia', 'chat']);
    expect(tabsFor(PROFILES.pastor)).toEqual(['vivo', 'biblia', 'chat']);
    expect(tabsFor(PROFILES.musica)).toEqual(['vivo', 'chat']);
    expect(tabsFor(['bible', 'messages', 'chat'])).toEqual(['vivo', 'biblia', 'chat']); // pastor guardado antes
    expect(menuFor(PROFILES.operador)).toEqual(['medios', 'avisos', 'culto', 'temas']);
    expect(menuFor(PROFILES.pastor)).toEqual(['avisos']);
    expect(menuFor(PROFILES.musica)).toEqual([]);
  });

  it('la llave del celular', () => {
    expect(DEV_RE.test('abcDEF123_-abcdefgh')).toBe(true);
    expect(DEV_RE.test('corta')).toBe(false);
    expect(DEV_RE.test('con espacios y más letras')).toBe(false);
  });
});
