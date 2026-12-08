import { describe, it, expect } from 'vitest';
import { tabThemeKind, themeInTab } from '../src/shared/theme';
describe('temas de letras y de Biblia por separado', () => {
  it('la pestaña decide el tipo', () => {
    expect(tabThemeKind('bible')).toBe('bible');
    expect(tabThemeKind('letras')).toBe('song');
    expect(tabThemeKind('texto')).toBe('text');
  });
  it('la columna muestra en Biblia solo los de Biblia (y los de las dos)', () => {
    expect(themeInTab({ scope: 'bible' }, 'bible')).toBe(true);
    expect(themeInTab({ scope: 'song' }, 'bible')).toBe(false);
    expect(themeInTab({}, 'bible')).toBe(true);
    expect(themeInTab({ scope: 'bible' }, 'letras')).toBe(false);
    expect(themeInTab({ scope: 'song' }, 'letras')).toBe(true);
  });
});
