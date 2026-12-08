// Sonido por NDI: solo en las ventanas invisibles de NDI (Electron expone window.avivoNdiAudio).
// Junta el sonido de todos los videos/audios de la página y lo manda en bloques (48 kHz, estéreo, canales separados).
// La ventana está muteada (no suena en los parlantes de la compu); el sonido solo sale por NDI.

type Send = (data: ArrayBuffer, sampleRate: number, channels: number, frames: number) => void;

let started = false;

/**
 * `id`: la salida NDI propia. Si la app instalada no trae el puente de sonido (instaladores viejos), el sonido va por
 * un WebSocket al servidor de esta misma compu, que lo manda por NDI.
 */
export function startNdiAudio(id?: string) {
  let send = (window as unknown as { avivoNdiAudio?: Send }).avivoNdiAudio;
  if (!send && id) send = socketSender(id);
  if (!send || started) return;
  started = true;
  const ctx = new AudioContext({ sampleRate: 48000 });
  const mix = ctx.createGain();
  const FRAMES = 1024;
  // ScriptProcessor: simple y suficiente para pasar el sonido tal cual (no se procesa nada).
  const proc = ctx.createScriptProcessor(FRAMES, 2, 2);
  proc.onaudioprocess = e => {
    const l = e.inputBuffer.getChannelData(0), r = e.inputBuffer.getChannelData(1);
    const out = new Float32Array(FRAMES * 2);
    out.set(l, 0); out.set(r, FRAMES);
    send(out.buffer, ctx.sampleRate, 2, FRAMES);
  };
  mix.connect(proc);
  proc.connect(ctx.destination);
  const seen = new WeakSet<HTMLMediaElement>();
  const hook = (el: HTMLMediaElement) => {
    if (seen.has(el)) return;
    seen.add(el);
    try { ctx.createMediaElementSource(el).connect(mix); } catch { /* ya conectado */ }
  };
  const scan = () => { document.querySelectorAll('video, audio').forEach(el => hook(el as HTMLMediaElement)); if (ctx.state === 'suspended') ctx.resume().catch(() => {}); };
  new MutationObserver(scan).observe(document.body, { childList: true, subtree: true });
  scan();
  // Si el contexto de sonido quedó suspendido (sin cambios en la página que lo despierten), se reanuda solo.
  setInterval(() => { if (ctx.state !== 'running') ctx.resume().catch(() => {}); }, 2000);
}

/** Manda los bloques de sonido por ws://<este servidor>/ndi-audio?id=… (se reconecta solo si se corta). */
function socketSender(id: string): Send {
  let ws: WebSocket | null = null, sr = 0, ch = 0, wait = 0;
  const open = () => {
    if (Date.now() < wait) return;
    wait = Date.now() + 2000;
    ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ndi-audio?id=${encodeURIComponent(id)}`);
    ws.binaryType = 'arraybuffer';
    sr = 0; ch = 0;
    ws.onclose = () => { ws = null; };
  };
  return (data, sampleRate, channels) => {
    if (!ws) open();
    if (!ws || ws.readyState !== 1) return;
    if (sr !== sampleRate || ch !== channels) { sr = sampleRate; ch = channels; ws.send(JSON.stringify({ sr, ch })); }
    if (ws.bufferedAmount < 1 << 20) ws.send(data);
  };
}
