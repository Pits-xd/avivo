import { describe, it, expect } from 'vitest';
import { typedSlideNumber } from '../src/client/operador/Shortcuts';

describe('números de slide por teclado', () => {
  it('un dígito salta de una', () => { expect(typedSlideNumber('3', 10_000, 14)).toBe(3); });
  it('dos dígitos seguidos forman 12', () => {
    expect(typedSlideNumber('1', 20_000, 14)).toBe(1);
    expect(typedSlideNumber('2', 20_300, 14)).toBe(12);
  });
  it('si pasa tiempo, el segundo dígito va solo', () => {
    expect(typedSlideNumber('1', 30_000, 14)).toBe(1);
    expect(typedSlideNumber('2', 31_500, 14)).toBe(2);
  });
  it('si el número junto no existe, empieza otra vez', () => {
    expect(typedSlideNumber('1', 40_000, 14)).toBe(1);
    expect(typedSlideNumber('5', 40_200, 14)).toBe(5);
  });
});
