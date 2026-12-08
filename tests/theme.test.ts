import { describe, it, expect } from 'vitest';
import {
  fullTheme, pickTheme, textShadowCss, hexToRgba, newTheme, DEFAULT_TEXT,
  setThemeDefault, dropThemeFromDefaults, themeFromSettings, uniqueThemeName,
} from '../src/shared/theme';

describe('fullTheme', () => {
  it('completa campos que faltan', () => {
    const t = fullTheme({ id: 'a', name: 'A', text: { color: '#ff0000', shadow: { on: false } } as any });
    expect(t.text.color).toBe('#ff0000');
    expect(t.text.font).toBe(DEFAULT_TEXT.font);
    expect(t.text.shadow.on).toBe(false);
    expect(t.text.shadow.blur).toBe(DEFAULT_TEXT.shadow.blur);
    expect(t.footer.show).toBe(true);
  });
});

describe('pickTheme', () => {
  const themes = [newTheme('Uno'), newTheme('Dos')];
  it('usa el propio, si no el por defecto del tipo', () => {
    expect(pickTheme(themes, { song: themes[0].id }, 'song')?.id).toBe(themes[0].id);
    expect(pickTheme(themes, { song: themes[0].id }, 'song', themes[1].id)?.id).toBe(themes[1].id);
    expect(pickTheme(themes, { bible: themes[1].id }, 'bible')?.id).toBe(themes[1].id);
    expect(pickTheme(themes, { text: themes[1].id }, 'announcement')?.id).toBe(themes[1].id);
  });
  it('undefined sin tema', () => {
    expect(pickTheme(themes, {}, 'song')).toBeUndefined();
    expect(pickTheme(undefined, undefined, 'song')).toBeUndefined();
    expect(pickTheme(themes, { song: 'nope' }, 'song')).toBeUndefined();
  });
});

describe('textShadowCss', () => {
  it('none sin sombra ni contorno', () => {
    const t = fullTheme({ id: 'a', name: 'A', text: { shadow: { on: false }, outline: { on: false } } as any }).text;
    expect(textShadowCss(t)).toBe('none');
  });
  it('sombra sola', () => {
    const t = fullTheme({ id: 'a', name: 'A' }).text;
    expect(textShadowCss(t)).toBe('0px 3px 12px #000000');
  });
  it('contorno = 8 sombras + sombra', () => {
    const t = fullTheme({ id: 'a', name: 'A', text: { outline: { on: true, width: 2, color: '#111' } } as any }).text;
    expect(textShadowCss(t).split(', ').length).toBe(9);
  });
});

describe('hexToRgba', () => {
  it('convierte y tolera inválidos', () => {
    expect(hexToRgba('#ff8000', 0.5)).toBe('rgba(255,128,0,0.5)');
    expect(hexToRgba('xx', 0.3)).toBe('rgba(0,0,0,0.3)');
  });
});

describe('defaults helpers', () => {
  it('setThemeDefault marca y desmarca solo si es el mismo', () => {
    const a = setThemeDefault({}, 'song', 'x', true);
    expect(a.song).toBe('x');
    expect(setThemeDefault(a, 'song', 'y', false).song).toBe('x');
    expect(setThemeDefault(a, 'song', 'x', false).song).toBeUndefined();
  });
  it('dropThemeFromDefaults', () => {
    expect(dropThemeFromDefaults({ song: 'x', bible: 'y' }, 'x')).toEqual({ bible: 'y' });
  });
  it('themeFromSettings', () => {
    const t = themeFromSettings('N', { fontFamily: 'Georgia', uppercase: true });
    expect(t.text.font).toBe('Georgia');
    expect(t.text.uppercase).toBe(true);
    expect(themeFromSettings('N', undefined).text.font).toBe(DEFAULT_TEXT.font);
  });
  it('uniqueThemeName', () => {
    const ts = [newTheme('Tema'), newTheme('Tema 2')];
    expect(uniqueThemeName('Tema', ts)).toBe('Tema 3');
    expect(uniqueThemeName('Otro', ts)).toBe('Otro');
  });
});
