// Medición de rendimiento: abre las pantallas de Avivo en Chrome sin ventana y mide CPU, cuadros, tareas largas y memoria.
// Usa el servidor de prueba (puerto 3100; arrancarlo antes con `node scripts/run-test-server.mjs`).
//   node scripts/bench.mjs [--secs 8] [--port 3100] [--only operador,proyector] [--gpu]
// Sin --gpu, Chrome dibuja el WebGL por software: se parece a un PC débil (sirve para comparar antes/después).
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync, existsSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : d; };
const SECS = Number(arg('secs', 8));
const PORT = Number(arg('port', 3100));
const ONLY = arg('only', '');
const GPU = process.argv.includes('--gpu');
const OUT = arg('out', '');
const INJECT = arg('css', ''); // CSS extra para probar hipótesis (ej. "*{animation:none!important}")
const SCENE = arg('scene', '');
const LAYERS = process.argv.includes('--layers'); // cuenta las capas compuestas (y por qué existen) // solo los escenarios que contienen este texto
const BASE = `http://localhost:${PORT}`;

const CHROME = [
  process.env.CHROME,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome',
].find(p => p && existsSync(p));
if (!CHROME) { console.error('No encontré Chrome (usa CHROME=<ruta>)'); process.exit(1); }

const profile = mkdtempSync(join(tmpdir(), 'avivo-bench-'));
const chrome = spawn(CHROME, [
  '--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`, '--no-first-run', '--no-default-browser-check',
  '--window-size=1600,900', '--autoplay-policy=no-user-gesture-required', '--mute-audio',
  ...(GPU ? ['--enable-gpu', '--ignore-gpu-blocklist'] : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader']),
  'about:blank',
], { stdio: ['ignore', 'ignore', 'pipe'] });
const wsUrl = await new Promise((ok, bad) => {
  let buf = '';
  chrome.stderr.on('data', d => { buf += d; const m = /DevTools listening on (ws:\/\/\S+)/.exec(buf); if (m) ok(m[1]); });
  setTimeout(() => bad(new Error('Chrome no arrancó')), 15000);
});

// --- CDP mínimo
const ws = new WebSocket(wsUrl);
await new Promise(r => ws.addEventListener('open', r, { once: true }));
let nextId = 1;
const waiting = new Map();
let lastLayers = null;
ws.addEventListener('message', e => {
  const m = JSON.parse(e.data);
  if (m.method === 'LayerTree.layerTreeDidChange' && m.params.layers) lastLayers = m.params.layers;
  if (m.id && waiting.has(m.id)) { const { ok, bad } = waiting.get(m.id); waiting.delete(m.id); m.error ? bad(new Error(m.error.message)) : ok(m.result); }
});
const send = (method, params = {}, sessionId) => new Promise((ok, bad) => {
  const id = nextId++;
  waiting.set(id, { ok, bad });
  ws.send(JSON.stringify({ id, method, params, sessionId }));
});
const sleep = ms => new Promise(r => setTimeout(r, ms));

/** Manda una orden al Avivo como si fuera el Operador (WebSocket role=operador). */
async function command(cmd) {
  const s = new WebSocket(`ws://localhost:${PORT}/ws?role=operador`);
  await new Promise((ok, bad) => { s.addEventListener('open', ok, { once: true }); s.addEventListener('error', bad, { once: true }); });
  s.send(JSON.stringify({ type: 'cmd', cmd }));
  await sleep(300);
  s.close();
}

async function measure(path) {
  const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
  const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
  const S = (m, p) => send(m, p, sessionId);
  await S('Page.enable'); await S('Performance.enable');
  await S('Emulation.setDeviceMetricsOverride', { width: 1600, height: 900, deviceScaleFactor: 1, mobile: false });
  const t0 = Date.now();
  await S('Page.navigate', { url: BASE + path });
  // Hasta que la página esté lista (o 15 s).
  for (let i = 0; i < 60; i++) {
    const r = await S('Runtime.evaluate', { expression: 'document.readyState', returnByValue: true });
    if (r.result.value === 'complete') break;
    await sleep(250);
  }
  const loadMs = Date.now() - t0;
  if (INJECT) await S('Runtime.evaluate', { expression: `document.head.insertAdjacentHTML('beforeend', ${JSON.stringify(`<style>${INJECT}</style>`)})` });
  await sleep(3000); // que arranque todo
  await S('Runtime.evaluate', { expression: `window.__lt=[];new PerformanceObserver(l=>l.getEntries().forEach(e=>__lt.push(e.duration))).observe({type:'longtask'});
    window.__fr=0;(function f(){__fr++;requestAnimationFrame(f)})();` });
  const procCpu = async () => { const r = await send('SystemInfo.getProcessInfo'); const o = {}; for (const p of r.processInfo) o[p.type] = (o[p.type] ?? 0) + p.cpuTime; return o; };
  const p0 = await procCpu();
  const m0 = Object.fromEntries((await S('Performance.getMetrics')).metrics.map(x => [x.name, x.value]));
  await sleep(SECS * 1000);
  const m1 = Object.fromEntries((await S('Performance.getMetrics')).metrics.map(x => [x.name, x.value]));
  const p1 = await procCpu();
  const pc = k => +(100 * ((p1[k] ?? 0) - (p0[k] ?? 0)) / SECS).toFixed(1);
  const r = await S('Runtime.evaluate', { expression: 'JSON.stringify({lt:__lt,fr:__fr,dom:document.getElementsByTagName("*").length,cv:document.querySelectorAll("canvas").length,cvs:[...document.querySelectorAll("canvas")].map(c=>c.width+"x"+c.height+"@"+Math.round(c.getBoundingClientRect().width)).join(" "),vid:document.querySelectorAll("video").length})', returnByValue: true });
  const p = JSON.parse(r.result.value);
  let layerInfo = '';
  if (LAYERS) {
    lastLayers = null; await S('DOM.enable'); await S('LayerTree.enable'); await sleep(1500);
    const L = lastLayers ?? [];
    const big = [...L].sort((a, b) => b.width * b.height - a.width * a.height).slice(0, 12);
    const why = [];
    for (const l of big) { try { const r = await S('LayerTree.compositingReasons', { layerId: l.layerId }); why.push(`${l.width}x${l.height}:${(r.compositingReasonIds ?? r.compositingReasons ?? []).join('+')}`); } catch { why.push(`${l.width}x${l.height}`); } }
    layerInfo = `capas ${L.length} | ${why.join(' | ')}`;
  }
  await send('Target.closeTarget', { targetId });
  const d = k => (m1[k] ?? 0) - (m0[k] ?? 0);
  // fps del bucle de prueba: mide si la página deja dibujar (no los cuadros del fondo, que van a su ritmo).
  return {
    page: path, loadMs,
    cpu: +(100 * d('TaskDuration') / SECS).toFixed(1),       // % de un núcleo en el hilo principal
    script: +(100 * d('ScriptDuration') / SECS).toFixed(1),
    layout: +(100 * (d('LayoutDuration') + d('RecalcStyleDuration')) / SECS).toFixed(1),
    renderer: pc('renderer'), gpu: pc('GPU'), // % de un núcleo de cada proceso entero (no solo el hilo principal)
    fps: Math.round(p.fr / SECS),
    longTasks: p.lt.length, longMax: Math.round(Math.max(0, ...p.lt)),
    heapMB: +(m1.JSHeapUsedSize / 1e6).toFixed(1),
    layers: layerInfo, dom: p.dom, canvas: p.cv, canvasSizes: p.cvs, video: p.vid,
  };
}

const PAGES = ['/operador', '/proyector', '/escenario', '/obs', '/letras', '/remoto'].filter(p => !ONLY || ONLY.split(',').some(o => p.includes(o)));
const SCENES = [
  { name: 'vacío', setup: async () => { await command({ t: 'end', all: true }); await command({ t: 'background', bg: { type: 'color', value: '#000000' } }); } },
  { name: 'canción + fondo del Estudio', setup: async () => {
    await command({ t: 'background', bg: { type: 'generated', value: 'est:malla' } });
    await command({ t: 'show', item: { kind: 'song', title: 'Prueba', slides: [{ label: 'Estrofa 1', lines: ['Grandes coisas fez o Senhor', 'por nós, por nós,', 'e por isso estamos alegres'] }, { label: 'Coro', lines: ['Aleluia'] }] }, index: 0 });
  } },
  { name: 'canción + fondo clásico', setup: async () => { await command({ t: 'background', bg: { type: 'generated', value: 'sp-plasma' } }); } },
];

const rows = [];
try {
  for (const sc of SCENES.filter(x => !SCENE || x.name.includes(SCENE))) {
    await sc.setup();
    for (const p of PAGES) {
      const r = await measure(p);
      rows.push({ scene: sc.name, ...r });
      console.log(`${sc.name.padEnd(28)} ${p.padEnd(11)} cpu ${String(r.cpu).padStart(5)}%  proc ${String(r.renderer).padStart(5)}%  gpu ${String(r.gpu).padStart(5)}%  js ${String(r.script).padStart(5)}%  estilo ${String(r.layout).padStart(4)}%  fps ${String(r.fps).padStart(3)}  largas ${r.longTasks}(${r.longMax}ms)  heap ${r.heapMB}MB  dom ${r.dom}  canvas ${r.canvas} ${r.canvasSizes}  carga ${r.loadMs}ms${r.layers ? '\n    ' + r.layers : ''}`);
    }
  }
  await command({ t: 'end', all: true });
} finally {
  ws.close(); chrome.kill();
  await sleep(500);
  try { rmSync(profile, { recursive: true, force: true }); } catch { /* Chrome puede tardar en soltar la carpeta */ }
}
if (OUT) writeFileSync(OUT, JSON.stringify(rows, null, 2));
