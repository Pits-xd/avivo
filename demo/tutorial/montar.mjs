// Arma el proyecto HyperFrames de un capítulo del tutorial con el estilo "ritmo":
// base tranquila (la grabación real con zoom suave, recuadros y frases cortas) y momentos fuertes en motion.
// Uso: node demo/tutorial/montar.mjs 05[,06]      → demo/tutorial/cap/05/ (index.html + compositions/cap.html + assets/)
// Lee la ficha demo/tutorial/capitulos/NN.mjs (meta: boxes, captions, heroes, pips, shots) y las tomas de tomas/.
// Todos los tiempos de la ficha están en segundos de la voz; aquí se les suma V (la voz empieza en 1,6 s).
import { mkdirSync, writeFileSync, copyFileSync, existsSync, readFileSync, rmSync } from 'node:fs';
import { resolve, join, basename } from 'node:path';
import { pathToFileURL } from 'node:url';
import { execFileSync } from 'node:child_process';

const ROOT = resolve('demo/tutorial');
const V = 1.6;
const NOMES = {
  '01': 'Abertura', '02': 'Instalar e configurar', '03': 'A tela do operador', '04': 'Músicas', '05': 'Editor de músicas',
  '06': 'Projetar', '07': 'Bíblia', '08': 'Voz', '09': 'Temas', '10': 'Estilos animados', '11': 'Estúdio de fundos',
  '12': 'Mídias', '13': 'O culto', '14': 'Rótulos', '15': 'Telão e palco', '16': 'Links e conexões', '17': 'NDI',
  '18': 'OBS e Avivo Connect', '19': 'Sala', '20': 'Cópia de segurança', '21': 'Encerramento',
};
const SFX = { whoosh: 1.04, 'whoosh-grave': 1.41, pop: 0.52, clique: 0.52, golpe: 2.04, subida: 2.04, brilho: 1.23 };
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const r2 = n => Math.round(n * 100) / 100;
const dur = f => Number(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', f]).toString().trim());

async function montar(id) {
  const cap = (await import(pathToFileURL(join(ROOT, 'capitulos', `${id}.mjs`)).href + `?t=${Date.now()}`)).default;
  const meta = cap.meta ?? {};
  const dir = join(ROOT, 'cap', id);
  rmSync(join(dir, 'compositions'), { recursive: true, force: true });
  mkdirSync(join(dir, 'assets'), { recursive: true }); mkdirSync(join(dir, 'compositions'), { recursive: true });
  for (const f of ['package.json', 'hyperframes.json']) copyFileSync(join(ROOT, 'motion', f), join(dir, f));
  writeFileSync(join(dir, 'meta.json'), JSON.stringify({ id: `cap${id}`, name: `cap${id}`, createdAt: '2026-12-08T18:00:00.000Z' }));
  const cp = (from, to) => { if (existsSync(from)) { copyFileSync(from, join(dir, 'assets', to)); return true; } return false; };
  for (const s of Object.keys(SFX)) cp(join(ROOT, 'sonido', `${s}.mp3`), `${s}.mp3`);
  cp(join(ROOT, 'sonido', 'musica-previa.mp3'), 'musica.mp3');
  cp(join(ROOT, 'motion', 'assets', 'avivo-mark.svg'), 'avivo-mark.svg');
  if (!cp(join(ROOT, 'voz-clara', `${id}.mp3`), 'voz.mp3')) throw new Error('falta voz-clara/' + id);
  const hasOp = !meta.motionOnly && cp(join(ROOT, 'tomas', `${id}-operador.mp4`), 'op.mp4');
  const outs = {};
  // Salidas grabadas: proyector → telao; escenario/palco → palco.
  for (const o of new Set(['telao', 'palco', ...(cap.outputs ?? []).map(x => (x === 'proyector' ? 'telao' : x))])) {
    const name = o === 'escenario' ? 'palco' : o;
    if (!outs[name] && cp(join(ROOT, 'tomas', `${id}-${o}.mp4`), `${name}.mp4`)) outs[name] = true;
  }
  for (const s of meta.shots ?? []) cp(resolve(s.src), basename(s.src));
  for (const h of meta.heroes ?? []) for (const f of [h.src, ...(h.assets ?? [])]) if (f) cp(resolve(f), basename(f));

  const vd = dur(join(dir, 'assets', 'voz.mp3'));
  const T = r2(V + vd + 1.4);
  const marks = hasOp && existsSync(join(ROOT, 'tomas', `${id}-operador.marks.json`))
    ? JSON.parse(readFileSync(join(ROOT, 'tomas', `${id}-operador.marks.json`), 'utf8')) : { firstFrame: 0, marks: [] };
  const opDur = hasOp ? dur(join(dir, 'assets', 'op.mp4')) : 0;
  const rectOf = key => { for (const m of marks.marks) if (m.rects?.[key]) return m.rects[key]; return null; };
  const at = t => r2(V + t);
  const fx = []; // [t, nombre, volumen]
  const html = []; const js = [];
  const nome = meta.title ?? NOMES[id] ?? '';
  const heroes = (meta.heroes ?? []).filter(h => h.kind !== 'title');
  const inHero = t => heroes.some(h => t >= at(h.t0) - 0.05 && t <= at(h.t1) + 0.05);

  const customCss = [];
  // ── BASE ──
  if (!hasOp && !(meta.shots ?? []).length) html.push(bg());
  html.push(`<div id="cam">`);
  if (hasOp) html.push(`<video id="opv" class="clip" src="assets/op.mp4" muted data-start="${r2(V + marks.firstFrame)}" data-duration="${r2(Math.min(opDur, T - V))}"></video>`);
  (meta.shots ?? []).forEach((s, i) => html.push(`<img id="sh${i}" class="clip shot" src="assets/${basename(s.src)}" data-start="${at(s.t0)}" data-duration="${r2(s.t1 - s.t0)}">`));
  const boxes = [];
  (meta.boxes ?? []).forEach((b, i) => {
    const r = b.rect ?? rectOf(b.key);
    if (!r || r.w < 2) { console.log(`  ${id}: recuadro sin medida: ${b.key}`); return; }
    const pad = 6; const x = r.x - pad, y = r.y - pad, w = r.w + pad * 2, h = r.h + pad * 2;
    const tw = Math.max(String(b.label).length, String(b.small ?? '').length * 0.8) * 12 + 40;
    let tx = x + w + 16, ty = y + h / 2 - 24;
    if (tx + tw > 1900) tx = x - tw - 16;
    if (tx < 10) { tx = Math.min(Math.max(10, x), 1900 - tw); ty = y + h + 12 > 1000 ? y - 70 : y + h + 12; }
    ty = Math.min(Math.max(10, ty), 1010);
    const t0 = at(b.t0), d = r2(Math.max(0.8, b.t1 - b.t0));
    html.push(`<div id="bx${i}" class="box clip" style="left:${r2(x)}px;top:${r2(y)}px;width:${r2(w)}px;height:${r2(h)}px" data-start="${t0}" data-duration="${d}"></div>`);
    html.push(`<div id="tg${i}" class="tagx clip" style="left:${r2(tx)}px;top:${r2(ty)}px" data-start="${t0}" data-duration="${d}">${esc(b.label)}${b.small ? `<small>${esc(b.small)}</small>` : ''}</div>`);
    js.push(`tl.fromTo('#bx${i}',{scale:1.25,opacity:0},{scale:1,opacity:1,duration:.3,ease:'back.out(2)'},${t0});`);
    js.push(`tl.fromTo('#tg${i}',{x:-14,opacity:0},{x:0,opacity:1,duration:.3,ease:'power3.out'},${r2(t0 + 0.15)});`);
    if (!inHero(t0)) fx.push([t0, 'pop', 0.16]);
    boxes.push({ x, y, w, h, t0, t1: r2(t0 + d), zoom: b.zoom ?? (w < 700 && h < 420) });
  });
  html.push(`</div>`);
  html.push(`<div id="chipw" class="clip" data-start="${at(0.2)}" data-duration="${r2(T - at(0.2) - 0.6)}"><div id="chip"><i>${id}</i>${esc(nome)}</div></div>`);
  js.push(`tl.fromTo('#chip',{opacity:0,y:-10},{opacity:1,y:0,duration:.4},${at(0.3)});`);

  // Cámara: empuje lento, y zoom a cada recuadro chico.
  js.push(`tl.set('#cam',{x:0,y:0,scale:1},0);`);
  let camT = at(0.2), last = { x: 0, y: 0, s: 1 };
  const camTo = (t, x, y, s, d = 0.9) => { js.push(`tl.to('#cam',{x:${r2(x)},y:${r2(y)},scale:${s},duration:${d},ease:'power2.inOut'},${r2(t)});`); last = { x, y, s }; };
  js.push(`tl.to('#cam',{scale:1.04,x:-38,y:-20,duration:${r2(Math.max(2, (boxes[0]?.t0 ?? T) - camT - 1))},ease:'sine.inOut'},${camT});`);
  boxes.forEach((b, i) => {
    if (!b.zoom) return;
    const s = 1.35, cx = b.x + b.w / 2, cy = b.y + b.h / 2;
    const x = Math.min(0, Math.max(1920 - 1920 * s, 960 - s * cx)), y = Math.min(0, Math.max(1080 - 1080 * s, 540 - s * cy));
    camTo(Math.max(b.t0 - 0.5, 0), x, y, s, 0.8);
    const next = boxes.slice(i + 1).find(n => n.zoom);
    if (!next || next.t0 - b.t1 > 1.2) camTo(b.t1, 0, 0, 1, 0.9);
  });

  // Frases cortas abajo.
  (meta.captions ?? []).forEach((c, i) => {
    const t0 = at(c.t0), d = r2(Math.max(1, c.t1 - c.t0));
    html.push(`<div id="c${i}w" class="clip" data-start="${t0}" data-duration="${d}"><div id="c${i}" class="cap"><span>${c.html}</span></div></div>`);
    js.push(`tl.fromTo('#c${i} span',{y:30,opacity:0},{y:0,opacity:1,duration:.35,ease:'power3.out'},${r2(t0 + 0.05)});`);
    if (!inHero(t0)) fx.push([t0, 'pop', 0.13]);
  });
  // Ventanita con la salida (telão / palco).
  (meta.pips ?? []).forEach((p, i) => {
    const o = p.output ?? 'telao'; if (!outs[o]) return;
    const t0 = at(p.t0), d = r2(p.t1 - p.t0);
    html.push(`<div id="pip${i}" class="pip"><video id="pipv${i}" class="clip" src="assets/${o}.mp4" muted data-start="${t0}" data-duration="${d}" data-media-start="${r2(Math.max(0, p.t0))}"></video><div class="pipl">${o === 'palco' ? 'PALCO' : 'TELÃO'}</div></div>`);
    js.push(`tl.fromTo('#pip${i}',{opacity:0,scale:.85,y:40},{opacity:1,scale:1,y:0,duration:.45,ease:'back.out(1.6)'},${r2(t0 + 0.05)});`);
    js.push(`tl.to('#pip${i}',{opacity:0,y:40,duration:.3},${r2(t0 + d - 0.35)});`);
    fx.push([t0, 'pop', 0.18]);
  });

  // ── MOMENTO 0: título ──
  const tEnd = meta.titleEnd ?? 1.9;
  if (!meta.noTitle) {
  html.push(`<div id="h0" class="clip" data-start="0" data-duration="${tEnd}"><div class="hin" id="h0i">${bg()}<div id="h0t">
<span class="mask"><span id="h0k">Capítulo</span></span><span class="mask"><span id="h0n">${id}</span></span><span class="mask"><span id="h0m">${esc(nome)}</span></span></div></div></div>`);
  js.push(`tl.fromTo('#h0k',{yPercent:110},{yPercent:0,duration:.45,ease:'expo.out'},.05);`);
  js.push(`tl.fromTo('#h0n',{yPercent:105},{yPercent:0,duration:.55,ease:'expo.out'},.12);`);
  js.push(`tl.fromTo('#h0m',{yPercent:105},{yPercent:0,duration:.55,ease:'expo.out'},.24);`);
  js.push(`tl.to('#h0i',{yPercent:-100,duration:.4,ease:'power3.in'},${r2(tEnd - 0.45)});`);
  fx.push([0.02, 'whoosh', 0.45], [r2(tEnd - 0.5), 'whoosh', 0.45]);
  }

  // ── MOMENTOS FUERTES ──
  const entradas = ['circle', 'wipeL', 'circle', 'wipeU'];
  heroes.forEach((h, n) => {
    const k = `h${n + 1}`, t0 = at(h.t0), t1 = at(h.t1), d = r2(t1 - t0);
    const ent = h.enter ?? entradas[n % entradas.length];
    const cx = h.cx ?? 960, cy = h.cy ?? 540;
    const startClip = { circle: `circle(0% at ${cx}px ${cy}px)`, wipeL: 'inset(0 0 0 100%)', wipeU: 'inset(100% 0 0 0)' }[ent];
    const endClip = { circle: `circle(150% at ${cx}px ${cy}px)`, wipeL: 'inset(0 0 0 0%)', wipeU: 'inset(0% 0 0 0)' }[ent];
    const body = [];
    if (h.kind === 'keys') {
      const keys = h.keys ?? []; const wOf = s => (s.length > 1 ? Math.max(220, s.length * 52 + 80) : 150);
      const all = [...keys, ...(h.enterLabel ? [h.enterLabel] : [])];
      const total = all.reduce((a, s, i) => a + wOf(s) + (i ? 24 : 0), 0);
      let x = 960 - total / 2;
      if (hasOp) body.push(`<div class="kst"><div class="ksc" id="${k}sc"><video id="${k}v" class="clip" src="assets/op.mp4" muted data-start="${t0}" data-duration="${d}" data-media-start="${r2(Math.max(0, h.t0))}"></video><div class="kdim" id="${k}dim"></div></div></div>`);
      body.push(`<div class="klab" id="${k}lab">${esc(h.label ?? 'Use o teclado')}</div>`);
      const times = h.times ?? all.map((_, i) => h.t0 + 0.7 + i * 0.35);
      all.forEach((s, i) => {
        const isE = h.enterLabel && i === all.length - 1;
        body.push(`<div id="${k}k${i}" class="key${isE ? ' enter' : ''}" style="left:${r2(x)}px;width:${wOf(s)}px">${esc(s)}</div>`);
        const kt = at(times[i] ?? times.at(-1));
        js.push(`tl.fromTo('#${k}k${i}',{y:-120,scale:.4,opacity:0,rotation:-8},{y:0,scale:1,opacity:1,rotation:0,duration:.26,ease:'back.out(2.6)'},${r2(kt - 0.28)});`);
        js.push(`tl.to('#${k}k${i}',{y:12,duration:.07,ease:'power2.out'},${kt});`);
        js.push(`tl.to('#${k}k${i}',{y:0,duration:.18,ease:'back.out(3)'},${r2(kt + 0.08)});`);
        fx.push([kt, isE ? 'golpe' : 'clique', isE ? 0.45 : 0.42]);
        if (isE) { body.push(`<div class="krip" id="${k}rip" style="left:${r2(x + wOf(s) / 2 - 150)}px"></div>`); js.push(`tl.fromTo('#${k}rip',{scale:.5,opacity:1},{scale:2.4,opacity:0,duration:.6,ease:'expo.out',immediateRender:false},${kt});`); }
        x += wOf(s) + 24;
      });
      if (hasOp) {
        js.push(`tl.fromTo('#${k}sc',{y:0,scale:1,rotationX:0,borderRadius:0,transformOrigin:'50% 50%'},{y:360,scale:.62,rotationX:38,borderRadius:28,duration:.75,ease:'power3.inOut'},${r2(t0 + 0.05)});`);
        js.push(`tl.to('#${k}dim',{opacity:.55,duration:.5},${r2(t0 + 0.2)});`);
      }
      js.push(`tl.fromTo('#${k}lab',{yPercent:80,opacity:0},{yPercent:0,opacity:1,duration:.4,ease:'expo.out'},${r2(t0 + 0.3)});`);
    } else if (h.kind === 'lift' && hasOp) {
      const b = (meta.boxes ?? []).find(x => x.key === h.box); const r = h.rect ?? (b?.rect ?? rectOf(h.box));
      if (!r) { console.log(`  ${id}: lift sin recuadro ${h.box}`); return; }
      const s = r2(Math.max(1, Math.min(1.5, 1000 / r.w, 760 / r.h)));
      const ccx = r.x + r.w / 2, ccy = r.y + r.h / 2, tx = 620 - s * ccx, ty = 540 - s * ccy;
      const L = s * r.x + tx, Tp = s * r.y + ty;
      body.push(`<div class="zc" id="${k}cam"><video id="${k}v" class="clip" src="assets/op.mp4" muted data-start="${t0}" data-duration="${d}" data-media-start="${r2(Math.max(0, h.t0))}"></video></div><div class="zdim" id="${k}dim"></div>`);
      body.push(`<div class="zlift" id="${k}lift" style="left:${r2(L)}px;top:${r2(Tp)}px;width:${r2(s * r.w)}px;height:${r2(s * r.h)}px"><video id="${k}v2" class="clip" src="assets/op.mp4" muted data-start="${t0}" data-duration="${d}" data-media-start="${r2(Math.max(0, h.t0))}" style="left:${r2(tx - L)}px;top:${r2(ty - Tp)}px;width:${r2(1920 * s)}px;height:${r2(1080 * s)}px"></video></div>`);
      const chips = h.chips ?? []; const y0 = 540 - (chips.length * 140) / 2;
      const cols = ['#ffffff', '#6fb4ff', '#ffc94a', '#9be7b4'];
      chips.forEach((c, i) => {
        body.push(`<div class="ref" id="${k}c${i}" style="left:1180px;top:${r2(y0 + i * 140)}px;background:${cols[i % 4]}">${c.label ? `<small>${esc(c.label)}</small>` : ''}${esc(c.value ?? c.text ?? '')}</div>`);
        js.push(`tl.fromTo('#${k}c${i}',{x:120,opacity:0,rotation:6},{x:0,opacity:1,rotation:0,duration:.4,ease:'back.out(2.4)'},${r2(at(c.t ?? h.t0 + 0.9 + i * 0.6) - 0.05)});`);
        fx.push([at(c.t ?? h.t0 + 0.9 + i * 0.6), 'pop', 0.3]);
      });
      js.push(`tl.fromTo('#${k}cam',{x:0,y:0,scale:1},{x:${r2(tx)},y:${r2(ty)},scale:${s},duration:.6,ease:'power3.inOut'},${t0});`);
      js.push(`tl.to('#${k}dim',{opacity:.62,duration:.3},${r2(t0 + 0.55)});`);
      js.push(`tl.set('#${k}lift',{opacity:1},${r2(t0 + 0.6)});`);
      js.push(`tl.to('#${k}lift',{scale:1.08,y:-20,rotation:-1.5,duration:.45,ease:'back.out(2)'},${r2(t0 + 0.62)});`);
      js.push(`tl.to('#${k}lift',{y:-30,rotation:-.8,duration:${r2(Math.max(0.5, d - 1.2))},ease:'sine.inOut'},${r2(t0 + 1.1)});`);
    } else if (h.kind === 'split') {
      const want = ({ proyector: 'telao', escenario: 'palco' })[h.output] ?? h.output ?? 'telao';
      const o = outs[want] ? want : Object.keys(outs)[0];
      const w1 = hasOp ? `<video id="${k}v1" class="clip" src="assets/op.mp4" muted data-start="${t0}" data-duration="${d}" data-media-start="${r2(Math.max(0, h.t0))}"></video>` : '';
      const w2 = o ? `<video id="${k}v2" class="clip" src="assets/${o}.mp4" muted data-start="${t0}" data-duration="${d}" data-media-start="${r2(Math.max(0, h.t0))}"></video>` : '';
      body.push(`<div class="sst"><div class="win" id="${k}w1" style="left:120px">${w1}<div class="wtag" style="background:#2f7fe0">OPERADOR</div></div><div class="win" id="${k}w2" style="left:1000px">${w2}<div class="wtag" style="background:#b8221d">${o === 'palco' ? 'PALCO' : 'TELÃO'}</div><div class="live"><i></i>AO VIVO</div></div></div>`);
      body.push(`<svg class="spath" viewBox="0 0 1920 1080"><path id="${k}arc" d="M 560 500 C 820 300, 1100 300, 1360 500" fill="none" stroke="#ffc94a" stroke-width="6" stroke-linecap="round" stroke-dasharray="14 16"/></svg><div class="sdot" id="${k}dot"></div>`);
      body.push(`<div class="send" id="${k}end">${wordsHtml(h.text ?? 'Do operador direto pro telão')}</div>`);
      const dt = at(h.dot ?? h.t0 + 0.9);
      js.push(`tl.fromTo('#${k}w1',{rotationY:40,x:-300,opacity:0},{rotationY:16,x:0,opacity:1,duration:.7,ease:'expo.out'},${r2(t0 + 0.1)});`);
      js.push(`tl.fromTo('#${k}w2',{rotationY:-40,x:300,opacity:0},{rotationY:-16,x:0,opacity:1,duration:.7,ease:'expo.out'},${r2(t0 + 0.2)});`);
      js.push(`tl.fromTo('#${k}arc',{strokeDashoffset:300,opacity:0},{strokeDashoffset:0,opacity:1,duration:.5,ease:'none'},${r2(t0 + 0.3)});`);
      js.push(`tl.fromTo('#${k}dot',{x:560,y:500,opacity:0},{opacity:1,duration:.1},${r2(dt - 0.1)});`);
      js.push(`tl.to('#${k}dot',{keyframes:[{x:760,y:375,duration:.14},{x:960,y:345,duration:.14},{x:1160,y:375,duration:.14},{x:1360,y:500,duration:.14}],ease:'none'},${dt});`);
      js.push(`tl.to('#${k}dot',{scale:3,opacity:0,duration:.35,ease:'expo.out'},${r2(dt + 0.56)});`);
      js.push(`tl.to('#${k}w2',{scale:1.06,duration:.15,ease:'power2.out'},${r2(dt + 0.56)});`);
      js.push(`tl.to('#${k}w2',{scale:1,duration:.4,ease:'back.out(3)'},${r2(dt + 0.71)});`);
      js.push(`tl.fromTo('#${k}end span',{yPercent:110,opacity:0},{yPercent:0,opacity:1,duration:.4,ease:'expo.out',stagger:.08},${r2(dt + 0.6)});`);
      fx.push([r2(dt + 0.56), 'brilho', 0.4]);
    } else if (h.kind === 'statement') {
      body.push(`<div class="ring" id="${k}ring"></div><div class="stx" id="${k}tx">`);
      (h.lines ?? []).forEach((l, i) => body.push(`<div class="sta" id="${k}l${i}">${wordsHtml(l)}</div>`));
      if (h.big) body.push(`<div class="stb" id="${k}big">${esc(h.big)}</div>`);
      body.push(`</div><div class="badges">${(h.badges ?? []).map((b, i) => `<div class="badge" id="${k}g${i}" style="background:${['#ffffff', '#6fb4ff', '#ffc94a', '#9be7b4'][i % 4]}">${esc(b.label)}</div>`).join('')}</div>`);
      js.push(`tl.fromTo('#${k}tx .sta span',{yPercent:110,opacity:0},{yPercent:0,opacity:1,duration:.38,ease:'expo.out',stagger:${h.stagger ?? 0.12}},${r2(t0 + 0.35)});`);
      if (h.big) {
        const bt = h.bigT != null ? at(h.bigT) : r2(t0 + 0.6 + (h.lines ?? []).join(' ').split(/\s+/).length * (h.stagger ?? 0.12));
        js.push(`tl.fromTo('#${k}big',{scale:2.6,opacity:0},{scale:1,opacity:1,duration:.25,ease:'steps(4)'},${bt});`);
        js.push(`tl.fromTo('#${k}ring',{scale:.3,opacity:1},{scale:1.6,opacity:0,duration:.9,ease:'expo.out',immediateRender:false},${r2(bt + 0.22)});`);
        js.push(`shake('#${k}tx',${r2(bt + 0.22)},.3,14);`);
        fx.push([r2(bt + 0.2), 'golpe', 0.45]);
      }
      (h.badges ?? []).forEach((b, i) => {
        const bt = at(b.t ?? h.t1 - 1.6 + i * 0.4);
        js.push(`tl.fromTo('#${k}g${i}',{scale:0,rotation:${i % 2 ? 10 : -10}},{scale:1,rotation:${i % 2 ? 2 : -2},duration:.4,ease:'back.out(3)'},${bt});`);
        fx.push([bt, 'pop', 0.3]);
      });
      js.push(`tl.to('#${k}tx',{scale:1.04,duration:${d},ease:'none'},${t0});`);
    } else if (h.kind === 'chips') {
      body.push(`<div class="ctit" id="${k}tit">${wordsHtml(h.title ?? '')}</div><div class="crow">${(h.chips ?? []).map((c, i) => `<div class="chipb" id="${k}c${i}" style="background:${['#ffffff', '#6fb4ff', '#ffc94a', '#9be7b4'][i % 4]}">${esc(c.label)}</div>`).join('')}</div>`);
      js.push(`tl.fromTo('#${k}tit span',{yPercent:110,opacity:0},{yPercent:0,opacity:1,duration:.4,ease:'expo.out',stagger:.08},${r2(t0 + 0.3)});`);
      (h.chips ?? []).forEach((c, i) => {
        const ct = at(c.t ?? h.t0 + 0.8 + i * 0.45);
        js.push(`tl.fromTo('#${k}c${i}',{scale:0,y:40,rotation:${i % 2 ? 8 : -8}},{scale:1,y:0,rotation:0,duration:.4,ease:'back.out(2.6)'},${ct});`);
        fx.push([ct, 'pop', 0.28]);
      });
    } else if (h.kind === 'image') {
      body.push(`<div class="ist"><div class="icard" id="${k}card"><img src="assets/${basename(h.src)}" alt=""></div></div>`);
      if (h.title) body.push(`<div class="ititle" id="${k}tit">${wordsHtml(h.title)}</div>`);
      (h.tags ?? []).forEach((g, i) => body.push(`<div class="itag" id="${k}g${i}" style="left:${g.x}px;top:${g.y}px">${esc(g.label)}</div>`));
      js.push(`tl.fromTo('#${k}card',{rotationY:-24,rotationX:8,scale:.8,opacity:0},{rotationY:-10,rotationX:4,scale:1,opacity:1,duration:.8,ease:'expo.out'},${r2(t0 + 0.1)});`);
      js.push(`tl.to('#${k}card',{rotationY:6,rotationX:2,duration:${r2(Math.max(1, d - 0.9))},ease:'sine.inOut'},${r2(t0 + 0.9)});`);
      if (h.title) js.push(`tl.fromTo('#${k}tit span',{yPercent:110,opacity:0},{yPercent:0,opacity:1,duration:.4,ease:'expo.out',stagger:.08},${r2(t0 + 0.4)});`);
      (h.tags ?? []).forEach((g, i) => {
        const gt = at(g.t ?? h.t0 + 1 + i * 0.6);
        js.push(`tl.fromTo('#${k}g${i}',{scale:0,opacity:0},{scale:1,opacity:1,duration:.35,ease:'back.out(2.6)'},${gt});`);
        fx.push([gt, 'pop', 0.26]);
      });
    } else if (h.kind === 'phone') {
      // La toma del celular (grabada al mismo tiempo de voz) dentro de un marco, con chips al lado.
      cp(join(ROOT, 'tomas', `${h.take}.mp4`), 'phone.mp4');
      body.push(`<div class="phst"><div class="phf" id="${k}ph"><video id="${k}v" class="clip" src="assets/phone.mp4" muted data-start="${t0}" data-duration="${d}" data-media-start="${r2(Math.max(0, h.t0))}"></video></div></div>`);
      if (h.title) body.push(`<div class="phtit" id="${k}tit">${wordsHtml(h.title)}</div>`);
      body.push(`<div class="phcol">${(h.chips ?? []).map((c, i) => `<div class="chipb" id="${k}c${i}" style="background:${['#ffffff', '#6fb4ff', '#ffc94a', '#9be7b4'][i % 4]}">${esc(c.label)}</div>`).join('')}</div>`);
      js.push(`tl.fromTo('#${k}ph',{y:200,rotation:-8,opacity:0},{y:0,rotation:-3,opacity:1,duration:.7,ease:'expo.out'},${r2(t0 + 0.1)});`);
      js.push(`tl.to('#${k}ph',{rotation:2,duration:${r2(Math.max(1, d - 0.8))},ease:'sine.inOut'},${r2(t0 + 0.8)});`);
      if (h.title) js.push(`tl.fromTo('#${k}tit span',{yPercent:110,opacity:0},{yPercent:0,opacity:1,duration:.4,ease:'expo.out',stagger:.08},${r2(t0 + 0.3)});`);
      (h.chips ?? []).forEach((c, i) => {
        const ct = at(c.t ?? h.t0 + 0.8 + i * 0.45);
        js.push(`tl.fromTo('#${k}c${i}',{scale:0,x:-40},{scale:1,x:0,duration:.4,ease:'back.out(2.6)'},${ct});`);
        fx.push([ct, 'pop', 0.26]);
      });
    } else if (h.kind === 'custom') {
      // Maqueta propia: h.html (marcado), h.js (líneas con AT(seg) = segundo de la voz), h.fx ([[seg, sonido, vol]]).
      const sub = s => String(s).replace(/AT\(([-\d.]+)\)/g, (_, x) => String(at(Number(x)))).replace(/\$K/g, k);
      body.push(sub(h.html ?? ''));
      (h.js ?? []).forEach(l => js.push(sub(l)));
      (h.fx ?? []).forEach(([t, s, v]) => fx.push([at(t), s, v]));
      if (h.css) customCss.push(sub(h.css));
    } else { console.log(`  ${id}: momento sin tipo conocido: ${h.kind}`); return; }
    // El contenedor no lleva data-start (los videos de adentro sí): se esconde con clip-path y opacidad.
    html.push(`<div id="${k}" class="hero" style="clip-path:${startClip}"><div class="hin" id="${k}i">${bg()}${body.join('')}</div></div>`);
    js.push(`tl.to('#${k}',{clipPath:'${endClip}',duration:${ent === 'circle' ? 0.6 : 0.5},ease:'power4.inOut'},${t0});`);
    js.push(`tl.to('#${k}i',{opacity:0,scale:1.04,duration:.3,ease:'power2.in'},${r2(t1 - 0.32)});`);
    js.push(`tl.set('#${k}',{opacity:0},${t1});`);
    fx.push([r2(t0 - 0.04), n % 2 ? 'whoosh' : 'whoosh-grave', 0.48], [r2(t1 - 0.34), 'whoosh', 0.36]);
  });

  // Fundido final hacia el siguiente capítulo.
  html.push(`<div id="fin"></div>`);
  js.push(`tl.fromTo('#fin',{opacity:0},{opacity:1,duration:.55,ease:'power1.in',immediateRender:false},${r2(T - 0.6)});`);

  const comp = `<template>
  <style>${CSS}${customCss.join('\n')}</style>
  <div id="root" data-composition-id="cap" data-width="1920" data-height="1080" data-layout-allow-overflow data-layout-allow-overlap>
${html.join('\n')}
  </div>
  <script>
    const tl = gsap.timeline({ paused: true });
    let seed = ${Number(id) * 7 + 3};
    const rnd = () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    const shake = (el, from, dur, amp) => { for (let t = from; t < from + dur; t += 1 / 24) tl.set(el, { x: (rnd() - 0.5) * 2 * amp, y: (rnd() - 0.5) * 2 * amp }, t); tl.set(el, { x: 0, y: 0 }, from + dur); };
    tl.fromTo('.b1', { x: 0, y: 0 }, { x: 300, y: 160, duration: ${T}, ease: 'sine.inOut' }, 0);
    tl.fromTo('.b2', { x: 0, y: 0 }, { x: -260, y: -200, duration: ${T}, ease: 'sine.inOut' }, 0);
    tl.fromTo('.b3', { scale: 1 }, { scale: 1.35, duration: ${T}, ease: 'sine.inOut' }, 0);
    ${js.join('\n    ')}
    window.__timelines['cap'] = tl;
  </script>
</template>
`;
  writeFileSync(join(dir, 'compositions', 'cap.html'), comp);

  // Música: alta en el título, baja bajo la voz, sube un poco en los momentos fuertes.
  const segs = [[0, at(0) + 0.1, 0.45]];
  heroes.forEach(h => segs.push([at(h.t0), at(h.t1), 0.17]));
  const pts = [{ t: 0, v: 0.45 }, { t: 1.5, v: 0.45 }, { t: 1.95, v: 0.075 }];
  heroes.map(h => [at(h.t0), at(h.t1)]).sort((a, b) => a[0] - b[0]).forEach(([a, b]) => {
    if (a - 0.2 > pts.at(-1).t) pts.push({ t: r2(a - 0.2), v: 0.075 });
    pts.push({ t: r2(Math.max(a, pts.at(-1).t + 0.01)), v: 0.17 }, { t: r2(b), v: 0.17 }, { t: r2(b + 0.35), v: 0.075 });
  });
  if (T - 1.6 > pts.at(-1).t) pts.push({ t: r2(T - 1.6), v: 0.075 });
  pts.push({ t: r2(T - 0.4), v: 0.3 });
  const auto = JSON.stringify({ version: 1, lanes: [{ target: 'volume', points: pts.filter((p, i, a) => !i || p.t > a[i - 1].t) }] });
  const mStart = r2((Number(id) * 17) % Math.max(1, 103 - T));
  fx.sort((a, b) => a[0] - b[0]);
  const audios = fx.filter(([t]) => t >= 0 && t < T - 0.3).map(([t, s, v], i) =>
    `      <audio id="fx${String(i).padStart(2, '0')}" class="clip" src="assets/${s}.mp3" data-start="${r2(t)}" data-duration="${r2(Math.min(SFX[s], T - t))}" data-volume="${v}" data-track-index="${7 + (i % 6)}" data-audio-group="sfx"></audio>`);
  const index = `<!doctype html>
<html lang="pt-BR">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=1920, height=1080" />
    <script src="https://cdn.jsdelivr.net/npm/gsap@3.15.0/dist/gsap.min.js"></script>
    <style>
      * { margin: 0; padding: 0; box-sizing: border-box; }
      html, body { margin: 0; width: 1920px; height: 1080px; overflow: hidden; background: #070b14; }
      #root { position: relative; width: 100%; height: 100%; font-family: 'Montserrat'; }
    </style>
  </head>
  <body>
    <div id="root" data-composition-id="main" data-start="0" data-duration="${T}" data-width="1920" data-height="1080">
      <div id="cap" data-composition-id="cap" data-composition-src="compositions/cap.html"
        data-start="0" data-duration="${T}" data-track-index="1" data-track-kind="graphics" data-width="1920" data-height="1080"></div>
      <audio id="voz" class="clip" src="assets/voz.mp3" data-start="${V}" data-duration="${r2(vd)}" data-track-index="5" data-audio-group="voiceover"></audio>
      <audio id="musica" class="clip" src="assets/musica.mp3" data-start="0" data-duration="${T}" data-media-start="${mStart}" data-fade-in="0.3" data-fade-out="0.8" data-track-index="6" data-audio-group="music"
        data-automation='${auto}'></audio>
${audios.join('\n')}
    </div>
    <script>
      window.__timelines["main"] = gsap.timeline({ paused: true });
    </script>
  </body>
</html>
`;
  writeFileSync(join(dir, 'index.html'), index);
  console.log(`${id}: ${T}s · ${heroes.length} momentos · ${boxes.length} recuadros · ${(meta.captions ?? []).length} frases · ${audios.length} efectos${hasOp ? '' : ' · sin toma'}`);
}

function bg() { return `<div class="bg"><div class="blob b1"></div><div class="blob b2"></div><div class="blob b3"></div></div>`; }
function wordsHtml(s) { return String(s).split(/\s+/).filter(Boolean).map(w => { const m = w.match(/^\*(.+)\*([,.;:!?]*)$/); return m ? `<span><b>${esc(m[1])}</b>${esc(m[2])}</span>` : `<span>${esc(w)}</span>`; }).join(' '); }

const CSS = `
    #root { position: absolute; inset: 0; overflow: hidden; background: #070b14; font-family: 'Montserrat'; color: #fff; }
    .blob { position: absolute; border-radius: 50%; }
    .bg { position: absolute; inset: 0; background: #070b14; overflow: hidden; }
    .b1 { left: -400px; top: -350px; width: 1400px; height: 1400px; background: radial-gradient(circle, rgba(47,127,224,.5) 0%, rgba(47,127,224,0) 65%); }
    .b2 { left: 900px; top: 250px; width: 1500px; height: 1500px; background: radial-gradient(circle, rgba(255,122,89,.22) 0%, rgba(255,122,89,0) 62%); }
    .b3 { left: 700px; top: -600px; width: 1100px; height: 1100px; background: radial-gradient(circle, rgba(111,180,255,.25) 0%, rgba(111,180,255,0) 65%); }
    #cam { position: absolute; left: 0; top: 0; width: 1920px; height: 1080px; transform-origin: 0 0; }
    #opv { position: absolute; inset: 0; width: 1920px; height: 1080px; }
    .shot { position: absolute; inset: 0; width: 1920px; height: 1080px; object-fit: contain; background: #070b14; }
    .box { position: absolute; border: 3px solid #6fb4ff; border-radius: 8px; box-shadow: 0 0 18px rgba(111,180,255,.7), 0 0 0 4000px rgba(5,10,20,.42); }
    .tagx { position: absolute; padding: 7px 14px; border-radius: 10px; background: #2f7fe0; color: #fff; font-size: 22px; font-weight: 700; white-space: nowrap; box-shadow: 0 8px 24px rgba(0,0,0,.45); }
    .tagx small { display: block; font-size: 16px; font-weight: 600; margin-top: 2px; }
    #chip { position: absolute; right: 48px; top: 70px; padding: 10px 20px; border-radius: 12px; background: rgba(10,14,22,.82); border: 1px solid rgba(111,180,255,.5); font-size: 28px; font-weight: 700; }
    #chip i { font-style: normal; color: #6fb4ff; margin-right: 10px; }
    .cap { position: absolute; left: 0; right: 0; bottom: 90px; text-align: center; }
    .cap span { display: inline-block; padding: 16px 30px; border-radius: 14px; background: rgba(10,14,22,.92); border: 2px solid #2f7fe0; font-size: 38px; font-weight: 700; }
    .cap b { color: #ffc94a; }
    .cap kbd { font-family: 'Montserrat'; font-size: 32px; font-weight: 800; background: #fff; color: #0a2a5c; border-radius: 8px; padding: 2px 12px; margin: 0 4px; }
    .pip { position: absolute; right: 48px; bottom: 48px; width: 640px; height: 360px; border-radius: 18px; overflow: hidden; border: 3px solid #2f7fe0; box-shadow: 0 24px 70px rgba(0,0,0,.7); opacity: 0; background: #000; }
    .pip video { position: absolute; inset: 0; width: 100%; height: 100%; }
    .pipl { position: absolute; left: 14px; top: 12px; padding: 4px 12px; border-radius: 8px; background: #b8221d; font-size: 26px; font-weight: 800; letter-spacing: .08em; }
    #h0 { position: absolute; inset: 0; }
    .hin { position: absolute; inset: 0; }
    #h0t { position: absolute; left: 150px; top: 330px; }
    .mask { overflow: hidden; display: block; }
    #h0k { display: block; font-size: 34px; font-weight: 700; letter-spacing: .3em; color: #6fb4ff; text-transform: uppercase; }
    #h0n { display: block; font-size: 260px; font-weight: 900; line-height: .9; letter-spacing: -0.06em; color: #2f7fe0; }
    #h0m { display: block; font-size: 140px; font-weight: 900; line-height: 1.05; letter-spacing: -0.04em; white-space: nowrap; }
    .hero { position: absolute; inset: 0; }
    .kst { position: absolute; inset: 0; perspective: 2400px; }
    .ksc { position: absolute; left: 0; top: 0; width: 1920px; height: 1080px; overflow: hidden; }
    .ksc video { position: absolute; inset: 0; width: 1920px; height: 1080px; }
    .kdim { position: absolute; inset: 0; background: #050a14; opacity: 0; }
    .klab { position: absolute; left: 0; right: 0; top: 200px; text-align: center; font-size: 52px; font-weight: 800; color: #cfe0f7; }
    .key { position: absolute; top: 330px; height: 150px; border-radius: 28px; background: linear-gradient(180deg, #ffffff 0%, #e3eaf5 100%);
      box-shadow: 0 16px 0 #8e9cb4, 0 30px 50px rgba(0,0,0,.5); color: #0a1f44; font-size: 72px; font-weight: 900; display: flex; align-items: center; justify-content: center; opacity: 0; }
    .key.enter { background: linear-gradient(180deg, #ffd96e 0%, #ffbf2e 100%); box-shadow: 0 16px 0 #b9831a, 0 30px 50px rgba(0,0,0,.5); font-size: 54px; }
    .krip { position: absolute; top: 255px; width: 300px; height: 300px; border-radius: 50%; border: 8px solid #ffc94a; opacity: 0; }
    .zc { position: absolute; left: 0; top: 0; width: 1920px; height: 1080px; transform-origin: 0 0; }
    .zc video { position: absolute; inset: 0; width: 1920px; height: 1080px; }
    .zdim { position: absolute; inset: 0; background: #050a14; opacity: 0; }
    .zlift { position: absolute; overflow: hidden; border-radius: 14px; opacity: 0; box-shadow: 0 40px 90px rgba(0,0,0,.7), 0 0 0 4px #ffc94a; }
    .zlift video { position: absolute; }
    .ref { position: absolute; padding: 16px 30px; border-radius: 18px; font-size: 50px; font-weight: 900; color: #0a1f44; box-shadow: 0 12px 0 rgba(0,0,0,.3); white-space: nowrap; opacity: 0; }
    .ref small { display: block; font-size: 26px; font-weight: 700; opacity: .75; margin-bottom: -4px; }
    .sst { position: absolute; inset: 0; perspective: 2200px; }
    .win { position: absolute; top: 270px; width: 800px; height: 450px; border-radius: 20px; overflow: hidden; background: #000; box-shadow: 0 50px 110px rgba(0,0,0,.65), 0 0 0 3px rgba(255,255,255,.15); opacity: 0; }
    .win video { position: absolute; inset: 0; width: 100%; height: 100%; }
    .wtag { position: absolute; left: 18px; top: 16px; padding: 6px 16px; border-radius: 10px; font-size: 30px; font-weight: 900; letter-spacing: .06em; }
    .live { position: absolute; right: 18px; top: 18px; display: flex; align-items: center; gap: 10px; padding: 6px 14px; border-radius: 10px; background: rgba(0,0,0,.6); font-size: 28px; font-weight: 800; }
    .live i { width: 16px; height: 16px; border-radius: 50%; background: #ff4d4d; display: inline-block; }
    .spath { position: absolute; left: 0; top: 0; width: 1920px; height: 1080px; overflow: visible; }
    .sdot { position: absolute; left: 0; top: 0; width: 34px; height: 34px; margin: -17px 0 0 -17px; border-radius: 50%; background: #ffc94a; box-shadow: 0 0 30px 10px rgba(255,201,74,.6); opacity: 0; }
    .send { position: absolute; left: 0; right: 0; top: 820px; text-align: center; font-size: 66px; font-weight: 900; letter-spacing: -0.03em; }
    .send span, .sta span, .ctit span, .ititle span { display: inline-block; }
    .send b, .sta b, .ctit b, .ititle b { color: #ffc94a; }
    .stx { position: absolute; left: 0; right: 0; top: 230px; text-align: center; }
    .sta { font-size: 92px; font-weight: 900; letter-spacing: -0.035em; line-height: 1.08; }
    .stb { margin-top: 10px; font-size: 200px; font-weight: 900; letter-spacing: -0.06em; line-height: 1; color: #ffc94a; opacity: 0; }
    .badges { position: absolute; left: 0; right: 0; top: 780px; display: flex; justify-content: center; gap: 28px; }
    .badge { padding: 16px 32px; border-radius: 999px; font-size: 40px; font-weight: 800; color: #0a1f44; box-shadow: 0 10px 0 rgba(0,0,0,.28); transform: scale(0); }
    .ring { position: absolute; left: 560px; top: 340px; width: 800px; height: 800px; border-radius: 50%; border: 10px solid #ffc94a; opacity: 0; }
    .ctit { position: absolute; left: 0; right: 0; top: 280px; text-align: center; font-size: 88px; font-weight: 900; letter-spacing: -0.035em; }
    .crow { position: absolute; left: 120px; right: 120px; top: 520px; display: flex; flex-wrap: wrap; justify-content: center; gap: 26px; }
    .chipb { padding: 18px 34px; border-radius: 20px; font-size: 44px; font-weight: 800; color: #0a1f44; box-shadow: 0 10px 0 rgba(0,0,0,.28); transform: scale(0); }
    .ist { position: absolute; inset: 0; perspective: 2200px; }
    .icard { position: absolute; left: 330px; top: 230px; width: 1260px; height: 709px; border-radius: 22px; overflow: hidden; background: #0b1220; box-shadow: 0 50px 110px rgba(0,0,0,.65), 0 0 0 3px rgba(255,255,255,.15); opacity: 0; }
    .icard img { width: 100%; height: 100%; object-fit: contain; }
    .ititle { position: absolute; left: 0; right: 0; top: 90px; text-align: center; font-size: 72px; font-weight: 900; letter-spacing: -0.03em; }
    .itag { position: absolute; padding: 10px 20px; border-radius: 14px; background: #ffc94a; color: #0a1f44; font-size: 34px; font-weight: 800; white-space: nowrap; box-shadow: 0 10px 0 rgba(0,0,0,.28); opacity: 0; }
    .phst { position: absolute; inset: 0; perspective: 2000px; }
    .phf { position: absolute; left: 520px; top: 70px; width: 430px; height: 930px; border-radius: 56px; background: #05070c; padding: 20px; box-shadow: 0 50px 110px rgba(0,0,0,.7), 0 0 0 3px rgba(255,255,255,.18); opacity: 0; overflow: hidden; }
    .phf video { position: absolute; left: 20px; top: 43px; width: 390px; height: 844px; border-radius: 36px; }
    .phtit { position: absolute; left: 1040px; top: 150px; width: 800px; font-size: 64px; font-weight: 900; letter-spacing: -0.03em; line-height: 1.1; }
    .phtit span { display: inline-block; } .phtit b { color: #ffc94a; }
    .phcol { position: absolute; left: 1040px; top: 360px; width: 760px; display: flex; flex-wrap: wrap; gap: 20px; }
    #fin { position: absolute; inset: 0; background: #070b14; opacity: 0; }
`;

for (const id of (process.argv[2] || '').split(',').filter(Boolean)) await montar(id);
