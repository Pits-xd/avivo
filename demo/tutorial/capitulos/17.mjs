// Capítulo 17: NDI (voz 17,84 s).
// NDI solo existe en la app de escritorio (Electron). En el navegador, Janelas → "Saídas NDI…" sí aparece, pero el
// diálogo solo dice que hace falta el app de desktop. Por eso se graba el Operador casi quieto (abre el menú y señala
// "Saídas NDI…" sin abrirlo) y el montaje arma el diálogo con motion graphics (ver meta.motionNotes).
const NDI = 'text=Saídas NDI…';

export default {
  id: '17',
  total: 19.4,
  outputs: [],
  async prep(op, h) {
    await h.tag('.menu-btn', '^Janelas$', 'mJ');
    await op.moveTo('.lib-list', 300);
  },
  steps: (op) => [
    [4.4, 'menu-janelas', () => op.click('[data-cap=mJ]')],
    [5.4, 'item-ndi', () => op.moveTo(NDI), { ndiItem: NDI }],
    [7.3, 'fecha-menu', () => op.click('[data-cap=mJ]')],
    [7.9, 'repouso', () => op.moveTo('.lib-list', 900)],
  ],
  async cleanup(op) {
    await op.js(`document.querySelector('.menu-pop') && document.querySelector('[data-cap=mJ]')?.click()`);
  },
  // Montaje: la toma real (menú Janelas) y una maqueta del diálogo del app de escritorio con los textos reales
  // de NdiPanel.tsx / NdiCustom.tsx; luego la letra con fondo transparente por encima de una cámara.
  meta: {
    boxes: [
      { key: 'ndiItem', t0: 5.4, t1: 7.0, label: 'Janelas → Saídas NDI…' },
    ],
    captions: [
      { t0: 4.6, t1: 7.0, html: 'Janelas → <b>Saídas NDI…</b> (app de desktop)' },
    ],
    heroes: [
      { kind: 'statement', t0: 0.1, t1: 4.5, lines: ['Transmissão profissional'], big: 'NDI', bigT: 3.12,
        badges: [{ t: 3.8, label: 'Pela rede' }, { t: 4.1, label: 'Sem cabo de vídeo' }] },
      { kind: 'custom', t0: 7.0, t1: 19.3, enter: 'wipeL',
        css: `
          .nd-st { position:absolute; inset:0; perspective:2400px; }
          .nd-dlg { position:absolute; left:340px; top:170px; width:1240px; height:640px; border-radius:18px; background:#1b1f29; box-shadow:0 50px 110px rgba(0,0,0,.65), 0 0 0 2px rgba(255,255,255,.12); padding:26px 32px; opacity:0; }
          .nd-h { display:flex; align-items:center; justify-content:space-between; font-size:34px; font-weight:900; margin-bottom:22px; }
          .nd-h span { font-size:24px; padding:10px 20px; border-radius:12px; background:#ffc94a; color:#0a1f44; }
          .nd-row { display:flex; align-items:center; gap:18px; height:96px; padding:0 20px; margin-bottom:14px; border-radius:14px; background:#232836; font-size:28px; font-weight:800; opacity:0; }
          .nd-tg { width:76px; height:40px; border-radius:20px; background:#3b4456; position:relative; flex:none; }
          .nd-tg i { position:absolute; left:4px; top:4px; width:32px; height:32px; border-radius:50%; background:#c4cdda; }
          .nd-dot { width:16px; height:16px; border-radius:50%; background:#5b6475; flex:none; }
          .nd-name { flex:1; padding:10px 16px; border-radius:10px; background:#141822; }
          .nd-t { padding:6px 14px; border-radius:8px; background:#2f7fe0; font-size:22px; }
          .nd-s { color:#8a95a8; font-size:22px; }
          .nd-foot { position:absolute; left:32px; right:32px; bottom:22px; font-size:20px; font-weight:600; color:#8a95a8; }
          .nd-ed { position:absolute; left:260px; top:150px; width:1400px; height:700px; border-radius:18px; background:#1b1f29; box-shadow:0 50px 110px rgba(0,0,0,.7), 0 0 0 2px #2f7fe0; padding:26px 32px; opacity:0; }
          .nd-ed h3 { font-size:34px; font-weight:900; margin-bottom:20px; }
          .nd-f { display:grid; grid-template-columns:200px 1fr; row-gap:18px; width:560px; font-size:26px; font-weight:700; color:#c4cdda; }
          .nd-f b { color:#fff; padding:8px 14px; border-radius:10px; background:#141822; }
          .nd-f b.hi { box-shadow:0 0 0 3px #ffc94a; }
          .nd-pv { position:absolute; right:32px; top:96px; width:720px; height:405px; border-radius:12px; overflow:hidden;
            background-color:#ddd; background-image:linear-gradient(45deg,#bbb 25%,transparent 25%,transparent 75%,#bbb 75%),linear-gradient(45deg,#bbb 25%,transparent 25%,transparent 75%,#bbb 75%); background-size:40px 40px; background-position:0 0,20px 20px; }
          .nd-lyr { position:absolute; left:0; right:0; bottom:40px; text-align:center; font-size:34px; font-weight:900; color:#fff; text-shadow:0 3px 10px rgba(0,0,0,.8), 0 0 2px #000; line-height:1.25; }
          .nd-cam { position:absolute; left:210px; top:120px; width:1500px; height:844px; border-radius:20px; overflow:hidden; box-shadow:0 50px 110px rgba(0,0,0,.7), 0 0 0 3px rgba(255,255,255,.15); opacity:0;
            background:radial-gradient(circle at 50% 35%, #f3c58f 0%, #8a5a3a 30%, #2a1a14 70%); }
          .nd-pl { position:absolute; left:640px; top:250px; width:220px; height:600px; }
          .nd-pl i { position:absolute; left:55px; top:0; width:110px; height:110px; border-radius:50%; background:#3a2418; }
          .nd-pl b { position:absolute; left:0; top:120px; width:220px; height:480px; border-radius:100px 100px 20px 20px; background:#1a1210; }
          .nd-lect { position:absolute; left:560px; top:560px; width:380px; height:300px; border-radius:14px 14px 0 0; background:linear-gradient(180deg,#5a3c24,#2c1c10); }
          .nd-cl { position:absolute; left:0; right:0; bottom:70px; text-align:center; font-size:58px; font-weight:900; color:#fff; text-shadow:0 4px 14px rgba(0,0,0,.85); line-height:1.2; opacity:0; }
          .nd-src { position:absolute; left:28px; top:24px; padding:8px 18px; border-radius:10px; background:rgba(0,0,0,.6); font-size:26px; font-weight:800; opacity:0; }
          .nd-bd { position:absolute; left:0; right:0; top:990px; display:flex; justify-content:center; gap:22px; }
          .nd-bd div { padding:12px 28px; border-radius:999px; font-size:34px; font-weight:800; color:#0a1f44; box-shadow:0 10px 0 rgba(0,0,0,.28); transform:scale(0); }`,
        html: `<div class="nd-st"><div class="nd-dlg" id="$Kdlg">
            <div class="nd-h">Saídas NDI<span>+ Criar saída NDI</span></div>
            ${[['Avivo Projetor', 'Projetor', 'com som · 1920×1080'], ['Avivo Palco', 'Palco', '1920×1080'], ['Avivo Letras', 'Letras', 'fundo transparente']].map(([n, t, s], i) =>
              `<div class="nd-row" id="$Kr${i}"><div class="nd-tg" id="$Ktg${i}"><i id="$Kkn${i}"></i></div><div class="nd-dot" id="$Kdt${i}"></div><div class="nd-name">${n}</div><div class="nd-t">${t}</div><div class="nd-s">${s}</div></div>`).join('')}
            <div class="nd-foot">Cada saída aparece na rede como uma fonte NDI: procure no OBS (fonte NDI), vMix ou NDI Studio Monitor.</div>
          </div></div>
          <div class="nd-ed" id="$Ked"><h3>Editar · Avivo Letras</h3>
            <div class="nd-f"><span>Tipo</span><b>Letras</b><span>Fundo</span><b class="hi" id="$Kfundo">Transparente (alfa)</b><span>Área</span><b>Terço inferior</b><span>Tamanho</span><b>1920×1080</b></div>
            <div class="nd-pv"><div class="nd-lyr">Grande é o Senhor<br>e mui digno de louvor</div></div>
          </div>
          <div class="nd-cam" id="$Kcam"><div class="nd-pl"><i></i><b></b></div><div class="nd-lect"></div>
            <div class="nd-src" id="$Ksrc">Câmera + fonte NDI «Avivo Letras»</div>
            <div class="nd-cl" id="$Kcl">Grande é o Senhor<br>e mui digno de louvor</div></div>
          <div class="nd-bd"><div id="$Kb0" style="background:#fff">OBS</div><div id="$Kb1" style="background:#6fb4ff">vMix</div><div id="$Kb2" style="background:#ffc94a">Limpa</div><div id="$Kb3" style="background:#9be7b4">Alta qualidade</div></div>`,
        js: [
          `tl.fromTo('#$Kdlg',{rotationY:-18,scale:.85,opacity:0},{rotationY:-4,scale:1,opacity:1,duration:.7,ease:'expo.out'},AT(7.05));`,
          `tl.to('#$Kdlg',{rotationY:3,duration:3,ease:'sine.inOut'},AT(7.75));`,
          `['0','1','2'].forEach(n=>tl.fromTo('#$Kr'+n,{x:-30,opacity:0},{x:0,opacity:1,duration:.3,ease:'power3.out'},AT(7.15)+Number(n)*.08));`,
          ...[['0', 7.44], ['1', 8.4], ['2', 9.2]].map(([n, t]) =>
            `tl.to('#$Ktg${n}',{backgroundColor:'#3ccf73',duration:.15},AT(${t})); tl.to('#$Kkn${n}',{x:36,backgroundColor:'#fff',duration:.2,ease:'back.out(2)'},AT(${t})); tl.to('#$Kdt${n}',{backgroundColor:'#3ccf73',boxShadow:'0 0 14px #3ccf73',duration:.2},AT(${t + 0.15}));`),
          `tl.fromTo('#$Ked',{y:60,scale:.92,opacity:0},{y:0,scale:1,opacity:1,duration:.5,ease:'back.out(1.6)'},AT(10.0));`,
          `tl.to('#$Kdlg',{opacity:0,duration:.3},AT(10.1));`,
          `tl.fromTo('#$Kfundo',{scale:1},{scale:1.08,duration:.2,yoyo:true,repeat:1,ease:'power2.out'},AT(11.2));`,
          `tl.fromTo('#$Kcam',{scale:.9,opacity:0},{scale:1,opacity:1,duration:.6,ease:'expo.out'},AT(12.2));`,
          `tl.to('#$Ked',{opacity:0,duration:.3},AT(12.3));`,
          `tl.fromTo('#$Kcl',{y:40,opacity:0},{y:0,opacity:1,duration:.5,ease:'expo.out'},AT(14.1));`,
          `tl.fromTo('#$Ksrc',{opacity:0},{opacity:1,duration:.3},AT(12.6));`,
          `tl.to('#$Kcam',{scale:1.04,duration:6,ease:'none'},AT(12.8));`,
          `tl.to('#$Kb0',{scale:1,duration:.4,ease:'back.out(3)'},AT(12.4));`,
          `tl.to('#$Kb1',{scale:1,duration:.4,ease:'back.out(3)'},AT(13.36));`,
          `tl.to('#$Kb2',{scale:1,duration:.4,ease:'back.out(3)'},AT(16.08));`,
          `tl.to('#$Kb3',{scale:1,duration:.4,ease:'back.out(3)'},AT(16.8));`,
        ],
        fx: [[7.44, 'clique', 0.38], [8.4, 'clique', 0.38], [9.2, 'clique', 0.38], [10.0, 'whoosh', 0.35], [11.2, 'pop', 0.25], [12.2, 'whoosh', 0.35], [12.4, 'pop', 0.28], [13.36, 'pop', 0.28], [14.1, 'brilho', 0.32], [16.08, 'pop', 0.28], [16.8, 'pop', 0.28]] },
    ],
  },
};
