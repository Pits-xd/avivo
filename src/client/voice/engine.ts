// Reconocimiento de voz sin internet (Vosk en el navegador, modelos en resources/voice/<idioma>.tar.gz).
// Escritorio: el servidor los sirve en /voice/. Web: van con la app y el service worker los guarda.
// Para cambiar de motor (ej. Whisper en PCs buenos) basta otra clase con la misma forma.
import type { KaldiRecognizer, Model } from 'vosk-browser';
import { PhraseCutter, toWav16k, transcribe } from './cloud';

export type VoiceLang = 'pt' | 'es';
export type OnText = (text: string, final: boolean) => void;

const models = new Map<VoiceLang, Promise<Model>>();

function loadModel(lang: VoiceLang): Promise<Model> {
  let m = models.get(lang);
  if (!m) {
    // El worker de Vosk necesita la dirección completa (no relativa).
    const url = new URL(`${import.meta.env.BASE_URL}voice/${lang}.tar.gz`, location.href).href;
    m = import('vosk-browser').then(v => v.createModel(url, -1));
    m.catch(() => models.delete(lang));
    models.set(lang, m);
  }
  return m;
}

/** Whisper en la nube activado (por defecto sí). Se apaga con localStorage avivo.voiceCloud = 'off'. */
export function cloudEnabled(): boolean {
  try { return localStorage.getItem('avivo.voiceCloud') !== 'off'; } catch { return true; }
}

export class VoiceEngine {
  private ctx: AudioContext | null = null;
  private stream: MediaStream | null = null;
  /** Turno del arranque en curso (ver start). */
  private run = 0;
  private node: ScriptProcessorNode | null = null;
  private rec: KaldiRecognizer | null = null;
  private model: Model | null = null;
  private onText: OnText = () => {};
  // Nube (Whisper): mientras responde, sus frases mandan; lo que entiende Vosk queda guardado por si la nube falla.
  private cutter: PhraseCutter | null = null;
  private cloudDownUntil = 0;
  private voskHeld: string[] = [];
  private lang: VoiceLang = 'pt';
  /** Último motor que entendió una frase ('nube' o 'local'), para mostrarlo al operador. */
  engineUsed: 'cloud' | 'local' | null = null;
  /** Nivel del micrófono (0 a 1), para la barrita del operador. */
  level = 0;

  /** Pide el micrófono, carga el modelo y empieza a escuchar. `words`: vocabulario (las palabras del capítulo). */
  async start(lang: VoiceLang, onText: OnText, words?: string[], deviceId?: string) {
    this.stop();
    // Cada arranque tiene su turno: si mientras carga (micrófono, modelo) se arranca otra vez o se detiene,
    // este arranque viejo se cancela solo (antes usaba el micrófono ya borrado: "parameter 1 is not of type MediaStream").
    const run = ++this.run;
    this.onText = onText;
    this.lang = lang;
    this.voskHeld = [];
    // Diagnóstico: window.avivoVoz.simular('/audio.wav') hace que escuche ese archivo en vez del micrófono.
    const testUrl: string | undefined = (window as any).__avivoAudioUrl;
    let stream: MediaStream | null = null;
    if (!testUrl) {
      const opts = { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true };
      try { stream = await navigator.mediaDevices.getUserMedia({ audio: { ...opts, deviceId: deviceId ? { exact: deviceId } : undefined } }); }
      catch (e: any) {
        // El micrófono elegido ya no está (otra placa, otro puerto USB): se usa el que haya.
        if (deviceId && (e?.name === 'OverconstrainedError' || e?.name === 'NotFoundError')) stream = await navigator.mediaDevices.getUserMedia({ audio: opts });
        else throw e;
      }
      if (run !== this.run) { stream.getTracks().forEach(t => t.stop()); return; }
      this.stream = stream;
    }
    this.model = await loadModel(lang);
    if (run !== this.run) { stream?.getTracks().forEach(t => t.stop()); return; }
    this.ctx = new AudioContext();
    this.makeRecognizer(words);
    let src: AudioNode;
    if (testUrl) {
      const buf = await this.ctx.decodeAudioData(await (await fetch(testUrl)).arrayBuffer());
      const play = this.ctx.createBufferSource();
      play.buffer = buf;
      play.start();
      src = play;
    } else src = this.ctx.createMediaStreamSource(stream!);
    // ScriptProcessor: lo que usa vosk-browser; anda en todos los Chrome/Edge, también viejos.
    this.node = this.ctx.createScriptProcessor(4096, 1, 1);
    if (cloudEnabled()) this.cutter = new PhraseCutter(this.ctx.sampleRate, (pcm, rate) => void this.sendPhrase(pcm, rate));
    this.node.onaudioprocess = e => {
      const data = e.inputBuffer.getChannelData(0);
      this.cutter?.push(data);
      let sum = 0;
      for (let i = 0; i < data.length; i += 16) sum += data[i] * data[i];
      this.level = Math.min(1, Math.sqrt(sum / (data.length / 16)) * 4);
      try { this.rec?.acceptWaveform(e.inputBuffer); } catch { /* recognizer recién cambiado */ }
    };
    src.connect(this.node);
    this.node.connect(this.ctx.destination);
  }

  /** Cambia el vocabulario. Hoy no se usa: en las pruebas con Juan 3 el vocabulario cerrado entendía peor que el libre. */
  setWords(words?: string[]) {
    if (this.ctx && this.model) this.makeRecognizer(words);
  }

  private makeRecognizer(words?: string[]) {
    this.rec?.remove();
    const grammar = words?.length ? JSON.stringify([...new Set(words)].concat('[unk]')) : undefined;
    const rec = new this.model!.KaldiRecognizer(this.ctx!.sampleRate, grammar);
    rec.on('partialresult', (m: any) => { if (m.result?.partial) this.onText(m.result.partial, false); });
    rec.on('result', (m: any) => {
      const text = m.result?.text ?? '';
      if (this.cloudActive()) { if (text) this.voskHeld.push(text); return; }
      this.engineUsed = 'local';
      this.onText(text, true);
    });
    this.rec = rec;
  }

  /** ¿Se usa la nube ahora? (activada, con internet y sin fallar en el último medio minuto). */
  private cloudActive() { return !!this.cutter && navigator.onLine !== false && Date.now() >= this.cloudDownUntil; }

  private async sendPhrase(pcm: Float32Array, rate: number) {
    if (!this.cloudActive()) return;
    const held = this.voskHeld;
    this.voskHeld = [];
    const text = await transcribe(toWav16k(pcm, rate), this.lang);
    if (!this.ctx) return; // se apagó mientras esperaba
    if (text === null) {
      // Falló la nube: se usa lo que entendió Vosk en esta frase y se vuelve a probar la nube en 30 s.
      this.cloudDownUntil = Date.now() + 30_000;
      this.engineUsed = 'local';
      const local = [...held, ...this.voskHeld].join(' ').trim();
      this.voskHeld = [];
      if (local) this.onText(local, true);
      return;
    }
    this.engineUsed = 'cloud';
    if (text) this.onText(text, true);
  }

  /** La nube está entendiendo ahora (para que las proyecciones esperen su frase final). */
  get cloudLive() { return this.cloudActive(); }

  get running() { return !!this.ctx; }

  stop() {
    this.run++;
    this.cutter = null;
    this.node?.disconnect();
    this.node = null;
    this.rec?.remove();
    this.rec = null;
    this.stream?.getTracks().forEach(t => t.stop());
    this.stream = null;
    this.ctx?.close().catch(() => {});
    this.ctx = null;
    this.level = 0;
  }
}
