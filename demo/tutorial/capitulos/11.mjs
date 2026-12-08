// Capítulo 11: Estúdio de fundos (voz 37,0 s).
// Se abre desde Tema → "Fundos e gerador de fundos…" → botón "Estúdio de fundos". Nada se aplica:
// al final "Cancelar" y se cierra la ventana de fondos (el telão sigue con su fondo de siempre).
// "Cores de uma imagem…": el selector de archivos no se puede manejar sin ventana, así que se le entrega
// una foto hecha en un canvas (atardecer) al <input type=file> escondido con DataTransfer; el Estudio la
// analiza de verdad (fromImage.ts) y muestra el chip "Da imagem" con los visuales que combinan.
// "Gravar vídeo" solo se señala: grabarlo subiría un archivo a Mídias.

/** Foto de atardecer dibujada en la página y entregada al input de archivo del Estudio. */
const FOTO = `const c=document.createElement('canvas'); c.width=640; c.height=360; const g=c.getContext('2d');
const gr=g.createLinearGradient(0,0,0,360); gr.addColorStop(0,'#2a0f4a'); gr.addColorStop(0.45,'#c2410c'); gr.addColorStop(0.7,'#f59e0b'); gr.addColorStop(1,'#1c1917');
g.fillStyle=gr; g.fillRect(0,0,640,360);
const sg=g.createRadialGradient(320,230,10,320,230,120); sg.addColorStop(0,'#fff7d6'); sg.addColorStop(0.3,'#fde68a'); sg.addColorStop(1,'rgba(253,230,138,0)');
g.fillStyle=sg; g.fillRect(0,0,640,360);
g.fillStyle='#120a0a'; g.beginPath(); g.moveTo(0,300); g.quadraticCurveTo(200,250,380,290); g.quadraticCurveTo(520,320,640,280); g.lineTo(640,360); g.lineTo(0,360); g.fill();
const blob=await new Promise(r=>c.toBlob(r,'image/jpeg',0.9)); const f=new File([blob],'por-do-sol.jpg',{type:'image/jpeg'});
const inp=document.querySelector('.est-head input[type=file]'); const dt=new DataTransfer(); dt.items.add(f); inp.files=dt.files;
inp.dispatchEvent(new Event('change',{bubbles:true}));`;

async function slide(op, h, sel, from, to, steps = 6, ms = 70) {
  await op.moveTo(sel, 300);
  for (let i = 1; i <= steps; i++) { await h.setInput(sel, String(+(from + (to - from) * i / steps).toFixed(2))); await h.sleep(ms); }
}
/** Clic en algo del Estudio por su texto. */
const pick = async (op, h, root, re, name) => { await h.tag(root, re, name); await op.click(`[data-cap=${name}]`); };
/** Clic rápido (las miniaturas con shaders hacen lenta la página): el puntero llega y se hace clic por JS. */
const quick = async (op, h, root, re, name) => { await h.tag(root, re, name); await op.moveTo(`[data-cap=${name}]`, 320); await op.js(`document.querySelector('[data-cap=${name}]')?.click()`); };
const waitFor = async (op, h, sel, ms) => { for (let i = 0; i < ms / 150; i++) { if (await op.js(`return !!document.querySelector(${JSON.stringify(sel)})`)) return true; await h.sleep(150); } return false; };
const sl = (h, label, name) => h.tag('.est-sl', `^${label}`, name);

export default {
  id: '11',
  total: 38.5,
  outputs: ['proyector'],
  async prep(op, h) {
    await h.tag('.menu-btn', '^Tema$', 'mTema'); await op.click('[data-cap=mTema]'); await h.sleep(300);
    await op.click('text=Fundos e gerador de fundos…');
    await waitFor(op, h, '.est-open', 5000);
    // Precarga del Estudio (código y shaders): abrir, esperar, cancelar. Al grabar abre en menos de 1 s.
    await op.js(`document.querySelector('.est-open').click()`);
    await waitFor(op, h, '.est', 9000); await h.sleep(1500);
    await op.js(`[...document.querySelectorAll('.est-foot .btn')].find(x=>x.textContent==='Cancelar')?.click()`);
    await h.sleep(500);
    await op.moveTo('.est-open', 300);
  },
  steps: (op, h) => [
    // "O Estúdio de fundos é onde nascem os fundos animados"
    [0.2, 'abre', async () => { await op.click('.est-open'); await waitFor(op, h, '.est', 3000); }, { estudio: '.est' }],
    // Si al aire hay un fondo clásico, el Estudio abre en "Clássicos": se pasa a "Todos" (los 95 visuales).
    [1.5, 'todos', () => pick(op, h, '.est-chips .gen-chip', '^Todos', 'cTodos')],
    // "São noventa e cinco visuais, quarenta e oito acabados e quinze paletas de cores"
    [3.5, 'abas', () => op.moveTo('.est-tabs'), { abas: '.est-tabs' }],
    [4.3, 'rola', async () => { await op.moveTo('.est-grid', 300); await op.js(`document.querySelector('.est-grid').scrollBy({top:800,behavior:'smooth'})`); }, { grade: '.est-grid' }],
    [6.6, 'rola-volta', () => op.js(`document.querySelector('.est-grid').scrollTo({top:0,behavior:'smooth'})`)],
    // "Escolha um visual, troque o acabado e a cor, e ajuste"
    [8.6, 'visual', () => pick(op, h, '.est-card', '^Malha$', 'vMalha'), { palco: '.est-stage' }],
    [9.5, 'aba-acabamento', () => quick(op, h, '.est-tabs button', '^Acabamento', 'tFin')],
    [10.0, 'acabamento', () => quick(op, h, '.est-card', '^Vidro ondulado$', 'fVid')],
    [10.6, 'aba-cor', () => quick(op, h, '.est-tabs button', '^Cor', 'tPal')],
    [11.05, 'cor', () => quick(op, h, '.est-card', '^Dourado$', 'pDour')],
    [11.7, 'brilho', async () => { await sl(h, 'Brilho', 'sBri'); await slide(op, h, '[data-cap=sBri] input', 1, 0.8); }, { ajustes: '.est-sliders' }],
    [12.9, 'olha', () => op.moveTo('.est-stage')],
    // "Tem uma função especial: «Cores de uma imagem»"
    [14.6, 'cores-imagem', async () => { await h.tag('.est-head .btn', '^Cores de uma imagem', 'bImg'); await op.moveTo('[data-cap=bImg]'); }, { img: '[data-cap=bImg]' }],
    // "Escolha uma foto ou um vídeo, e o Avivo tira as cores dela e mostra os visuais que mais combinam"
    [17.3, 'foto', () => op.js(FOTO)],
    [20.6, 'da-imagem', async () => { await waitFor(op, h, '.est-imgchip', 3000); await op.moveTo('.est-imgchip'); }, { daImagem: '.est-imgchip', grade: '.est-grid' }],
    [21.9, 'combina', async () => { await op.js(`document.querySelectorAll('.est-card')[1]?.setAttribute('data-cap','vImg2')`); await op.click('[data-cap=vImg2]'); }],
    // "Os fundos podem seguir a música, pulsar a cada slide e deixar espaço para a letra"
    [22.9, 'musica', async () => { await sl(h, 'Seguir a música', 'sMus'); await slide(op, h, '[data-cap=sMus] input', 0, 0.8); }, { musica: '[data-cap=sMus]' }],
    [24.1, 'mais', () => op.click('.est-more')],
    [24.6, 'pulso', async () => { await sl(h, 'Pulso ao trocar slide', 'sPul'); await slide(op, h, '[data-cap=sPul] input', 0, 0.7); }, { pulso: '[data-cap=sPul]' }],
    [25.8, 'zona', async () => { await sl(h, 'Zona da letra', 'sZona'); await slide(op, h, '[data-cap=sZona] input', 0, 0.6); }, { zona: '[data-cap=sZona]' }],
    // "Você pode colocar o logo da igreja por cima, guardar os favoritos e até gravar o fundo como vídeo em loop"
    [27.9, 'logo', () => pick(op, h, '.est-layer .btn', '^Logo da igreja$', 'lLogo'), { logo: '[data-cap=lLogo]' }],
    [29.7, 'favorito', () => pick(op, h, '.est-actions .btn', '^Favoritar visual$', 'aFav'), { fav: '[data-cap=aFav]' }],
    [31.2, 'gravar', async () => { await h.tag('.est-actions .btn', '^Gravar vídeo', 'aGrav'); await op.moveTo('[data-cap=aGrav]'); }, { gravar: '[data-cap=aGrav]' }],
    // "Os clássicos também estão aqui, no botão Clássicos"
    [33.6, 'classicos', () => pick(op, h, '.est-chips .gen-chip', '^Clássicos', 'cGen'), { classicos: '[data-cap=cGen]' }],
    [35.4, 'aurora', () => pick(op, h, '.est-card', '^Aurora$', 'gAur'), { grade: '.est-grid' }],
    [36.8, 'fim', () => op.moveTo('.est-stage')],
  ],
  async cleanup(op, h) {
    await op.js(`[...document.querySelectorAll('.est-foot .btn')].find(x=>x.textContent==='Cancelar')?.click()`); await h.sleep(400);
    await op.js(`[...document.querySelectorAll('.modal-bg button')].find(b=>b.textContent.trim()==='✕')?.click()`); await h.sleep(300);
  },
  meta: {
    boxes: [
      { key: 'abas', t0: 3.6, t1: 8.5, label: '95 visuais · 48 acabamentos · 15 paletas' },
      { key: 'palco', t0: 8.7, t1: 11.5, label: 'Visual · acabamento · cor', small: true },
      { key: 'ajustes', t0: 11.7, t1: 13.3, label: 'Ajustes', small: true },
      { key: 'img', t0: 14.7, t1: 17.2, label: '“Cores de uma imagem…”' },
      { key: 'daImagem', t0: 20.7, t1: 22.7, label: 'Os visuais que mais combinam' },
      { key: 'musica', t0: 23.0, t1: 24.4, label: 'Seguir a música' },
      { key: 'pulso', t0: 24.7, t1: 25.7, label: 'Pulso a cada slide' },
      { key: 'zona', t0: 25.9, t1: 27.3, label: 'Espaço para a letra' },
      { key: 'logo', t0: 28.0, t1: 29.6, label: 'Logo da igreja' },
      { key: 'fav', t0: 29.8, t1: 31.1, label: 'Favoritos' },
      { key: 'gravar', t0: 31.3, t1: 33.4, label: 'Gravar vídeo em loop' },
      { key: 'classicos', t0: 33.7, t1: 36.6, label: 'Clássicos' },
    ],
    captions: [
      { t0: 0.2, t1: 3.5, html: 'O <b>Estúdio de fundos</b>: onde nascem os fundos animados' },
      { t0: 8.7, t1: 13.9, html: 'Escolha o <b>visual</b>, troque o <b>acabamento</b> e a <b>cor</b>' },
      { t0: 14.0, t1: 22.7, html: '<b>Cores de uma imagem…</b>: as cores de uma foto ou vídeo' },
      { t0: 22.8, t1: 27.4, html: 'Seguir a música · pulso a cada slide · espaço para a letra' },
      { t0: 27.5, t1: 33.5, html: 'Logo por cima · <b>favoritos</b> · gravar como <b>vídeo em loop</b>' },
      { t0: 33.6, t1: 38.0, html: 'Os clássicos estão no botão <b>Clássicos</b>' },
    ],
    heroes: [
      { kind: 'statement', t0: 3.6, t1: 8.5, lines: ['visuais animados'], big: '95', badges: [{ t: 5.5, label: '48 acabamentos' }, { t: 7.2, label: '15 paletas' }] },
      { kind: 'lift', t0: 17.0, t1: 22.6, box: 'img', chips: [
        { t: 17.4, label: 'Foto ou vídeo', value: 'por-do-sol.jpg' },
        { t: 19.3, label: 'Tira as cores', value: 'paleta da imagem' },
        { t: 21.0, label: 'Mostra', value: 'os visuais que combinam' },
      ] },
      { kind: 'chips', t0: 22.8, t1: 27.4, chips: [
        { t: 23.5, label: 'Seguir a música' },
        { t: 24.6, label: 'Pulso a cada slide' },
        { t: 25.8, label: 'Espaço para a letra' },
      ] },
    ],
  },
};
