// Plugin de OBS falso para probar el panel OBS del Operador sin OBS.
// Uso: node scripts/obs-mock.mjs   (con el servidor de Avivo corriendo; PORT=3000 por defecto)
// Se conecta como obsplugin, anuncia escenas y una cámara PTZ, responde ok:true a todo obs.cmd y lo imprime.
import WebSocket from 'ws';

const url = `ws://127.0.0.1:${process.env.PORT || 3000}/ws?role=obsplugin`;
const state = {
  scenes: ['MINIATURA', 'CAMERA', 'CAMERA COM LETRAS'],
  current: 'MINIATURA',
  preview: null,
  studioMode: false,
  streaming: false,
  recording: false,
  streamTimeMs: 0,
  recordTimeMs: 0,
  ptz: {
    cameras: [{
      id: 1, name: 'Dispositivo PTZ',
      presets: ['Palco', 'Palco Perto', 'Musicos', 'Piano', 'Bateria', 'Guitarra', 'Igreja Ezquerda', 'Igreja Direita', 'DIREITORIA', 'APRESENTAÇÃO'].map((name, id) => ({ id, name })),
    }],
  },
};
let streamAt = 0, recordAt = 0;

const ws = new WebSocket(url);
const send = m => ws.readyState === WebSocket.OPEN && ws.send(JSON.stringify(m));
const sendState = () => {
  state.streamTimeMs = state.streaming ? Date.now() - streamAt : 0;
  state.recordTimeMs = state.recording ? Date.now() - recordAt : 0;
  send({ type: 'obs.state', state });
};

ws.on('open', () => {
  console.log(`[obs-mock] conectado a ${url}`);
  send({ type: 'obs.hello', plugin: 'obs-mock 0.0.1', obs: '31.0.0', caps: ['scenes', 'stream', 'record', 'sources', 'setup', 'ptz'] });
  sendState();
});
ws.on('message', raw => {
  let m;
  try { m = JSON.parse(String(raw)); } catch { return; }
  if (m.type !== 'obs.cmd') return;
  const c = m.cmd ?? {};
  console.log('[obs-mock] obs.cmd', JSON.stringify(c));
  if (c.t === 'scene' && state.scenes.includes(c.name)) state.current = c.name;
  if (c.t === 'stream') { state.streaming = !!c.on; if (c.on) streamAt = Date.now(); }
  if (c.t === 'record') { state.recording = !!c.on; if (c.on) recordAt = Date.now(); }
  send({ type: 'obs.result', id: m.id, ok: true });
  sendState();
});
// Con transmisión o grabación activas, el tiempo avanza como en OBS.
setInterval(() => { if (state.streaming || state.recording) sendState(); }, 1000);
ws.on('close', (code, reason) => { console.log(`[obs-mock] cerrado ${code} ${reason}`); process.exit(0); });
ws.on('error', e => { console.error('[obs-mock] error:', e.message); process.exit(1); });
