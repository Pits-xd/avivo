// Capítulo 21 · Encerramento (voz 10,1 s). Solo motion, en stop motion (12 cuadros por segundo, piezas que "tiemblan"):
// logo y "ponta a ponta"; un navegador cae a saltos, se escribe avivo.igrejadonomedejesus.com, Enter, aparece la web
// nueva y el cursor hace clic en Baixar; entra la tarjeta de Avivo Connect; al final Grátis/Leve/Para todas as igrejas,
// la bendición y "Feito pela Igreja do Nome de Jesus" con el logo de la iglesia.
// Tiempos de la voz: Baixe 3,80 · página 4,72 · Avivo Connect 6,16 · OBS 7,20 · Que Deus 8,20 · ministério 9,56.
const MARK = '<svg viewBox="0 0 512 512"><polygon points="32,474 156,474 318,52 194,52" fill="#2f7fe0" stroke="#2f7fe0" stroke-width="22" stroke-linejoin="round"/><polygon points="480,474 356,474 194,52 318,52" fill="#00338d" stroke="#00338d" stroke-width="22" stroke-linejoin="round"/></svg>';
const words = s => s.split(' ').map(w => `<span>${w}</span>`).join(' ');
const URL = 'avivo.igrejadonomedejesus.com';
const F = 1 / 12; // un cuadro de stop motion

// "Hervor" de stop motion: cada 1/12 s la pieza salta a una posición y giro un poco distintos (valores fijos, sin azar).
const JIT = [[0, 0, 0], [2, -1, .5], [-1, 2, -.4], [1, 1, .3], [-2, -1, -.6], [1, -2, .2], [-1, 1, -.2], [2, 2, .4]];
function boil(sel, t0, t1, amp = 1) {
  const out = [];
  for (let i = 0, t = t0; t < t1; i++, t += F) {
    const [x, y, r] = JIT[i % JIT.length];
    out.push(`tl.set('${sel}',{x:${x * amp},y:${y * amp},rotation:${(r * amp).toFixed(2)}},AT(${t.toFixed(3)}));`);
  }
  return out;
}
// Entrada a saltos: la pieza va de (dx,dy,rot,escala) a su lugar en n cuadros, sin interpolar entre cuadros.
function hop(sel, t0, { dx = 0, dy = 0, rot = 0, s = 1, n = 6 } = {}) {
  const out = [`tl.set('${sel}',{opacity:1},AT(${t0.toFixed(3)}));`];
  for (let i = 0; i <= n; i++) {
    const k = 1 - Math.pow(1 - i / n, 2), o = 1 - k;
    out.push(`tl.set('${sel}',{x:${(dx * o).toFixed(1)},y:${(dy * o).toFixed(1)},rotation:${(rot * o).toFixed(2)},scale:${(s + (1 - s) * k).toFixed(3)}},AT(${(t0 + i * F).toFixed(3)}));`);
  }
  return out;
}
// Tipeo: un carácter cada 0,045 s; el cursor de texto va detrás.
const T_TYPE = 3.86, STEP = 0.045;
const typing = [...URL].map((_, i) => `tl.set('#$Kch${i}',{display:'inline'},AT(${(T_TYPE + i * STEP).toFixed(3)}));`);
const T_ENTER = +(T_TYPE + URL.length * STEP + 0.12).toFixed(2); // ≈ 5,33
const keyFx = [...URL].map((_, i) => i).filter(i => i % 4 === 0).map(i => [+(T_TYPE + i * STEP).toFixed(3), 'clique', 0.2]);

export default {
  id: '21',
  total: 12,
  outputs: [],
  meta: {
    motionOnly: true,
    noTitle: true,
    heroes: [{
      kind: 'custom', t0: -1.5, t1: 11.7, enter: 'circle',
      assets: ['demo/assets/web-hero.png', 'demo/assets/connect-obs.jpg', 'demo/assets/logo-inj-blanco.png'],
      css: `
        .fm-mark { position:absolute; left:810px; top:150px; width:300px; height:300px; transform:scale(0); }
        .fm-mark svg { width:100%; height:100%; filter: drop-shadow(0 20px 50px rgba(47,127,224,.45)); }
        .fm-ring { position:absolute; left:660px; top:0px; width:600px; height:600px; border-radius:50%; border:6px solid #6fb4ff; opacity:0; }
        .fm-name { position:absolute; left:0; right:0; top:470px; text-align:center; font-size:120px; font-weight:900; letter-spacing:-0.05em; opacity:0; }
        .fm-l { position:absolute; left:0; right:0; top:620px; text-align:center; font-size:50px; font-weight:800; color:#cfe0f7; }
        .fm-l span { display:inline-block; }
        .fm-l b { color:#ffc94a; }
        /* Navegador de papel recortado */
        .fm-br { position:absolute; left:250px; top:120px; width:1420px; height:800px; border-radius:22px; background:#f3f6fb; overflow:hidden; opacity:0;
          box-shadow: 0 0 0 6px #fff, 0 30px 0 rgba(0,0,0,.35), 0 60px 120px rgba(0,0,0,.55); }
        .fm-bar { height:96px; background:#e3e9f3; display:flex; align-items:center; gap:22px; padding:0 30px; border-bottom:3px solid #cfd8e6; }
        .fm-dots { display:flex; gap:12px; } .fm-dots i { width:20px; height:20px; border-radius:50%; background:#ff6159; } .fm-dots i:nth-child(2){background:#ffbd2e} .fm-dots i:nth-child(3){background:#28c941}
        .fm-addr { flex:1; height:62px; border-radius:31px; background:#fff; border:3px solid #2f7fe0; display:flex; align-items:center; padding:0 28px; font-size:34px; font-weight:700; color:#0a1f44; }
        .fm-addr em { font-style:normal; color:#8a99b3; margin-right:2px; }
        .fm-caret { width:4px; height:38px; background:#2f7fe0; margin-left:3px; }
        .fm-key { padding:10px 20px; border-radius:12px; background:#ffc94a; color:#0a1f44; font-size:26px; font-weight:900; box-shadow:0 6px 0 #c7942a; opacity:.25; }
        .fm-page { position:absolute; left:0; right:0; top:99px; bottom:0; background:#071530; overflow:hidden; clip-path: inset(0 0 100% 0); }
        .fm-page img { width:100%; display:block; }
        .fm-cur { position:absolute; left:900px; top:760px; width:46px; opacity:0; filter: drop-shadow(0 4px 6px rgba(0,0,0,.5)); }
        .fm-click { position:absolute; left:268px; top:684px; width:120px; height:120px; margin:-60px 0 0 -60px; border-radius:50%; border:6px solid #ffc94a; opacity:0; }
        .fm-cn { position:absolute; left:1180px; top:560px; width:620px; padding:16px 16px 22px; background:#fff; border-radius:18px; opacity:0; box-shadow: 0 24px 0 rgba(0,0,0,.3), 0 50px 90px rgba(0,0,0,.5); }
        .fm-cn img { width:100%; border-radius:10px; display:block; }
        .fm-cn b { display:block; margin-top:14px; font-size:36px; font-weight:900; color:#0a1f44; }
        .fm-cn b span { color:#2f7fe0; }
        /* Final */
        .fm-end { position:absolute; inset:0; }
        .fm-em { position:absolute; left:885px; top:70px; width:150px; height:150px; opacity:0; }
        .fm-em svg { width:100%; height:100%; }
        .fm-row { position:absolute; left:0; right:0; top:262px; display:flex; justify-content:center; gap:22px; }
        .fm-chip { padding:14px 30px; border-radius:999px; font-size:38px; font-weight:800; color:#0a1f44; box-shadow:0 10px 0 rgba(0,0,0,.28); opacity:0; }
        .fm-bless { position:absolute; left:0; right:0; top:420px; text-align:center; font-size:64px; font-weight:900; letter-spacing:-.02em; }
        .fm-bless span { display:inline-block; } .fm-bless b { color:#ffc94a; }
        .fm-inj { position:absolute; left:0; right:0; top:610px; display:flex; justify-content:center; align-items:center; gap:40px; opacity:0; }
        .fm-inj img { width:230px; }
        .fm-inj div { font-size:30px; font-weight:700; color:#aebcd6; line-height:1.25; }
        .fm-inj strong { display:block; font-size:54px; font-weight:900; color:#fff; letter-spacing:-.01em; }
        .fm-inj u { text-decoration:none; color:#ffc94a; font-weight:800; }`,
      html: `<div class="fm-ring" id="$Kring"></div><div class="fm-mark" id="$Kmark">${MARK}</div><div class="fm-name" id="$Kname">Avivo</div>
        <div class="fm-l" id="$Kl1">${words('Agora você conhece o Avivo de <b>ponta a ponta</b>')}</div>
        <div class="fm-br" id="$Kbr">
          <div class="fm-bar"><div class="fm-dots"><i></i><i></i><i></i></div><div class="fm-addr"><em>https://</em><span>${[...URL].map((c, i) => `<i id="$Kch${i}" style="display:none;font-style:normal">${c}</i>`).join('')}</span><span class="fm-caret" id="$Kcar"></span></div><div class="fm-key" id="$Kkey">Enter</div></div>
          <div class="fm-page" id="$Kpage"><img src="assets/web-hero.png" alt=""></div>
          <div class="fm-click" id="$Kclk"></div>
          <svg class="fm-cur" id="$Kcur" viewBox="0 0 24 24"><path d="M3 2l7 19 2.6-7.6L20 11z" fill="#fff" stroke="#0a1f44" stroke-width="1.6" stroke-linejoin="round"/></svg>
        </div>
        <div class="fm-cn" id="$Kcn"><img src="assets/connect-obs.jpg" alt=""><b><span>+</span> Avivo Connect para o OBS</b></div>
        <div class="fm-end">
          <div class="fm-em" id="$Kem">${MARK}</div>
          <div class="fm-row"><div class="fm-chip" id="$Kc0" style="background:#fff">Grátis</div><div class="fm-chip" id="$Kc1" style="background:#6fb4ff">Leve</div><div class="fm-chip" id="$Kc2" style="background:#ffc94a">Para todas as igrejas</div></div>
          <div class="fm-bless" id="$Kbl">${words('Que Deus abençoe o seu <b>ministério</b>')}</div>
          <div class="fm-inj" id="$Kinj"><img src="assets/logo-inj-blanco.png" alt=""><div><strong>Feito pela Igreja do Nome de Jesus</strong>São Paulo, Brasil · <u>${URL}</u></div></div>
        </div>`,
      js: [
        // 1) Logo y "ponta a ponta" (igual que antes).
        `tl.to('#$Kmark',{scale:1,duration:.7,ease:'back.out(2.2)'},AT(-0.9));`,
        `tl.fromTo('#$Kring',{scale:.4,opacity:1},{scale:1.5,opacity:0,duration:1.1,ease:'expo.out',immediateRender:false},AT(-0.5));`,
        `tl.fromTo('#$Kname',{y:40,opacity:0},{y:0,opacity:1,duration:.5,ease:'expo.out'},AT(-0.6));`,
        `tl.fromTo('#$Kl1 span',{yPercent:110,opacity:0},{yPercent:0,opacity:1,duration:.4,ease:'expo.out',stagger:.09},AT(0.75));`,
        // Se van a saltos (stop motion): cada pieza cae y desaparece.
        `tl.to(['#$Kmark','#$Kname','#$Kl1'],{y:-60,opacity:0,duration:.25,ease:'steps(3)',stagger:.04},AT(3.45));`,
        // 2) El navegador cae a saltos y "hierve".
        ...hop('#$Kbr', 3.55, { dy: -700, rot: -7, s: .9, n: 5 }),
        ...boil('#$Kbr', 4.05, 7.75, 1),
        `tl.set('#$Kcar',{opacity:0},AT(4.2));`, `tl.set('#$Kcar',{opacity:1},AT(4.45));`,
        ...typing,
        `tl.set('#$Kkey',{opacity:1,scale:1.15,y:4},AT(${T_ENTER}));`, `tl.set('#$Kkey',{scale:1,y:0},AT(${(T_ENTER + 2 * F).toFixed(3)}));`, `tl.set('#$Kcar',{opacity:0},AT(${T_ENTER}));`,
        // La página aparece de arriba abajo en 4 saltos.
        ...[75, 50, 25, 0].map((b, i) => `tl.set('#$Kpage',{clipPath:'inset(0 0 ${b}% 0)'},AT(${(T_ENTER + 0.1 + i * F).toFixed(3)}));`),
        // Cursor a saltos hasta "Baixar para Windows" y clic (palabra "página"/"Avivo" de la voz).
        `tl.set('#$Kcur',{opacity:1},AT(5.62));`,
        ...[[900, 780], [700, 740], [480, 700], [320, 680], [262, 676]].map(([x, y], i) => `tl.set('#$Kcur',{left:${x},top:${y}},AT(${(5.62 + i * F).toFixed(3)}));`),
        `tl.set('#$Kcur',{scale:.85},AT(6.08));`, `tl.set('#$Kcur',{scale:1},AT(6.2));`,
        `tl.fromTo('#$Kclk',{scale:.3,opacity:1},{scale:1.6,opacity:0,duration:.45,ease:'steps(5)',immediateRender:false},AT(6.08));`,
        // 3) Tarjeta de Avivo Connect (voz: "junto com o Avivo Connect para o OBS").
        ...hop('#$Kcn', 6.2, { dx: 500, dy: 120, rot: 9, s: .8, n: 5 }),
        ...boil('#$Kcn', 6.7, 7.75, 1.4),
        // Todo se va a saltos.
        `tl.to(['#$Kcn','#$Kbr'],{y:1300,rotation:6,duration:.34,ease:'steps(4)',stagger:.05},AT(7.75));`,
        `tl.set(['#$Kcn','#$Kbr'],{opacity:0},AT(8.3));`,
        // 4) Final: logo chico, chips, bendición e iglesia.
        ...hop('#$Kem', 8.0, { dy: -200, rot: -12, s: .4, n: 4 }),
        ...['0', '1', '2'].flatMap((n, i) => hop(`#$Kc${n}`, 8.05 + i * .12, { dy: -60, rot: i % 2 ? 8 : -8, s: .5, n: 3 })),
        `tl.fromTo('#$Kbl span',{yPercent:110,opacity:0},{yPercent:0,opacity:1,duration:.4,ease:'expo.out',stagger:.1},AT(8.2));`,
        ...hop('#$Kinj', 9.0, { dy: 160, rot: 4, s: .9, n: 5 }),
        ...boil('#$Kinj', 9.45, 11.6, .6),
        ...boil('#$Kem', 8.4, 11.6, .6),
      ],
      fx: [[-0.9, 'whoosh-grave', 0.5], [-0.5, 'golpe', 0.4], [3.45, 'whoosh', 0.3], [3.6, 'golpe', 0.3], ...keyFx,
        [T_ENTER, 'pop', 0.34], [T_ENTER + 0.1, 'whoosh', 0.22], [6.08, 'clique', 0.42], [6.2, 'pop', 0.3], [6.7, 'brilho', 0.3],
        [7.75, 'whoosh', 0.3], [8.05, 'pop', 0.26], [8.17, 'pop', 0.26], [8.29, 'pop', 0.26], [9.0, 'brilho', 0.36]],
    }],
  },
};
