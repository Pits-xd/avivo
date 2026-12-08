import { describe, it, expect } from 'vitest';
import { cmpVersion, unseenNotes } from '../src/client/operador/WhatsNew';

const N = ['1.5.7', '1.5.6', '1.5.5', '1.4.9', '1.5.10'].map(v => ({ version: v, date: '2026-12-01', items: [v] }));

describe('novedades', () => {
  it('compara versiones por número', () => {
    expect(cmpVersion('1.5.10', '1.5.9')).toBeGreaterThan(0);
    expect(cmpVersion('1.4.9', '1.5.0')).toBeLessThan(0);
  });
  it('muestra todas las que no vio (saltó varias), la más nueva primero', () => {
    expect(unseenNotes(N, '1.5.5', '1.5.7').map(n => n.version)).toEqual(['1.5.7', '1.5.6']);
  });
  it('primera vez: solo la última', () => {
    expect(unseenNotes(N, null, '1.5.7').map(n => n.version)).toEqual(['1.5.7']);
  });
});
