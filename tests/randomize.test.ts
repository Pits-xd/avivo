import { describe, it, expect } from 'vitest';
import { randomizeGen, randomPalette } from '../src/client/backgrounds/randomize';

const g = { params: [{ key: 'speed', label: 'v', min: 0, max: 2, step: 0.1, default: 1 }, { key: 'dim', label: 'd', min: 0, max: 1, step: 0.05, default: 0.2 }], colors: ['#000', '#fff', '#f00'] } as never;

describe('aleatorio de los generadores', () => {
  it('valores dentro del rango y el oscurecido como mucho a la mitad', () => {
    for (let i = 0; i < 200; i++) {
      const v = randomizeGen(g, {}, 'motion');
      expect(+v.speed).toBeGreaterThanOrEqual(0); expect(+v.speed).toBeLessThanOrEqual(2);
      expect(+v.dim).toBeLessThanOrEqual(0.5);
      expect(v.c1).toBeUndefined();
    }
  });
  it('colores válidos y el movimiento no cambia con "colores"', () => {
    const v = randomizeGen(g, { speed: 1.3 }, 'colors');
    expect(v.speed).toBe(1.3);
    expect(String(v.c1)).toMatch(/^#[0-9a-f]{6}$/);
    expect(randomPalette(3)).toHaveLength(3);
  });
});
