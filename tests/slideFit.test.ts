import { describe, it, expect } from 'vitest';
// La búsqueda del tamaño: el mínimo del tema se respeta mientras entre; si no entra, se sigue achicando.
function pick(fitsAt: (px: number) => boolean, minFont: number, maxFont: number) {
  let lo = fitsAt(minFont) ? minFont : 6, hi = maxFont;
  while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (fitsAt(mid)) lo = mid; else hi = mid; }
  return lo;
}
describe('tamaño de la letra', () => {
  it('entra con el mínimo del tema: busca el más grande', () => { expect(pick(px => px <= 70, 40, 110)).toBe(70); });
  it('no entra ni con el mínimo: baja de él y queda entero', () => { expect(pick(px => px <= 31, 50, 110)).toBe(31); });
});
