import { describe, it, expect } from 'vitest';
import { TEXT_FX, FX_FAMILIES, findTextFx } from '../src/client/outputs/textfx/catalog';
import { WALLS } from '../src/client/outputs/textfx/walls';

describe('estilos animados de la letra', () => {
  it('43 estilos con ids únicos y nombre', () => {
    expect(TEXT_FX.length).toBe(43);
    expect(new Set(TEXT_FX.map(d => d.id)).size).toBe(43);
    for (const d of TEXT_FX) expect(d.name.length, d.id).toBeGreaterThan(0);
  });

  it('cada familia tiene estilos y cada pared tiene su dibujante', () => {
    for (const f of FX_FAMILIES) expect(TEXT_FX.some(d => d.family === f.id), f.id).toBe(true);
    for (const d of TEXT_FX.filter(x => x.family === 'pared')) expect(WALLS[d.wall!], d.id).toBeTypeOf('function');
    for (const d of TEXT_FX.filter(x => x.family !== 'pared')) expect(d.cls, d.id).toBe(`tfx-${d.id}`);
  });

  it('findTextFx', () => {
    expect(findTextFx('neon')?.family).toBe('luz');
    expect(findTextFx('no-existe')).toBeUndefined();
    expect(findTextFx(undefined)).toBeUndefined();
  });
});
