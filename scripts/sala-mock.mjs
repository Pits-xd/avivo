// Sala de mentira para probar el anfitrión y el control sin el portal: node scripts/sala-mock.mjs [puerto=8787]
// Implementa lo justo de src/shared/sala.ts: crear sala, WebSocket host/remote, reenvío de pedidos, estado y peers.
//   curl -X POST localhost:8787/area/api/avivo/sala     -> { code, hostKey, vsKey }
//   Avivo escritorio: portal http://localhost:8787 + ese código y clave. Control: http://localhost:3000/sala?c=CODE&p=http://localhost:8787
import { createServer } from 'node:http';
import { randomBytes } from 'node:crypto';
import { WebSocketServer } from 'ws';

const PORT = +(process.argv[2] ?? 8787);
const rooms = new Map(); // code -> { hostKey, vsKey, host, remotes:Set, state }
const send = (ws, m) => ws.readyState === 1 && ws.send(JSON.stringify(m));
const peers = r => { const m = { type: 'peers', host: !!r.host, remotes: r.remotes.size }; [r.host, ...r.remotes].forEach(w => w && send(w, m)); };
const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };

const http = createServer((req, res) => {
  const u = new URL(req.url, 'http://x');
  if (req.method === 'OPTIONS') { res.writeHead(204, cors).end(); return; }
  if (req.method === 'POST' && u.pathname === '/area/api/avivo/sala') {
    const code = String(Math.floor(100000 + Math.random() * 900000));
    const room = { hostKey: randomBytes(12).toString('hex'), vsKey: randomBytes(12).toString('hex'), host: null, remotes: new Set(), state: null };
    rooms.set(code, room);
    res.writeHead(200, { 'content-type': 'application/json', ...cors }).end(JSON.stringify({ code, hostKey: room.hostKey, vsKey: room.vsKey }));
    return;
  }
  const m = u.pathname.match(/^\/area\/api\/avivo\/sala\/(\d{6})$/);
  if (req.method === 'DELETE' && m && rooms.has(m[1])) {
    const r = rooms.get(m[1]); [r.host, ...r.remotes].forEach(w => w?.close(1000, 'sala cerrada')); rooms.delete(m[1]);
    res.writeHead(200, cors).end('{}'); return;
  }
  res.writeHead(404, cors).end('{}');
});

const wss = new WebSocketServer({ noServer: true });
http.on('upgrade', (req, sock, head) => {
  const u = new URL(req.url, 'http://x');
  const m = u.pathname.match(/^\/area\/api\/avivo\/sala\/(\d{6})\/ws$/);
  const room = m && rooms.get(m[1]);
  const role = u.searchParams.get('role');
  if (!room || (role === 'host' && u.searchParams.get('key') !== room.hostKey) || (role !== 'host' && role !== 'remote')) { sock.write('HTTP/1.1 404 Not Found\r\n\r\n'); sock.destroy(); return; }
  wss.handleUpgrade(req, sock, head, ws => {
    if (role === 'host') { room.host?.close(4000, 'otro anfitrión'); room.host = ws; } else { room.remotes.add(ws); send(ws, { type: 'state', state: room.state }); }
    peers(room);
    ws.on('message', raw => {
      let msg; try { msg = JSON.parse(String(raw)); } catch { return; }
      if (msg.type === 'ping') return send(ws, { type: 'pong' });
      if (role === 'host' && msg.type === 'state') { room.state = msg.state; room.remotes.forEach(r => send(r, { type: 'state', state: msg.state })); }
      if (role === 'remote' && msg.type === 'req') room.host ? send(room.host, { type: 'req', req: msg.req, from: 'remote' }) : send(ws, { type: 'error', error: 'El anfitrión no está conectado' });
    });
    ws.on('close', () => { if (room.host === ws) room.host = null; room.remotes.delete(ws); peers(room); });
  });
});
http.listen(PORT, () => console.log(`sala-mock en http://localhost:${PORT}`));

// --demo: sala 123456 con un anfitrión de mentira (catálogos de ejemplo y respuesta a los pedidos) para ver el control sin Avivo.
//   node scripts/sala-mock.mjs 8787 --demo  →  http://localhost:3000/sala?c=123456&p=http://localhost:8787
if (process.argv.includes('--demo')) {
  const titles = ['Santo, Santo, Santo', 'Grande é o Senhor', 'Ágape', 'Bendito seja o Senhor', 'Cristo vive', 'Deus de Promessas', 'Eu me rendo', 'Faz um milagre em mim', 'Tua graça me basta', 'Quão grande é o meu Deus'];
  const songs = Array.from({ length: 120 }, (_, i) => ({ id: `s${i}`, title: i < titles.length ? titles[i] : `Música de exemplo ${i}`, ...(i % 3 ? { author: 'Autor ' + (i % 7) } : {}) }));
  const lyric = t => ['Refrão', 'Verso 1', 'Verso 2', 'Ponte'].map(label => ({ label, text: `${t}\n${label} · linha de exemplo\nsegunda linha (${label.toLowerCase()})` }));
  const room = { hostKey: 'demo', vsKey: 'demo', host: null, remotes: new Set(), state: null };
  const st = {
    title: null, kind: null, index: 0, slides: [], mode: 'normal', rev: 1,
    playlist: [{ id: 'e1', title: 'Santo, Santo, Santo', kind: 'song' }, { id: 'e2', title: 'João 3', kind: 'bible' }, { id: 'e3', title: 'Aviso: Retiro', kind: 'text' }],
    songs, themes: [{ id: 't1', name: 'Dourado clássico' }, { id: 't2', name: 'Azul noite' }, { id: 't3', name: 'Texto grande' }],
    media: [{ name: 'Fundo azul.jpg', type: 'image' }, { name: 'Boas-vindas.mp4', type: 'video' }, { name: 'Retiro 2026.png', type: 'image' }],
    backgrounds: [{ id: 'aurora', name: 'Aurora' }, { id: 'ondas', name: 'Ondas' }], announcements: [{ title: 'Retiro de jovens' }, { title: 'Oferta' }], announcing: false, themeId: null,
  };
  const push = () => { st.rev++; room.state = { ...st }; room.remotes.forEach(r => send(r, { type: 'state', state: room.state })); };
  room.host = { readyState: 1, close() {}, send(raw) {
    const { req } = JSON.parse(raw);
    if (!req) return;
    const live = (title, kind, slides, index = 0) => { Object.assign(st, { title, kind, slides, index }); push(); };
    if (req.t === 'cmd') {
      const c = req.cmd;
      if (c.t === 'next') st.index = Math.min(st.slides.length - 1, st.index + 1);
      if (c.t === 'prev') st.index = Math.max(0, st.index - 1);
      if (c.t === 'goto') st.index = c.index;
      if (c.t === 'mode') st.mode = c.mode;
      push();
    } else if (req.t === 'song') { const s = songs.find(x => x.id === req.query) ?? songs[0]; live(s.title, 'song', lyric(s.title)); }
    else if (req.t === 'entry') { const e = st.playlist.find(x => x.id === req.id); live(e.title, e.kind, lyric(e.title)); }
    else if (req.t === 'verse') live('João 3', 'bible', Array.from({ length: 8 }, (_, i) => ({ label: `3:${i + 1}`, text: [ 'Havia entre os fariseus um homem chamado Nicodemos', 'Este foi ter de noite com Jesus', 'Jesus respondeu: quem não nascer de novo', 'Disse-lhe Nicodemos: como pode um homem nascer', 'Jesus respondeu: quem não nascer da água e do Espírito', 'O que é nascido da carne é carne', 'Não te maravilhes de te ter dito', 'O vento sopra onde quer' ].map((x, j) => `${j + 1} ${x}`)[i] })), 2);
    else if (req.t === 'theme') { st.themeId = req.id; push(); }
    else if (req.t === 'media') live(req.name.replace(/\.[^.]+$/, ''), req.name.endsWith('mp4') ? 'video' : 'image', [{ label: req.name, text: '' }]);
    else if (req.t === 'announcements') { st.announcing = req.action === 'start'; push(); }
    else if (req.t === 'text') live(req.title, 'text', req.text.split(/\n\s*\n/).map((t, i) => ({ label: `Texto ${i + 1}`, text: t })));
    console.log('[demo-host] req', JSON.stringify(req));
  } };
  rooms.set('123456', room);
  push();
  console.log('demo: sala 123456 lista');
}
