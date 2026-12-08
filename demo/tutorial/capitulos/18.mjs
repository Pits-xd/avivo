// Capítulo 18 · OBS e Avivo Connect. Solo motion: maqueta del OBS con el panel Avivo Connect y la cámara PTZ.
const words = s => s.split(' ').map(w => w.startsWith('*') ? `<span><b>${w.slice(1, -1)}</b></span>` : `<span>${w}</span>`).join(' ');
const person = (x, y, s = 1, c = '#0b1422') => `<div class="st-p" style="left:${x}px;top:${y}px;transform:scale(${s});--c:${c}"><i></i><b></b></div>`;
let seats = '';
for (let r = 0; r < 4; r++) for (let c = 0; c < 15; c++) seats += `<div class="st-h" style="left:${80 + c * 122 + (r % 2) * 60}px;top:${830 + r * 62}px"></div>`;
const STAGE = `<div class="st-wall"></div><div class="st-led"><i></i><i></i><i style="width:46%"></i></div><div class="st-floor"></div><div class="st-plat"></div>
  <div class="st-lect"></div>${person(668, 430)}
  ${person(1260, 440, 1, '#13203a')}${person(1420, 430, 1.05, '#0e1a2e')}${person(1580, 445, 1, '#13203a')}<div class="st-key"></div><div class="st-mic" style="left:1300px"></div><div class="st-mic" style="left:1460px"></div>
  ${seats}`;
// Encuadres de la cámara (vista 1000×562 sobre el escenario 1920×1080).
const CAM = { wide: [0.5208, 0, 0], pulpito: [1.0417, -229, -302], louvor: [1.0417, -958, -281], plateia: [0.8333, -300, -338] };
const camTo = (k, t, d = 0.9) => `tl.to('#$Kstage',{scale:${CAM[k][0]},x:${CAM[k][1]},y:${CAM[k][2]},duration:${d},ease:'power2.inOut'},AT(${t}));`;

export default {
  id: '18',
  total: 38.5,
  outputs: [],
  meta: {
    motionOnly: true,
    title: 'OBS e Avivo Connect',
    heroes: [
      { kind: 'statement', t0: 0.25, t1: 3.5, lines: ['O plugin que liga o'], big: 'OBS ao Avivo', bigT: 2.6 },

      // ── El panel aparece en el OBS y se conecta ──
      { kind: 'custom', t0: 3.5, t1: 16.2, enter: 'wipeL',
        css: `
          .ob-st { position:absolute; inset:0; perspective:2400px; }
          .ob-win { position:absolute; left:150px; top:150px; width:1620px; height:800px; border-radius:16px; background:#1d2027; box-shadow:0 50px 110px rgba(0,0,0,.65), 0 0 0 2px rgba(255,255,255,.12); overflow:hidden; opacity:0; }
          .ob-bar { height:44px; background:#14161b; display:flex; align-items:center; padding:0 18px; gap:10px; font-size:20px; font-weight:700; color:#9aa6b8; }
          .ob-bar i { width:14px; height:14px; border-radius:50%; background:#3a3f4a; display:inline-block; }
          .ob-prev { position:absolute; left:20px; top:64px; width:1060px; height:596px; border-radius:8px; background:linear-gradient(160deg,#20304d,#0c1424); overflow:hidden; }
          .ob-prev .lyr { position:absolute; left:0; right:0; bottom:70px; text-align:center; font-size:40px; font-weight:800; color:#fff; text-shadow:0 3px 12px rgba(0,0,0,.6); }
          .ob-prev .lab { position:absolute; left:16px; top:12px; font-size:20px; font-weight:800; color:#9aa6b8; letter-spacing:.08em; }
          .ob-lists { position:absolute; left:20px; top:676px; width:1060px; height:110px; display:flex; gap:16px; }
          .ob-list { flex:1; border-radius:8px; background:#262a33; padding:10px 14px; font-size:19px; font-weight:600; color:#c4cdda; line-height:1.55; }
          .ob-list b { display:block; font-size:16px; color:#7f8a9c; letter-spacing:.08em; }
          .ob-dock { position:absolute; left:1100px; top:64px; width:500px; height:722px; border-radius:10px; background:#232733; border:2px solid #2f7fe0; opacity:0; }
          .ob-dh { padding:14px 18px; font-size:26px; font-weight:900; border-bottom:1px solid #343a48; display:flex; align-items:center; gap:12px; }
          .ob-dh svg { width:30px; height:30px; }
          .ob-sec { margin:14px 16px 0; border-radius:10px; background:#1b1f29; padding:12px 16px; font-size:22px; font-weight:700; color:#c4cdda; }
          .ob-sec h4 { font-size:18px; letter-spacing:.1em; color:#7f8a9c; margin-bottom:8px; }
          .ob-row { position:relative; height:40px; }
          .ob-row > div { position:absolute; left:0; top:0; display:flex; align-items:center; gap:12px; font-size:24px; font-weight:800; opacity:0; }
          .ob-row i { width:16px; height:16px; border-radius:50%; display:inline-block; }
          .ob-pin { margin-top:10px; display:flex; gap:10px; opacity:0; }
          .ob-pin span { width:54px; height:62px; border-radius:10px; background:#0f131b; border:2px solid #3b4456; display:flex; align-items:center; justify-content:center; font-size:40px; color:#ffc94a; }
          .ob-pin span em { font-style:normal; opacity:0; }
          .ob-tag { position:absolute; padding:12px 24px; border-radius:14px; background:#ffc94a; color:#0a1f44; font-size:34px; font-weight:900; white-space:nowrap; box-shadow:0 10px 0 rgba(0,0,0,.28); opacity:0; }`,
        html: `<div class="ob-st"><div class="ob-win" id="$Kwin">
            <div class="ob-bar"><i></i><i></i><i></i><span style="margin-left:10px">OBS Studio</span></div>
            <div class="ob-prev"><div class="lab">PROGRAMA</div><div class="lyr">Grande é o Senhor e mui digno de louvor</div></div>
            <div class="ob-lists"><div class="ob-list"><b>CENAS</b>Louvor · Bíblia · Pregação</div><div class="ob-list"><b>FONTES</b>Avivo · Letra · Avivo · Bíblia · Câmera</div></div>
            <div class="ob-dock" id="$Kdock">
              <div class="ob-dh"><svg viewBox="0 0 512 512"><polygon points="32,474 156,474 318,52 194,52" fill="#2f7fe0"/><polygon points="480,474 356,474 194,52 318,52" fill="#5a8fd6"/></svg>Avivo Connect</div>
              <div class="ob-sec"><h4>AVIVO</h4>
                <div class="ob-row"><div id="$Ks0"><i style="background:#7f8a9c"></i>Procurando o Avivo…</div><div id="$Ks1"><i style="background:#3ccf73"></i>Conectado · mesmo computador</div><div id="$Ks2"><i style="background:#ffc94a"></i>Avivo encontrado na rede</div><div id="$Ks3"><i style="background:#3ccf73"></i>Conectado · Igreja (rede)</div></div>
                <div class="ob-pin" id="$Kpin"><span><em id="$Kp0">•</em></span><span><em id="$Kp1">•</em></span><span><em id="$Kp2">•</em></span><span><em id="$Kp3">•</em></span></div>
              </div>
              <div class="ob-sec"><h4>CÂMERA</h4>Câmera 1 · 3 posições</div>
              <div class="ob-sec"><h4>AJUSTES</h4>Cenas automáticas · ligado</div>
            </div>
          </div></div>
          <div class="ob-tag" id="$Kt1" style="left:1150px;top:90px">Mesmo computador: conecta sozinho</div>
          <div class="ob-tag" id="$Kt2" style="left:1120px;top:960px">Em outro computador: PIN uma vez só</div>`,
        js: [
          `tl.fromTo('#$Kwin',{rotationY:-22,rotationX:8,scale:.8,opacity:0},{rotationY:-6,rotationX:3,scale:1,opacity:1,duration:.8,ease:'expo.out'},AT(3.6));`,
          `tl.to('#$Kwin',{rotationY:4,rotationX:1,duration:11,ease:'sine.inOut'},AT(4.4));`,
          `tl.fromTo('#$Kdock',{x:80,opacity:0},{x:0,opacity:1,duration:.5,ease:'back.out(1.8)'},AT(5.84));`,
          `tl.set('#$Ks0',{opacity:1},AT(6.3));`,
          `tl.set('#$Ks0',{opacity:0},AT(9.9)); tl.fromTo('#$Ks1',{opacity:0,x:-10},{opacity:1,x:0,duration:.3},AT(9.9));`,
          `tl.fromTo('#$Kt1',{scale:.6,opacity:0},{scale:1,opacity:1,duration:.4,ease:'back.out(2.4)'},AT(10.0));`,
          `tl.to('#$Kt1',{opacity:0,duration:.3},AT(12.6));`,
          `tl.set('#$Ks1',{opacity:0},AT(11.2)); tl.set('#$Ks0',{opacity:1},AT(11.2));`,
          `tl.set('#$Ks0',{opacity:0},AT(13.44)); tl.fromTo('#$Ks2',{opacity:0,x:-10},{opacity:1,x:0,duration:.3},AT(13.44));`,
          `tl.fromTo('#$Kpin',{y:16,opacity:0},{y:0,opacity:1,duration:.35,ease:'back.out(2)'},AT(14.6));`,
          `['0','1','2','3'].forEach((n,i)=>tl.to('#$Kp'+n,{opacity:1,duration:.05},AT(15.0)+i*.16));`,
          `tl.fromTo('#$Kt2',{scale:.6,opacity:0},{scale:1,opacity:1,duration:.4,ease:'back.out(2.4)'},AT(15.0));`,
          `tl.set('#$Ks2',{opacity:0},AT(15.75)); tl.fromTo('#$Ks3',{opacity:0,x:-10},{opacity:1,x:0,duration:.3},AT(15.75));`,
          `tl.to('#$Kpin',{opacity:0,duration:.25},AT(15.75));`,
        ],
        fx: [[5.84, 'pop', 0.3], [9.9, 'brilho', 0.35], [10.0, 'pop', 0.25], [13.44, 'pop', 0.22], [15.0, 'clique', 0.35], [15.16, 'clique', 0.35], [15.32, 'clique', 0.35], [15.48, 'clique', 0.35], [15.75, 'brilho', 0.3]] },

      // ── Cenas automáticas ──
      { kind: 'chips', t0: 16.2, t1: 25.9, title: 'O OBS troca de *cena* sozinho',
        chips: [{ t: 19.95, label: 'Entrou música → Louvor' }, { t: 21.2, label: 'Entrou a Bíblia → Bíblia' }, { t: 22.4, label: 'O pregador fala → Pregação' }, { t: 23.8, label: 'Fontes do Avivo prontas' }] },

      // ── Cámara PTZ ──
      { kind: 'custom', t0: 25.9, t1: 38.2, enter: 'circle',
        css: `
          .pt-view { position:absolute; left:110px; top:230px; width:1000px; height:562px; border-radius:16px; overflow:hidden; background:#0b1220; box-shadow:0 50px 110px rgba(0,0,0,.65), 0 0 0 3px rgba(255,255,255,.15); }
          .pt-stage { position:absolute; left:0; top:0; width:1920px; height:1080px; transform-origin:0 0; }
          .st-wall { position:absolute; left:0; top:0; width:1920px; height:700px; background:linear-gradient(180deg,#1c2b46,#101a2c); }
          .st-led { position:absolute; left:560px; top:110px; width:800px; height:380px; border-radius:10px; background:linear-gradient(135deg,#2f7fe0,#0b2a5c); box-shadow:0 0 80px rgba(47,127,224,.5); padding:120px 100px 0; }
          .st-led i { display:block; height:26px; margin:0 auto 24px; width:80%; border-radius:13px; background:rgba(255,255,255,.85); }
          .st-floor { position:absolute; left:0; top:700px; width:1920px; height:380px; background:linear-gradient(180deg,#2a2119,#140f0b); }
          .st-plat { position:absolute; left:280px; top:640px; width:1460px; height:110px; background:linear-gradient(180deg,#4a3828,#2c2117); border-radius:6px; }
          .st-lect { position:absolute; left:640px; top:520px; width:130px; height:170px; background:linear-gradient(180deg,#7a5532,#4d3420); border-radius:8px 8px 4px 4px; z-index:2; }
          .st-p { position:absolute; width:110px; height:220px; transform-origin:50% 100%; }
          .st-p i { position:absolute; left:28px; top:0; width:56px; height:56px; border-radius:50%; background:#c79c7a; }
          .st-p b { position:absolute; left:8px; top:60px; width:96px; height:150px; border-radius:46px 46px 10px 10px; background:var(--c); border:2px solid rgba(255,255,255,.08); }
          .st-key { position:absolute; left:1215px; top:560px; width:200px; height:26px; background:#0a0a0a; border-radius:4px; box-shadow:0 4px 0 #333; }
          .st-mic { position:absolute; top:520px; width:6px; height:150px; background:#555; }
          .st-h { position:absolute; width:50px; height:50px; border-radius:50%; background:#0c121d; box-shadow:0 0 0 2px rgba(255,255,255,.06); }
          .pt-lab { position:absolute; left:18px; top:16px; padding:6px 16px; border-radius:10px; background:#b8221d; font-size:26px; font-weight:900; letter-spacing:.06em; }
          .pt-pos { position:absolute; right:18px; top:16px; height:44px; }
          .pt-pos div { position:absolute; right:0; top:0; padding:6px 16px; border-radius:10px; background:rgba(0,0,0,.65); font-size:26px; font-weight:800; white-space:nowrap; opacity:0; }
          .pt-dock { position:absolute; left:1170px; top:230px; width:640px; height:562px; border-radius:16px; background:#232733; border:2px solid #2f7fe0; padding:18px 22px; }
          .pt-dock h3 { font-size:28px; font-weight:900; margin-bottom:4px; }
          .pt-dock h5 { font-size:20px; font-weight:700; color:#7f8a9c; letter-spacing:.08em; margin-bottom:18px; }
          .pt-grid { display:grid; grid-template-columns:1fr 1fr; gap:16px; }
          .pt-b { height:96px; border-radius:14px; background:#1b1f29; border:2px solid #3b4456; display:flex; align-items:center; justify-content:center; font-size:34px; font-weight:800; transform:scale(0); }
          .pt-b.nova { border-style:dashed; color:#7f8a9c; font-size:28px; }
          .pt-menu { position:absolute; width:330px; border-radius:12px; background:#f4f7fc; color:#0a1f44; padding:8px 0; box-shadow:0 30px 60px rgba(0,0,0,.6); font-size:26px; font-weight:700; opacity:0; transform-origin:0 0; }
          .pt-menu div { padding:10px 22px; }
          .pt-cur { position:absolute; left:0; top:0; width:40px; height:40px; opacity:0; z-index:5; }
          .pt-tag { position:absolute; left:1170px; top:830px; padding:12px 24px; border-radius:14px; background:#ffc94a; color:#0a1f44; font-size:36px; font-weight:900; white-space:nowrap; box-shadow:0 10px 0 rgba(0,0,0,.28); opacity:0; }
          .pt-tit { position:absolute; left:0; right:0; top:90px; text-align:center; font-size:72px; font-weight:900; letter-spacing:-0.03em; }
          .pt-tit span { display:inline-block; } .pt-tit b { color:#ffc94a; }`,
        html: `<div class="pt-tit" id="$Ktit">${words('A *câmera* PTZ no mesmo painel')}</div>
          <div class="pt-view"><div class="pt-stage" id="$Kstage">${STAGE}</div><div class="pt-lab">CÂMERA 1</div>
            <div class="pt-pos"><div id="$Kn0">Púlpito</div><div id="$Kn1">Louvor</div><div id="$Kn2">Plateia</div></div></div>
          <div class="pt-dock"><h3>Avivo Connect</h3><h5>CÂMERA PTZ · POSIÇÕES</h5>
            <div class="pt-grid"><div class="pt-b" id="$Kb0">Púlpito</div><div class="pt-b" id="$Kb1">Louvor</div><div class="pt-b" id="$Kb2">Plateia</div><div class="pt-b nova" id="$Kb3">+ Nova posição</div></div></div>
          <div class="pt-menu" id="$Kmenu" style="left:1530px;top:540px"><div id="$Km0">Editar posição</div><div>Salvar posição atual</div><div>Renomear</div></div>
          <svg class="pt-cur" id="$Kcur" viewBox="0 0 28 28"><path d="M4 2l18 11-8 2 5 9-4 2-5-9-6 5z" fill="#fff" stroke="#111" stroke-width="1.6" stroke-linejoin="round"/></svg>
          <div class="pt-tag" id="$Ktag">Botão direito: editar a posição</div>`,
        js: [
          `tl.set('#$Kstage',{scale:${CAM.wide[0]},x:0,y:0},AT(25.9));`,
          `tl.fromTo('#$Ktit span',{yPercent:110,opacity:0},{yPercent:0,opacity:1,duration:.4,ease:'expo.out',stagger:.08},AT(26.3));`,
          `tl.to('#$Kb0',{scale:1,duration:.4,ease:'back.out(2.6)'},AT(28.7));`,
          `tl.to('#$Kb1',{scale:1,duration:.4,ease:'back.out(2.6)'},AT(28.85));`,
          `tl.to('#$Kb2',{scale:1,duration:.4,ease:'back.out(2.6)'},AT(29.0));`,
          `tl.to('#$Kb3',{scale:1,duration:.4,ease:'back.out(2.6)'},AT(29.15));`,
          // Cada posición que nombra la voz: se ilumina el botón y la cámara va.
          ...[['0', 'pulpito', 30.52], ['1', 'louvor', 31.28], ['2', 'plateia', 31.96]].map(([n, k, t]) =>
            `tl.to('#$Kb${n}',{background:'#2f7fe0',borderColor:'#6fb4ff',duration:.15},AT(${t})); tl.to('#$Kb${n}',{background:'#1b1f29',borderColor:'#3b4456',duration:.3},AT(${t + 0.7})); ${camTo(k, t, 0.6)} tl.set(['#$Kn0','#$Kn1','#$Kn2'],{opacity:0},AT(${t})); tl.set('#$Kn${n}',{opacity:1},AT(${t}));`),
          // Un clic: vuelve al púlpito.
          `tl.fromTo('#$Kcur',{x:1700,y:900,opacity:0},{x:1340,y:400,opacity:1,duration:.6,ease:'power2.inOut'},AT(32.5));`,
          `tl.to('#$Kb0',{scale:.94,background:'#2f7fe0',borderColor:'#6fb4ff',duration:.08},AT(33.25)); tl.to('#$Kb0',{scale:1,duration:.25,ease:'back.out(3)'},AT(33.35));`,
          camTo('pulpito', 33.3, 0.8),
          `tl.set(['#$Kn0','#$Kn1','#$Kn2'],{opacity:0},AT(33.3)); tl.set('#$Kn0',{opacity:1},AT(33.3));`,
          // Botón derecho en Plateia: menú "Editar posição".
          `tl.to('#$Kcur',{x:1500,y:520,duration:.45,ease:'power2.inOut'},AT(33.7));`,
          `tl.to('#$Kb2',{borderColor:'#ffc94a',duration:.1},AT(34.2));`,
          `tl.fromTo('#$Kmenu',{scale:.8,opacity:0},{scale:1,opacity:1,duration:.25,ease:'back.out(2)'},AT(34.3));`,
          `tl.to('#$Kcur',{x:1560,y:556,duration:.35,ease:'power2.inOut'},AT(34.9));`,
          `tl.to('#$Km0',{background:'#2f7fe0',color:'#fff',duration:.15},AT(35.3));`,
          `tl.fromTo('#$Ktag',{scale:.6,opacity:0},{scale:1,opacity:1,duration:.4,ease:'back.out(2.4)'},AT(34.6));`,
        ],
        fx: [[28.7, 'pop', 0.22], [29.0, 'pop', 0.22], [30.52, 'clique', 0.35], [31.28, 'clique', 0.35], [31.96, 'clique', 0.35], [33.25, 'clique', 0.42], [34.3, 'pop', 0.28], [34.6, 'pop', 0.24], [35.3, 'clique', 0.35]] },
    ],
  },
};
