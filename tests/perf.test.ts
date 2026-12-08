import { describe, it, expect } from 'vitest';
import { autoScale, weakMachine, fpsFor } from '../src/client/perf';

describe('interfaz adaptativa y modo liviano', () => {
  it('escala automática según la pantalla', () => {
    expect(autoScale(1366, 700)).toBeLessThan(0.9);   // notebook: más chica para que todo entre
    expect(autoScale(1536, 816)).toBeGreaterThanOrEqual(0.95); // 1920 al 125 %: como siempre
    expect(autoScale(1536, 816)).toBeLessThanOrEqual(1);
    expect(autoScale(1920, 1040)).toBe(1);            // Full HD: igual que siempre
    expect(autoScale(2560, 1400)).toBe(1.2);          // monitor 2K: más grande, con tope
    expect(autoScale(800, 500)).toBe(0.7);            // nunca más chica que 70 %
  });
  it('va de 5 en 5 %', () => {
    for (const [w, h] of [[1280, 720], [1440, 900], [1600, 900], [1920, 1040]]) expect(Math.round(autoScale(w, h) * 100) % 5).toBe(0);
  });
  it('computador débil', () => {
    expect(weakMachine(4, 8)).toBe(true);
    expect(weakMachine(8, 4)).toBe(true);
    expect(weakMachine(8, 8)).toBe(false);
    expect(weakMachine(12, undefined)).toBe(false);
  });
  it('vistas previas a menos cuadros que el proyector', () => {
    expect(fpsFor(640)).toBeLessThan(fpsFor(1280));
  });
});
