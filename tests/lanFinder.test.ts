import { describe, it, expect } from 'vitest';
import { candidates, ipv4Host } from '../src/client/lanFinder';

describe('búsqueda de Avivo en la red', () => {
  it('solo busca cuando el link usa un número de red local', () => {
    expect(ipv4Host('192.168.0.15')).toEqual([192, 168, 0, 15]);
    expect(ipv4Host('avivo.local')).toBeNull();
    expect(ipv4Host('127.0.0.1')).toBeNull();
    expect(ipv4Host('localhost')).toBeNull();
  });
  it('recorre la red empezando cerca del IP viejo, en cada puerta', () => {
    const c = candidates([192, 168, 0, 15], [3000, 3001]);
    expect(c.slice(0, 4).map(x => `${x.host}:${x.port}`)).toEqual(['192.168.0.15:3000', '192.168.0.15:3001', '192.168.0.16:3000', '192.168.0.14:3000']);
    expect(c.length).toBe(254 * 2);
    expect(new Set(c.map(x => `${x.host}:${x.port}`)).size).toBe(c.length);
    expect(c.every(x => !x.host.endsWith('.0') && !x.host.endsWith('.255'))).toBe(true);
  });
});
