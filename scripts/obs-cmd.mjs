// Manda un obs.cmd al plugin de OBS (Avivo Connect) a través del servidor de Avivo y muestra su obs.result.
// Uso: node scripts/obs-cmd.mjs '<json del cmd>' [--port 3010]
// Ejemplo: node scripts/obs-cmd.mjs '{"t":"ptzMove","camera":1,"pan":1,"tilt":0,"speed":12}'
// Por defecto el puerto 3010 (el Avivo de prueba). El 3000 es el Avivo instalado del culto: se niega a usarlo.
// Sale 0 con la línea JSON del obs.result; sale 1 si no hay respuesta en 5 s o si algo falla.
import WebSocket from 'ws';

const args = process.argv.slice(2);
let port = 3010;
const rest = [];
for (let i = 0; i < args.length; i++) {
  if (args[i] === '--port') port = Number(args[++i]);
  else rest.push(args[i]);
}
if (!Number.isInteger(port) || port < 1 || port > 65535) {
  console.error('obs-cmd: puerto inválido');
  process.exit(1);
}
if (port === 3000) {
  console.error('obs-cmd: el puerto 3000 es el Avivo del culto; usar el de prueba (3010)');
  process.exit(1);
}
if (rest.length !== 1) {
  console.error("uso: node scripts/obs-cmd.mjs '<json del cmd>' [--port 3010]");
  process.exit(1);
}
let cmd;
try {
  cmd = JSON.parse(rest[0]);
} catch (e) {
  console.error(`obs-cmd: JSON inválido: ${e.message}`);
  process.exit(1);
}

const id = 'cli-1';
const ws = new WebSocket(`ws://127.0.0.1:${port}/ws?role=operador`);
const timer = setTimeout(() => {
  console.error('obs-cmd: sin respuesta en 5 s');
  process.exit(1);
}, 5000);
ws.on('open', () => ws.send(JSON.stringify({ type: 'obs.cmd', id, cmd })));
ws.on('message', (data) => {
  let m;
  try { m = JSON.parse(String(data)); } catch { return; }
  if (m?.type !== 'obs.result' || m.id !== id) return;
  clearTimeout(timer);
  console.log(JSON.stringify(m));
  ws.close();
  process.exit(0);
});
ws.on('error', (e) => {
  clearTimeout(timer);
  console.error(`obs-cmd: ${e.message}`);
  process.exit(1);
});
