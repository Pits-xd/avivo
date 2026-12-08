import { describe, it, expect } from 'vitest';
import { answer, cleanName, ipFor, parseQuestions, readName, serviceAnswer, serviceInstance, type AvivoService } from '../src/server/mdns';

/** Consulta mDNS como la manda Windows/Chrome: "¿quién es <name>?" tipo A. */
function query(name: string, type = 1, unicast = false): Buffer {
  const labels = name.split('.').map(l => Buffer.concat([Buffer.from([l.length]), Buffer.from(l)]));
  const head = Buffer.alloc(12); head.writeUInt16BE(1, 4);
  const tail = Buffer.alloc(4); tail.writeUInt16BE(type, 0); tail.writeUInt16BE(unicast ? 0x8001 : 1, 2);
  return Buffer.concat([head, ...labels, Buffer.from([0]), tail]);
}

describe('nombre fijo en la red (mDNS)', () => {
  it('limpia el nombre', () => {
    expect(cleanName('Igreja São Paulo')).toBe('igreja-sao-paulo');
    expect(cleanName('avivo.local')).toBe('avivo');
    expect(cleanName('')).toBe('avivo');
  });
  it('lee la pregunta', () => {
    const { qs } = parseQuestions(query('Avivo.local', 1, true));
    expect(qs).toEqual([{ name: 'avivo.local', type: 1, unicast: true }]);
  });
  it('ignora respuestas', () => {
    expect(parseQuestions(answer('avivo.local', '192.168.0.10')).qs).toEqual([]);
  });
  it('la respuesta lleva el nombre y el IP', () => {
    const b = answer('avivo.local', '192.168.0.10');
    expect(b.readUInt16BE(6)).toBe(1); // una respuesta
    expect(readName(b, 12).name).toBe('avivo.local');
    expect([...b.subarray(b.length - 4)]).toEqual([192, 168, 0, 10]);
  });
  it('contesta con el IP de la misma red que pregunta', () => {
    const list = [{ address: '10.0.0.5', netmask: '255.255.255.0' }, { address: '192.168.1.20', netmask: '255.255.255.0' }];
    expect(ipFor('192.168.1.77', list)).toBe('192.168.1.20');
    expect(ipFor('10.0.0.9', list)).toBe('10.0.0.5');
    expect(ipFor('172.16.0.1', list)).toBe('10.0.0.5');
  });

  describe('servicio _avivo._tcp (DNS-SD)', () => {
    const svc: AvivoService = { lanName: 'Avivo', id: 'abcd12345678', pc: 'PC-IGREJA', port: 3000, v: '2.1.3' };
    it('nombre de instancia', () => {
      expect(serviceInstance(svc)).toBe('avivo-abcd._avivo._tcp.local');
    });
    it('la respuesta trae PTR, SRV, TXT y A', () => {
      const b = serviceAnswer(svc, 'avivo.local', '192.168.1.10');
      expect(b.readUInt16BE(6)).toBe(4);
      let p = 12;
      const rrs: { name: string; type: number; rd: number; len: number }[] = [];
      for (let i = 0; i < 4; i++) {
        const { name, next } = readName(b, p);
        const len = b.readUInt16BE(next + 8);
        rrs.push({ name, type: b.readUInt16BE(next), rd: next + 10, len });
        p = next + 10 + len;
      }
      expect(rrs.map(r => r.type)).toEqual([12, 33, 16, 1]);
      const [ptr, srv, txt, a] = rrs;
      expect(ptr.name).toBe('_avivo._tcp.local');
      expect(readName(b, ptr.rd).name).toBe('avivo-abcd._avivo._tcp.local');
      expect(srv.name).toBe('avivo-abcd._avivo._tcp.local');
      expect(b.readUInt16BE(srv.rd + 4)).toBe(3000);
      expect(readName(b, srv.rd + 6).name).toBe('avivo.local');
      const strs: string[] = [];
      for (let o = txt.rd; o < txt.rd + txt.len;) { const l = b[o]; strs.push(b.toString('utf8', o + 1, o + 1 + l)); o += 1 + l; }
      expect(strs).toEqual(['id=abcd12345678', 'pc=PC-IGREJA', 'v=2.1.3']);
      expect(a.name).toBe('avivo.local');
      expect([...b.subarray(a.rd, a.rd + 4)]).toEqual([192, 168, 1, 10]);
    });
    it('lee una consulta PTR', () => {
      expect(parseQuestions(query('_avivo._tcp.local', 12)).qs).toEqual([{ name: '_avivo._tcp.local', type: 12, unicast: false }]);
    });
  });
});
