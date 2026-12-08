import { describe, expect, it } from 'vitest';
import { computeEdges, dropIndex, gridTemplate, moveTo, normalizeCols, shift, toggleHidden, visibleOrder, DEFAULT_COLS, DEFAULT_WIDTHS, type ColId } from './columns';

describe('columnas del operador', () => {
  it('normaliza datos rotos', () => {
    expect(normalizeCols(null)).toEqual(DEFAULT_COLS);
    const s = normalizeCols({ order: ['themes', 'x' as ColId, 'themes', 'left'], hidden: ['live', 'left', 'zz' as ColId] });
    expect(s.order).toEqual(['themes', 'left', 'slides', 'live', 'playlist']);
    expect(s.hidden).toEqual(['left']);
  });
  it('"en vivo" no se oculta', () => {
    expect(toggleHidden(DEFAULT_COLS, 'live')).toEqual(DEFAULT_COLS);
    const h = toggleHidden(DEFAULT_COLS, 'slides');
    expect(visibleOrder(h)).toEqual(['left', 'live', 'playlist', 'themes']);
    expect(toggleHidden(h, 'slides')).toEqual(DEFAULT_COLS);
  });
  it('mueve y respeta las ocultas', () => {
    expect(moveTo(DEFAULT_COLS, 'themes', 0).order).toEqual(['themes', 'left', 'slides', 'live', 'playlist']);
    const h = toggleHidden(DEFAULT_COLS, 'slides');
    const m = moveTo(h, 'left', 2);
    expect(visibleOrder(m)).toEqual(['live', 'playlist', 'left', 'themes']);
    expect(m.order[1]).toBe('slides');
    expect(shift(DEFAULT_COLS, 'left', -1)).toEqual(DEFAULT_COLS);
    expect(shift(DEFAULT_COLS, 'left', 1).order.slice(0, 2)).toEqual(['slides', 'left']);
  });
  it('índice de soltado', () => {
    const r = [{ left: 0, width: 100 }, { left: 101, width: 100 }];
    expect(dropIndex(10, r)).toBe(0);
    expect(dropIndex(160, r)).toBe(2);
  });
  it('plantilla de grilla', () => {
    expect(gridTemplate(['themes', 'live'], DEFAULT_WIDTHS)).toBe('132px minmax(300px, 1fr)');
  });
  it('bordes: orden por defecto (igual que antes)', () => {
    const e = computeEdges(visibleOrder(DEFAULT_COLS), DEFAULT_WIDTHS);
    expect(e.map(x => x.style)).toEqual([{ left: 260 }, { left: 661 }, { right: 334 }, { right: 133 }]);
    expect(e[0].apply(DEFAULT_WIDTHS, 40).left).toBe(300);
    expect(e[1].apply(DEFAULT_WIDTHS, -50).slides).toBe(350);
    expect(e[2].apply(DEFAULT_WIDTHS, 30).playlist).toBe(170);
    const r = e[3].apply(DEFAULT_WIDTHS, 20);
    expect(r.themes).toBe(112);
    expect(r.playlist).toBe(220);
  });
  it('bordes: reordenado y con ocultas', () => {
    const s = toggleHidden(moveTo(DEFAULT_COLS, 'themes', 0), 'slides');
    const vis = visibleOrder(s);
    expect(vis).toEqual(['themes', 'left', 'live', 'playlist']);
    const e = computeEdges(vis, DEFAULT_WIDTHS);
    expect(e).toHaveLength(3);
    expect(e[0].style).toEqual({ left: 132 });
    expect(e[1].style).toEqual({ left: 132 + 260 + 1 });
    expect(e[2].style).toEqual({ right: 201 });
    expect(e[0].apply(DEFAULT_WIDTHS, 20).themes).toBe(152);
    expect(e[2].apply(DEFAULT_WIDTHS, -20).playlist).toBe(220);
  });
  it('solo "en vivo": sin bordes', () => {
    const s = { order: DEFAULT_COLS.order, hidden: ['left', 'slides', 'playlist', 'themes'] as ColId[] };
    expect(computeEdges(visibleOrder(s), DEFAULT_WIDTHS)).toEqual([]);
  });
});
