// Capítulo 8: Voz (voz 22,0 s).
// En Chrome sin ventana no hay micrófono: la voz "escucha" un WAV de silencio (window.avivoVoz.simular) y
// el texto que diría el predicador se le pasa al motor real (engine.onText), así corren de verdad el
// seguimiento de la lectura (follow.ts) y la detección de citas (spoken.ts), con "Projetar sozinho".
// El motor se busca por la fibra de React del botón Voz (useVoice lo guarda en un useRef).

/** WAV de 2 s de silencio como "micrófono" (blob en la página) y sin Whisper en la nube. */
const SILENCIO = `localStorage.setItem('avivo.voiceCloud','off');
const sr=16000,n=sr*2,b=new ArrayBuffer(44+n*2),v=new DataView(b);const w=(o,s)=>{for(let i=0;i<s.length;i++)v.setUint8(o+i,s.charCodeAt(i))};
w(0,'RIFF');v.setUint32(4,36+n*2,true);w(8,'WAVE');w(12,'fmt ');v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,1,true);
v.setUint32(24,sr,true);v.setUint32(28,sr*2,true);v.setUint16(32,2,true);v.setUint16(34,16,true);w(36,'data');v.setUint32(40,n*2,true);
window.avivoVoz.simular(URL.createObjectURL(new Blob([b],{type:'audio/wav'})));`;

/** Encuentra el VoiceEngine, le quita Vosk (que no oiga nada del silencio) y le pone un nivel de micrófono que se mueve. */
const MOTOR = `const btn=document.querySelector('.bv-voz').closest('button'); const k=Object.keys(btn).find(k=>k.startsWith('__reactFiber'));
let f=btn[k], eng=null;
while(f&&!eng){ let s=f.memoizedState; while(s&&typeof s==='object'&&'next' in s){ const m=s.memoizedState;
  if(m&&typeof m==='object'&&'current' in m&&m.current&&typeof m.current==='object'&&'engineUsed' in m.current&&'level' in m.current){eng=m.current;break}
  s=s.next } f=f.return }
if(!eng) return false;
window.__eng=eng; eng.rec=null; eng.makeRecognizer=function(){ this.rec=null; };
Object.defineProperty(eng,'level',{configurable:true,get(){return 0.3+0.4*Math.abs(Math.sin(Date.now()/210))},set(){}});
return true;`;

/** Lo que "dice" el predicador: texto parcial (final=false) o frase terminada (final=true). */
const say = (op, text, final = false) => op.js(`window.__eng && window.__eng.onText(${JSON.stringify(text)}, ${final})`);

/** Texto en portugués del versículo al vivo (sin el número ni la segunda versión). */
const liveVerse = op => op.js(`const e=document.querySelector('.bv-verse.live'); if(!e) return ''; const c=e.cloneNode(true); c.querySelectorAll('.t2,.n').forEach(x=>x.remove()); return c.textContent.replace(/^\\s*–\\s*/,'').trim()`);

/** Lee un versículo palabra por palabra, como lo va entendiendo el motor. */
async function read(op, h, gap, final) {
  const words = (await liveVerse(op)).split(/\s+/).filter(Boolean);
  const acc = [];
  for (const w of words) { acc.push(w); await say(op, acc.join(' ')); await h.sleep(gap); }
  if (final) await say(op, acc.join(' '), true);
}

/** Lleva el puntero al versículo al vivo (o al elegido, si el vivo cambió). */
const toVerse = async op => { await op.js(`const e=document.querySelector('.bv-verse.live')||document.querySelector('.bv-verse.sel'); document.querySelectorAll('[data-cap=vLive]').forEach(x=>x.removeAttribute('data-cap')); e&&e.setAttribute('data-cap','vLive')`); await op.moveTo('[data-cap=vLive]'); };

const waitVoz = async (op, h, txt, ms = 4000) => {
  for (let i = 0; i < ms / 100; i++) { if (await op.js(`return document.querySelector('.bv-voz')?.textContent`) === txt) return true; await h.sleep(100); }
  return false;
};

export default {
  id: '08',
  total: 23.5,
  outputs: ['proyector'],
  async prep(op, h) {
    await op.js(SILENCIO);
    await op.click('text=Ir para a Bíblia'); await h.sleep(900);
    // Salmo 23:1 ya al aire: es lo que "lee" el predicador.
    await op.type('sl 23 1', 14); await op.key('Enter', 'Enter', 13); await h.sleep(1200);
    // Precarga del modelo de voz (32 MB): prender, esperar, apagar. Al grabar arranca al instante.
    await op.js(`document.querySelector('.bv-voz').closest('button').click()`);
    await waitVoz(op, h, 'Voz ligada', 15000);
    await op.js(MOTOR);
    await op.js(`document.querySelector('.bv-voz').closest('button').click()`);
    await h.sleep(500);
    await op.moveTo('.bv-verses', 300);
  },
  steps: (op, h) => [
    [0.3, 'versos', () => toVerse(op), { versos: '.bv-verses' }],
    // "Ligue o microfone no botão Voz"
    [4.6, 'liga-voz', async () => { await op.click('.bv-voz'); await waitVoz(op, h, 'Voz ligada', 3000); await op.js(MOTOR); }, { voz: '.bv-tools button:has(.bv-voz)' }],
    [6.4, 'painel', () => op.moveTo('.bv-voice-head'), { painel: '.bv-voice' }],
    // "Enquanto o pregador lê, o Avivo acompanha a leitura e passa sozinho para o próximo versículo"
    [7.3, 'le-v1', () => read(op, h, 170, true), { heard: '.bv-voice-heard', barra: '.bv-voice-bar' }],
    [9.8, 'le-v2', () => read(op, h, 150, false), { heard: '.bv-voice-heard' }],
    [12.3, 'pausa', async () => { await say(op, '', true); await op.moveTo('.bv-voice-heard'); }],
    // "por exemplo «João três dezesseis», o versículo aparece sozinho"
    [14.9, 'cita-1', () => say(op, 'joão')],
    [15.35, 'cita-2', () => say(op, 'joão três'), { sug: '.bv-sug' }],
    [15.75, 'cita-3', () => say(op, 'joão três dezesseis')],
    [16.3, 'cita-final', async () => { await say(op, 'joão três dezesseis', true); await h.sleep(500); await op.moveTo('.bv-sug'); }, { sug: '.bv-sug', versos: '.bv-verses' }],
    // "Tudo isso funciona sem internet"
    [18.7, 'sem-internet', () => op.moveTo('.bv-voice-mic'), { painel: '.bv-voice' }],
    [21.2, 'fim', () => toVerse(op)],
  ],
  async cleanup(op, h) {
    await op.js(`const b=document.querySelector('.bv-voz'); if(b && b.textContent!=='Voz') b.closest('button').click(); window.avivoVoz.simular(null)`);
    await h.sleep(300);
    await h.esc(); await h.sleep(300);
    await op.js(`const b=[...document.querySelectorAll('button')].find(x=>/Ir para Letras/.test(x.textContent)); b&&b.click()`);
  },
  meta: {
    boxes: [
      { key: 'voz', t0: 4.7, t1: 7.2, label: 'Botão “Voz” → “Voz ligada”' },
      { key: 'heard', t0: 7.4, t1: 12.5, label: 'Acompanha a leitura' },
      { key: 'sug', t0: 16.4, t1: 18.5, label: 'Cita e aparece' },
      { key: 'painel', t0: 18.7, t1: 22.4, label: 'Sem internet', small: true },
    ],
    captions: [
      { t0: 4.7, t1: 7.2, html: 'Ligue o microfone no botão <b>Voz</b>, na Bíblia' },
      { t0: 7.3, t1: 12.5, html: 'O pregador lê → o versículo <b>passa sozinho</b>' },
      { t0: 12.6, t1: 18.5, html: 'Ele diz <b>“João três dezesseis”</b> → aparece no telão' },
      { t0: 18.7, t1: 22.4, html: 'Tudo funciona <b>sem internet</b>, direto no computador' },
    ],
    heroes: [
      { kind: 'lift', t0: 7.4, t1: 12.4, box: 'heard', chips: [
        { t: 7.6, label: 'Ouvindo', value: '“O Senhor é meu pastor…”' },
        { t: 9.4, label: 'Passou para', value: 'Salmos 23:2' },
        { t: 11.6, label: 'Passou para', value: 'Salmos 23:3' },
      ] },
      { kind: 'split', t0: 16.5, t1: 18.5, output: 'telao', text: '“João três dezesseis” → João 3:16 no telão' },
      { kind: 'statement', t0: 18.7, t1: 22.4, lines: ['Tudo isso funciona'], big: 'sem internet', badges: [{ t: 20.8, label: 'Direto no computador' }] },
    ],
  },
};
