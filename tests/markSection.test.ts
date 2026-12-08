import { describe, it, expect } from 'vitest';
import { markSection, renumberLabels, draftSong } from '../src/shared/songEdit';

const T = `[Estrofa 1]
uno a
uno b

dos a
dos b
dos c

tres a`;

const sel = (t: string, from: string, to: string) => [t.indexOf(from), t.indexOf(to) + to.length] as const;

describe('marcar la selección como parte', () => {
  it('lo seleccionado queda como Coro, separado de lo de antes y de después', () => {
    const [a, b] = sel(T, 'dos a', 'dos c');
    const r = markSection(T, a, b, 'chorus');
    expect(r.text).toBe(`[Estrofa 1]\nuno a\nuno b\n\n[Coro]\ndos a\ndos b\ndos c\n\ntres a`);
    const kinds = draftSong('x', r.text, null).song.sections.map(s => s.kind);
    expect(kinds).toEqual(['verse', 'chorus', 'verse']);
  });
  it('selección en medio de un párrafo: corta antes y después', () => {
    const [a, b] = sel(T, 'dos b', 'dos b');
    const r = markSection(T, a + 1, b - 1, 'prechorus');
    expect(r.text).toContain('dos a\n\n[Pre-coro]\ndos b\n\ndos c');
  });
  it('varios párrafos seleccionados quedan como una sola parte', () => {
    const [a, b] = sel(T, 'uno a', 'dos c');
    const r = markSection(T, a, b, 'chorus');
    expect(r.text.startsWith('[Coro]\nuno a\nuno b\ndos a\ndos b\ndos c\n\ntres a')).toBe(true);
  });
  it('las estrofas se renumeran en orden', () => {
    expect(renumberLabels('[Estrofa 3]\na\n\n[Coro]\nb\n\n[Estrofa 1]\nc')).toBe('[Estrofa 1]\na\n\n[Coro]\nb\n\n[Estrofa 2]\nc');
    expect(renumberLabels('[Coro]\na\n\n[Coro]\nb')).toBe('[Coro 1]\na\n\n[Coro 2]\nb');
  });
  it('sin selección inserta la etiqueta en el cursor', () => {
    const r = markSection('a\nb', 2, 2, 'bridge');
    expect(r.text).toContain('[Puente]');
  });
});
