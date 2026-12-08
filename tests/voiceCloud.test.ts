import { describe, it, expect } from 'vitest';
import { PhraseCutter, toWav16k } from '../src/client/voice/cloud';

const RATE = 48000, BLOCK = 4096;
const tone = (n: number, amp: number) => Float32Array.from({ length: n }, (_, i) => Math.sin(i / 8) * amp);

function feed(cut: PhraseCutter, ms: number, amp: number) {
  const blocks = Math.round((ms / 1000) * RATE / BLOCK);
  for (let i = 0; i < blocks; i++) cut.push(tone(BLOCK, amp));
}

describe('voz en la nube: frases', () => {
  it('corta una frase después de la pausa, con un poquito de antes', () => {
    const got: number[] = [];
    const cut = new PhraseCutter(RATE, pcm => got.push(pcm.length / RATE));
    feed(cut, 1000, 0.001);   // silencio
    feed(cut, 1500, 0.2);     // habla
    feed(cut, 900, 0.001);    // pausa
    expect(got.length).toBe(1);
    expect(got[0]).toBeGreaterThan(1.5);
    expect(got[0]).toBeLessThan(3.2);
  });
  it('ruidos cortos no se mandan', () => {
    const got: number[] = [];
    const cut = new PhraseCutter(RATE, pcm => got.push(pcm.length));
    feed(cut, 500, 0.001); feed(cut, 170, 0.3); feed(cut, 900, 0.001);
    expect(got.length).toBe(0);
  });
  it('habla larga se corta en el máximo', () => {
    const got: number[] = [];
    const cut = new PhraseCutter(RATE, pcm => got.push(pcm.length / RATE));
    feed(cut, 20000, 0.2);
    expect(got.length).toBeGreaterThanOrEqual(2);
    expect(Math.max(...got)).toBeLessThan(9.8);
  });
  it('WAV 16 kHz mono', () => {
    const wav = toWav16k(tone(48000, 0.5), 48000);
    const v = new DataView(wav);
    expect(String.fromCharCode(v.getUint8(0), v.getUint8(1), v.getUint8(2), v.getUint8(3))).toBe('RIFF');
    expect(v.getUint32(24, true)).toBe(16000);
    expect(wav.byteLength).toBe(44 + 16000 * 2);
  });
});
