// Versión web: el estado "en vivo" compartido entre las ventanas (operador, proyector, OBS).
// Es un SharedWorker: hace lo mismo que el WebSocket del servidor (src/server/server.ts),
// con el mismo reduce() y el mismo reloj de 250 ms.
/// <reference lib="webworker" />
import { initialState, reduce } from '../../shared/live';
import { mediaShouldEnd } from '../../shared/media';
import type { Command, LiveState } from '../../shared/types';
import { logPlay } from './local';
import { parseAudioLevel } from '../../shared/audioReactive';

declare const self: SharedWorkerGlobalScope;

const DISPLAY_ROLES = new Set(['proyector', 'obs', 'escenario']);
const ports = new Set<MessagePort>();
let state: LiveState = initialState();
let lastAuto = Date.now();
let lastTick = Date.now();

const broadcast = () => {
  const msg = { type: 'state', state };
  for (const p of ports) p.postMessage(msg);
};

function dispatch(cmd: Command) {
  state = reduce(state, cmd, Date.now());
  if (cmd.t === 'show' || cmd.t === 'auto' || cmd.t === 'next' || cmd.t === 'prev' || cmd.t === 'goto') lastAuto = Date.now();
  if (cmd.t === 'show' && cmd.item.kind === 'song' && cmd.item.refId) logPlay(cmd.item.refId, cmd.item.title).catch(e => console.warn('[plays]', e));
  broadcast();
}

setInterval(() => {
  const now = Date.now();
  if (state.message?.until && state.message.until <= now) dispatch({ t: 'message', text: null });
  if (mediaShouldEnd(state.media, now)) dispatch({ t: 'media', m: { a: 'ended' } });
  if (state.stream && !state.stream.sync && mediaShouldEnd(state.stream.media, now)) dispatch({ t: 'stream', cmd: { t: 'media', m: { a: 'ended' } } });
  const a = state.announcements;
  if (a.running && a.auto !== false && a.items.length > 1 && now - lastTick >= a.intervalMs) {
    lastTick = now;
    dispatch({ t: 'announcements', action: 'tick' });
  } else if (!a.running) lastTick = now;
  if (state.auto.running && state.item && now - lastAuto >= state.auto.intervalMs) {
    if (state.index >= state.item.slides.length - 1) dispatch({ t: 'auto', action: 'stop' });
    else dispatch({ t: 'next' });
  }
}, 250);

self.onconnect = e => {
  const port = e.ports[0];
  let canCommand = false;
  port.onmessage = ev => {
    const m = ev.data;
    if (m?.type === 'hello') {
      canCommand = !DISPLAY_ROLES.has(String(m.role));
      ports.add(port);
      port.postMessage({ type: 'state', state });
    } else if (m?.type === 'bye') {
      ports.delete(port);
    } else if (m?.type === 'audioLevel') {
      // Nivel de audio medido en una ventana: se reparte a las demás, sin tocar el estado.
      const v = parseAudioLevel(m);
      if (v !== null) for (const p of ports) if (p !== port) p.postMessage({ type: 'audioLevel', v });
    } else if (m?.type === 'cmd' && canCommand && m.cmd && typeof m.cmd.t === 'string') {
      dispatch(m.cmd as Command);
    }
  };
  port.start();
};
