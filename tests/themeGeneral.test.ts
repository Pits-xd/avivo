import { describe, it, expect } from 'vitest';
import { newTheme, pickTheme } from '../src/shared/theme';

const a = { ...newTheme('Culto'), id: 'a' }, b = { ...newTheme('Propio'), id: 'b' }, c = { ...newTheme('Biblia'), id: 'c' };
const themes = [a, b, c];

describe('tema general', () => {
  it('sin general: la canción usa su propio tema; si no tiene, el predeterminado', () => {
    expect(pickTheme(themes, { song: 'a' }, 'song', 'b')?.id).toBe('b');
    expect(pickTheme(themes, { song: 'a' }, 'song')?.id).toBe('a');
  });
  it('con general: vale para canciones (aunque tengan tema propio), Biblia y textos', () => {
    expect(pickTheme(themes, { song: 'a', bible: 'c' }, 'song', 'b', 'a')?.id).toBe('a');
    expect(pickTheme(themes, { bible: 'c' }, 'bible', undefined, 'a')?.id).toBe('a');
    expect(pickTheme(themes, {}, 'text', undefined, 'a')?.id).toBe('a');
  });
  it('si el general ya no existe, sigue la regla normal', () => {
    expect(pickTheme(themes, { song: 'a' }, 'song', 'b', 'zzz')?.id).toBe('b');
  });
});
