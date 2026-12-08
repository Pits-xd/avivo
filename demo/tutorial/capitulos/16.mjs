// Capítulo 16: Links e conexões (voz 17,28 s).
// Janelas → "Links na rede…": endereço por saída, QR do palco y la pista del OBS. Se graba también /escenario
// (lo mismo que abre el link /l/palco) para mostrar "el otro aparato" en el montaje.
const L = 'text=Links na rede (projeção, palco, texto, imagens, vídeos)…';
const FECHA = '.modal header .btn.ghost.icon';

// Nombres de los links por defecto vienen en español (src/shared/links.ts): se pasan a portugués en la app de prueba.
const PT = { 'Proyección': 'Projeção', 'Solo texto': 'Só texto', 'Solo imágenes': 'Só imagens', 'Solo videos': 'Só vídeos', 'Live stream': 'Transmissão' };

// Marca filas y botones del diálogo de links (se vuelven a crear cada vez que se abre).
const TAGS = `const rows=[...document.querySelectorAll('.link-row')];
const by=s=>rows.find(r=>(r.querySelector('.link-url')?.textContent||'').endsWith('/l/'+s));
const p=by('palco'), t=by('texto');
if(p){p.setAttribute('data-cap','rowPalco'); p.querySelector('.link-url')?.setAttribute('data-cap','urlPalco');
  [...p.querySelectorAll('button')].find(b=>b.textContent.trim()==='QR')?.setAttribute('data-cap','qrPalco');}
if(t){t.setAttribute('data-cap','rowTexto'); t.querySelector('.link-url')?.setAttribute('data-cap','urlTexto');}
[...document.querySelectorAll('.links-panel > .dim')].find(d=>/localhost/.test(d.textContent))?.setAttribute('data-cap','dicaObs');
return {palco:!!p, texto:!!t}`;

export default {
  id: '16',
  total: 18.8,
  outputs: ['escenario'],
  async prep(op, h) {
    // 1) Una canción al aire, para que el palco (y el link /l/palco) muestre letra de verdad.
    const ok = await h.tag('.lib-list .lib-row', '^(Grande é o Senhor|Santo, Santo, Santo|Ágape|Quão grande é o meu Deus)', 'song');
    const sel = ok ? '[data-cap=song]' : '.lib-list .lib-row';
    await op.js(`document.querySelector(${JSON.stringify(sel)})?.scrollIntoView({block:'center'})`); await h.sleep(300);
    await op.click(sel);
    await h.sleep(700);
    await op.js(`const r=document.querySelectorAll('.slide-rows .srow'); (r[1]||r[0])?.setAttribute('data-cap','s1')`);
    await op.click('[data-cap=s1]', { double: true }); // doble clic = al aire
    await h.sleep(500);
    // 2) Nombres de los links en portugués (queda guardado en la app de prueba).
    await h.tag('.menu-btn', '^Janelas$', 'mJ');
    await op.click('[data-cap=mJ]'); await h.sleep(300);
    await op.click(L); await h.sleep(1200);
    await op.js(`document.querySelectorAll('.link-row').forEach((r,i)=>r.querySelector('input')?.setAttribute('data-cap','ln'+i))`);
    const names = await op.js(`return [...document.querySelectorAll('.link-row')].map(r=>r.querySelector('input')?.value)`);
    for (const [i, n] of (names ?? []).entries()) {
      if (PT[n]) { await h.setInput(`[data-cap=ln${i}]`, PT[n]); await h.sleep(200); }
    }
    await h.sleep(1000); // el diálogo guarda medio segundo después
    await op.click(FECHA); await h.sleep(400);
    await op.moveTo('.lib-list', 300);
  },
  steps: (op, h) => [
    [0.4, 'projetor', () => op.moveTo('text=▣ Projetor')],
    [1.3, 'palco', () => op.moveTo('text=♪ Palco')],
    [3.2, 'menu-janelas', () => op.click('[data-cap=mJ]')],
    [4.15, 'item-links', () => op.moveTo(L), { linksItem: L }],
    [4.85, 'abre-links', async () => { await op.click(L); await h.sleep(400); await op.js(TAGS); }],
    [6.6, 'endereco-base', () => op.moveTo('.links-panel .row'), { modal: '.modal' }],
    [7.3, 'url-palco', () => op.moveTo('[data-cap=urlPalco]'), { palco: '[data-cap=rowPalco]' }],
    [8.5, 'qr-palco', () => op.click('[data-cap=qrPalco]'), { qrBtn: '[data-cap=qrPalco]' }],
    [9.45, 'qr-img', () => op.moveTo('.link-row img[alt=QR]'), { qr: '.link-row img[alt=QR]' }],
    [12.9, 'url-texto', async () => { await op.js(`document.querySelector('[data-cap=rowTexto]')?.scrollIntoView({block:'center',behavior:'smooth'})`); await h.sleep(400); await op.moveTo('[data-cap=urlTexto]'); }, { texto: '[data-cap=rowTexto]' }],
    [14.4, 'dica-obs', async () => { await op.js(`document.querySelector('[data-cap=dicaObs]')?.scrollIntoView({block:'center',behavior:'smooth'})`); await h.sleep(400); await op.moveTo('[data-cap=dicaObs]'); }, { obs: '[data-cap=dicaObs]' }],
    [17.4, 'fecha', () => op.click(FECHA)],
  ],
  async cleanup(op, h) {
    await op.js(`document.querySelector(${JSON.stringify(FECHA)})?.click()`);
    await h.esc(); // quita la canción del aire
  },
  meta: {
    boxes: [
      { key: 'linksItem', t0: 4.15, t1: 5.1, label: 'Janelas → Links na rede…' },
      { key: 'palco', t0: 7.3, t1: 8.5, label: 'Um endereço para cada saída' },
      { key: 'qr', t0: 9.4, t1: 12.7, label: 'QR: abra no celular, TV ou tablet' },
      { key: 'texto', t0: 12.9, t1: 14.3, label: 'Só texto: a letra', small: true },
      { key: 'obs', t0: 14.4, t1: 17.3, label: 'OBS: fonte de navegador' },
    ],
    captions: [
      { t0: 0.1, t1: 4.8, html: 'Telão ou palco em <b>outro aparelho</b>' },
      { t0: 6.0, t1: 8.7, html: 'Cada saída tem <b>seu endereço</b> na rede' },
      { t0: 8.8, t1: 12.7, html: 'Abra no navegador: <b>sem instalar nada</b>' },
      { t0: 12.9, t1: 17.3, html: 'No OBS: <b>fonte de navegador</b>' },
    ],
    heroes: [
      { kind: 'lift', t0: 6.0, t1: 8.7, box: 'palco', chips: [
        { t: 6.3, label: 'Projeção', value: '/l/proyeccion' },
        { t: 7.0, label: 'Palco', value: '/l/palco' },
        { t: 7.6, label: 'Só texto', value: '/l/texto' },
      ] },
      { kind: 'split', t0: 8.8, t1: 12.7, output: 'escenario', text: 'O mesmo palco, no navegador da TV' },
      { kind: 'statement', t0: 12.9, t1: 17.3, lines: ['O mesmo link', 'vai para o OBS'], big: 'Fonte de navegador', badges: [{ t: 15.1, label: 'OBS' }, { t: 16.0, label: 'Sem instalar nada' }] },
    ],
  },
};
