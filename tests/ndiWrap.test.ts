import { describe, it, expect } from 'vitest';
import { wrapNdiSender, receivers } from '../src/server/ndiOutputs';

function fake(conns: { n: number }) {
  const sent: unknown[] = [], audio: unknown[] = [];
  const s: any = {
    connections: () => conns.n,
    video: (f: { data: unknown }) => { sent.push(f.data); return Promise.resolve(); },
    audio: (a: unknown) => { audio.push(a); return Promise.resolve(); },
    destroy: () => Promise.resolve(),
  };
  return { s, sent, audio };
}

describe('NDI: envoltorio de la fuente', () => {
  it('sin receptores no manda video ni sonido', async () => {
    const c = { n: 0 }, { s, sent, audio } = fake(c);
    let t = 0;
    wrapNdiSender(s, 'x', () => t);
    await s.video({ data: Buffer.from('a') }); t += 2000;
    await s.audio({});
    expect(sent).toEqual([]);
    expect(audio).toEqual([]);
  });

  it('con receptores manda lo nuevo y repite lo quieto cada segundo', async () => {
    const c = { n: 1 }, { s, sent } = fake(c);
    let t = 0;
    wrapNdiSender(s, 'x', () => t);
    const a = Buffer.from('a'), b = Buffer.from('b');
    await s.video({ data: a }); t += 33;
    await s.video({ data: a }); t += 33;   // igual y reciente: no
    await s.video({ data: b }); t += 1100; // nuevo: sí
    await s.video({ data: b });            // igual pero pasó 1 s: sí
    expect(sent).toEqual([a, b, b]);
  });

  it('al conectarse alguien no manda el cuadro viejo: espera uno nuevo (con tope)', async () => {
    const c = { n: 0 }, { s, sent } = fake(c);
    let t = 0;
    wrapNdiSender(s, 'x', () => t);
    const old = Buffer.from('viejo'), nuevo = Buffer.from('nuevo');
    await s.video({ data: old }); t += 100;
    c.n = 1;
    await s.video({ data: old }); t += 100; // viejo recién conectado: no
    await s.video({ data: nuevo });         // cuadro nuevo: sí
    expect(sent).toEqual([nuevo]);
  });

  it('si no llega cuadro nuevo, el viejo sale después del tope (nunca queda negro)', async () => {
    const c = { n: 0 }, { s, sent } = fake(c);
    let t = 0;
    wrapNdiSender(s, 'x', () => t);
    const old = Buffer.from('viejo');
    await s.video({ data: old });
    c.n = 2;
    await s.video({ data: old }); t += 1600;
    await s.video({ data: old });
    expect(sent).toEqual([old]);
  });

  it('receivers: sin dato se asume que hay alguien (se manda como antes)', () => {
    expect(receivers({})).toBe(1);
    expect(receivers({ connections: () => { throw new Error('x'); } })).toBe(1);
    expect(receivers({ connections: () => 0 })).toBe(0);
  });
});
