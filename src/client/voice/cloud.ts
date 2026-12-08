// Voz a texto en la nube (Whisper en el worker de Avivo): corta el micrófono en frases (cuando alguien habla y hace
// una pausa) y manda cada frase. Un PC débil no hace el trabajo pesado y entiende bien las citas.
// Si no hay internet o falla, Avivo sigue con Vosk (ver engine.ts).

export const STT_URL = 'https://avivo.igrejadonomedejesus.com/stt/v1';

/** Detector de frases por volumen: empieza al hablar, termina tras una pausa o al llegar al máximo. */
export class PhraseCutter {
  private chunks: Float32Array[] = [];
  private speaking = false;
  private silentMs = 0;
  private spokenMs = 0;
  private noise = 0.01;
  constructor(private rate: number, private onPhrase: (pcm: Float32Array, rate: number) => void,
    private opts = { pauseMs: 650, maxMs: 9000, minMs: 500, preMs: 250 }) {}

  push(data: Float32Array) {
    let sum = 0;
    for (let i = 0; i < data.length; i++) sum += data[i] * data[i];
    const rms = Math.sqrt(sum / data.length);
    const ms = (data.length / this.rate) * 1000;
    // Ruido de fondo que se adapta despacio; habla = bastante más fuerte que el ruido.
    if (!this.speaking) this.noise = this.noise * 0.95 + rms * 0.05;
    const loud = rms > Math.max(0.012, this.noise * 2.8);
    const copy = new Float32Array(data);
    if (!this.speaking) {
      this.chunks.push(copy);
      // Se guarda un poquito de antes (para no cortar la primera sílaba).
      let pre = 0;
      for (let i = this.chunks.length - 1; i >= 0; i--) { pre += (this.chunks[i].length / this.rate) * 1000; if (pre > this.opts.preMs) { this.chunks = this.chunks.slice(i); break; } }
      if (loud) { this.speaking = true; this.silentMs = 0; this.spokenMs = ms; }
      return;
    }
    this.chunks.push(copy);
    this.spokenMs += ms;
    this.silentMs = loud ? 0 : this.silentMs + ms;
    if (this.silentMs >= this.opts.pauseMs || this.spokenMs >= this.opts.maxMs) this.flush();
  }

  flush() {
    const speech = this.spokenMs - this.silentMs;
    const all = this.chunks;
    this.chunks = []; this.speaking = false; this.silentMs = 0; this.spokenMs = 0;
    if (speech < this.opts.minMs || !all.length) return;
    const n = all.reduce((s, c) => s + c.length, 0);
    const pcm = new Float32Array(n);
    let o = 0;
    for (const c of all) { pcm.set(c, o); o += c.length; }
    this.onPhrase(pcm, this.rate);
  }
}

/** PCM float → WAV 16 kHz mono 16 bits (lo que espera Whisper; ~32 KB por segundo). */
export function toWav16k(pcm: Float32Array, rate: number): ArrayBuffer {
  const out = 16000, ratio = rate / out, len = Math.floor(pcm.length / ratio);
  const buf = new ArrayBuffer(44 + len * 2);
  const v = new DataView(buf);
  const w = (o: number, s: string) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
  w(0, 'RIFF'); v.setUint32(4, 36 + len * 2, true); w(8, 'WAVE'); w(12, 'fmt '); v.setUint32(16, 16, true);
  v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, out, true); v.setUint32(28, out * 2, true);
  v.setUint16(32, 2, true); v.setUint16(34, 16, true); w(36, 'data'); v.setUint32(40, len * 2, true);
  for (let i = 0; i < len; i++) {
    // Promedio de las muestras que caen en este punto (evita el "serrucho" al bajar la frecuencia).
    const a = Math.floor(i * ratio), b = Math.max(a + 1, Math.floor((i + 1) * ratio));
    let s = 0;
    for (let j = a; j < b && j < pcm.length; j++) s += pcm[j];
    const x = Math.max(-1, Math.min(1, s / (b - a)));
    v.setInt16(44 + i * 2, x < 0 ? x * 0x8000 : x * 0x7fff, true);
  }
  return buf;
}

/** Manda una frase a Whisper. Devuelve el texto, o null si falló (sin internet, lento, error). */
export async function transcribe(wav: ArrayBuffer, lang: 'pt' | 'es', timeoutMs = 6000): Promise<string | null> {
  try {
    const r = await fetch(`${STT_URL}?lang=${lang}`, { method: 'POST', headers: { 'content-type': 'audio/wav', 'x-avivo': '1' }, body: wav, signal: AbortSignal.timeout(timeoutMs) });
    if (!r.ok) return null;
    const j = await r.json();
    return typeof j?.text === 'string' ? j.text : null;
  } catch { return null; }
}
