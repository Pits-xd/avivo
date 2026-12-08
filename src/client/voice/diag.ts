// Diagnóstico de la Lectura por voz sin micrófono: pasa un audio grabado por el motor y el seguidor.
// Desde la consola del operador: await window.avivoVoz.probar('pt', '/ruta/audio.wav', ['vers 1', 'vers 2'])
import { ReadingFollower, vocab } from '../../shared/bible/follow';
import type { VoiceLang } from './engine';

export async function probar(lang: VoiceLang, audioUrl: string, versos: string[], usarVocabulario = true) {
  const { createModel } = await import('vosk-browser');
  const model = await createModel(new URL(`${import.meta.env.BASE_URL}voice/${lang}.tar.gz`, location.href).href, -1);
  const buf = await new AudioContext().decodeAudioData(await (await fetch(audioUrl)).arrayBuffer());
  const grammar = usarVocabulario ? JSON.stringify(vocab(versos).concat('[unk]')) : undefined;
  const rec = new model.KaldiRecognizer(buf.sampleRate, grammar);
  const f = new ReadingFollower();
  let i = 0;
  const pasos: { en: string; a: number }[] = [];
  const frases: string[] = [];
  f.setSlide([versos[0]], versos[1] ? [versos[1]] : null);
  const oir = (text: string, final: boolean) => {
    if (final && text) frases.push(text);
    if (f.hear(text, final) && i < versos.length - 1) {
      i++;
      pasos.push({ en: text.split(' ').slice(-5).join(' '), a: i });
      f.setSlide([versos[i]], versos[i + 1] ? [versos[i + 1]] : null);
    }
  };
  let ultimo = Date.now();
  rec.on('partialresult', (m: any) => { ultimo = Date.now(); oir(m.result?.partial ?? '', false); });
  rec.on('result', (m: any) => { ultimo = Date.now(); oir(m.result?.text ?? '', true); });
  const data = buf.getChannelData(0);
  for (let o = 0; o < data.length; o += 4096) rec.acceptWaveformFloat(data.slice(o, o + 4096), buf.sampleRate);
  rec.retrieveFinalResult();
  // Espera a que el motor termine: 3 s sin resultados nuevos.
  await new Promise<void>(r => { const i = setInterval(() => { if (Date.now() - ultimo > 3000) { clearInterval(i); r(); } }, 250); });
  rec.remove();
  model.terminate();
  return { versiculoFinal: i + 1, de: versos.length, pasos, frases };
}

/** Modo Predicación: qué citas encuentra en un audio. await window.avivoVoz.predica('pt', '/audio.wav') */
export async function predica(lang: VoiceLang, audioUrl: string) {
  const { findSpokenRefs } = await import('../../shared/bible/spoken');
  const { formatRef } = await import('../../shared/bible/reference');
  const { createModel } = await import('vosk-browser');
  const model = await createModel(new URL(`${import.meta.env.BASE_URL}voice/${lang}.tar.gz`, location.href).href, -1);
  const buf = await new AudioContext().decodeAudioData(await (await fetch(audioUrl)).arrayBuffer());
  // Sin vocabulario cerrado: probado, el cerrado inventa citas ("João 2") que nadie dijo.
  const rec = new model.KaldiRecognizer(buf.sampleRate);
  const frases: string[] = [];
  let ultimo = Date.now();
  rec.on('result', (m: any) => { ultimo = Date.now(); if (m.result?.text) frases.push(m.result.text); });
  rec.on('partialresult', () => { ultimo = Date.now(); });
  const data = buf.getChannelData(0);
  for (let o = 0; o < data.length; o += 4096) rec.acceptWaveformFloat(data.slice(o, o + 4096), buf.sampleRate);
  rec.retrieveFinalResult();
  await new Promise<void>(r => { const i = setInterval(() => { if (Date.now() - ultimo > 3000) { clearInterval(i); r(); } }, 250); });
  rec.remove();
  model.terminate();
  // Igual que el operador: cada frase junto con las dos anteriores; sin repetir citas.
  const vistas = new Set<string>();
  const citas: string[] = [];
  frases.forEach((_, i) => {
    for (const r of findSpokenRefs(frases.slice(Math.max(0, i - 2), i + 1).join(' '))) {
      const t = formatRef(r, lang);
      if (!vistas.has(t)) { vistas.add(t); citas.push(t); }
    }
  });
  return { citas, frases };
}
