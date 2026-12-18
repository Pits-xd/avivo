import { describe, expect, it } from 'vitest';
import { kwParts, stripKw, kineticBeats, fullTheme, FONTS } from '../src/shared/theme';
import { PRESETS, addPresets, presetThemes } from '../src/shared/themePresets';

describe('palabra destacada', () => {
  it('parte la línea en tramos normales y *destacados*', () => {
    expect(kwParts('*Santo*, Santo, Santo')).toEqual([{ text: 'Santo', kw: true }, { text: ', Santo, Santo', kw: false }]);
    expect(kwParts('digno de *louvor*')).toEqual([{ text: 'digno de ', kw: false }, { text: 'louvor', kw: true }]);
    expect(kwParts('sem marca')).toEqual([{ text: 'sem marca', kw: false }]);
    expect(kwParts('um * solto')).toEqual([{ text: 'um * solto', kw: false }]);
  });
  it('sin marcas para el palco y el celular', () => {
    expect(stripKw('O Senhor é o meu *pastor*')).toBe('O Senhor é o meu pastor');
    expect(stripKw('2 * 3')).toBe('2 * 3');
  });
});

describe('palabra por palabra', () => {
  it('golpes de 1 palabra, 2 si la primera es corta, el destacado solo', () => {
    expect(kineticBeats(['Grande é o Senhor', 'e mui digno de *louvor*']).map(b => b.words))
      .toEqual(['Grande', 'é o', 'Senhor', 'e mui', 'digno', 'de', 'louvor']);
    expect(kineticBeats(['de *louvor*']).find(b => b.kw)?.words).toBe('louvor');
    // La coma pegada a un destacado no queda sola ni se junta con la palabra siguiente.
    expect(kineticBeats(['*Santo*, Santo, Santo']).map(b => b.words)).toEqual(['Santo,', 'Santo,', 'Santo']);
  });
});

describe('temas listos', () => {
  it('8 temas con ids fijos y letras que Avivo trae', () => {
    const list = presetThemes('pt');
    expect(list).toHaveLength(8);
    expect(new Set(list.map(t => t.id)).size).toBe(8);
    for (const t of list) {
      expect(FONTS).toContain(t.text.font);
      if (t.text.kw?.font) expect(FONTS).toContain(t.text.kw.font);
      expect(t.bg).toBeTruthy();
    }
    expect(presetThemes('es').find(t => t.id === 'pronto-ceia')?.name).toBe('Santa Cena');
  });
  it('agregarlos dos veces no los repite ni pisa los editados', () => {
    const first = addPresets([], 'pt');
    expect(first.added).toBe(8);
    const edited = first.themes.map(t => (t.id === 'pronto-jovens' ? { ...t, name: 'Mocidade' } : t));
    const again = addPresets(edited, 'pt');
    expect(again.added).toBe(0);
    expect(again.themes.find(t => t.id === 'pronto-jovens')?.name).toBe('Mocidade');
    expect(addPresets(first.themes.filter(t => t.id !== 'pronto-poster'), 'pt').added).toBe(1);
  });
  it('fullTheme conserva entrada, destacado y palabra por palabra', () => {
    const p = presetThemes('pt').find(t => t.id === 'pronto-palavra')!;
    expect(fullTheme(p).text.kinetic).toEqual({ beatMs: 700, split: true });
    const a = presetThemes('pt').find(t => t.id === 'pronto-adoracao')!;
    expect(fullTheme(a).text.enter?.id).toBe('fadeup');
    expect(fullTheme(a).text.kw?.style).toBe('serif');
    expect(PRESETS.length).toBe(8);
  });
});
