// Capítulo 3 · A tela do operador (voz 31,7 s).
// Señala los paneles, arrastra una borda y la devuelve, oculta "Músicas", mueve "Slides" y vuelve todo con
// Janelas → "Restaurar layout (tamanho, ordem e painéis)" (el aviso dice "Painéis no tamanho e ordem originais").
// Termina con Ctrl+= / Ctrl+- y vuelve a la escala automática con Ctrl+0.
// Nota: en el diseño real el Culto está en la columna derecha (abajo) y el centro grande es el monitor "AO VIVO";
// las cajas nombran lo que se ve, sin decir izquierda/derecha.
const ctrl = (op, k, code, kc, n = 1, gap = 180) => (async () => { for (let i = 0; i < n; i++) { await op.combo(k, { ctrl: true }, code, kc); await new Promise(r => setTimeout(r, gap)); } })();
const mais = (op, n) => ctrl(op, '=', 'Equal', 187, n);
const menos = (op, n) => ctrl(op, '-', 'Minus', 189, n);

export default {
  id: '03',
  total: 33.2,
  outputs: ['proyector'],

  async prep(op, h) {
    // Una música del culto en los slides y su primera estrofa al aire, para que todos los paneles tengan algo.
    await h.tag('.col4 .lib-list .lib-row', '^Chuva de Graça', 'pl1');
    await op.click('[data-cap=pl1]'); await h.sleep(700);
    await h.tag('.col2 .srow', '^Estrofa 1', 's1');
    await op.click('[data-cap=s1]', { double: true }); await h.sleep(700);
    await op.js(`const c=document.getElementById('__cur'); if(c) c.style.transform='translate(1100px,560px)'`);
  },

  steps: (op, h) => [
    [3.1, 'esquerda', () => op.moveTo('.col1 .lib-list', 500), { left: '.col1' }],
    [4.5, 'biblia', () => op.moveTo('.bible-btn', 450), { biblia: '.bible-btn' }],
    [6.1, 'culto', () => op.moveTo('.col4 .lib-list', 450), { culto: '.col4 .lib-list' }],
    [7.3, 'slides', () => op.moveTo('.col2 .slide-rows', 450), { slides: '.col2' }],
    [9.2, 'no-ar', () => op.moveTo('.col3 .live-wrap', 500), { noar: '.col3 .live-wrap' }],
    // Arrastrar la borda entre Músicas y Slides, y devolverla.
    [13.2, 'arrasta', async () => { const r = await op.rect('.splitter'); await op.drag('.splitter', { x: r.x + 4 + 160, y: r.y + 420 }, 240); }, { splitter: '.splitter' }],
    [14.5, 'devolve', async () => { const r = await op.rect('.splitter'); await op.drag('.splitter', { x: r.x + 4 - 160, y: r.y + 420 }, 240); }, { ocultar: '.col1 .ph-x' }],
    // Ocultar y cambiar el orden.
    [15.8, 'oculta', () => op.click('.col1 .ph-x')],
    [16.7, 'grip', () => op.click('.col2 .ph-grip'), { grip: '.col2 .ph-grip' }],
    [17.4, 'move', () => op.click('text=Mover para a direita ▶'), { ordem: '.col2' }],
    // Volver al normal: Janelas → Restaurar layout.
    [19.6, 'janelas', async () => { await h.tag('.menu-btn', '^Janelas$', 'mJ'); await op.click('[data-cap=mJ]'); }],
    [20.6, 'restaurar', () => op.moveTo('text=Restaurar layout (tamanho, ordem e painéis)', 600), { restaurar: 'text=Restaurar layout (tamanho, ordem e painéis)' }],
    [22.2, 'clica-restaurar', () => op.click('text=Restaurar layout (tamanho, ordem e painéis)'), { aviso: '.toast' }],
    [24.6, 'centro', () => op.moveTo('.col3 .live-wrap', 600)],
    // Tamaño de la interfaz: Ctrl + / Ctrl −, y vuelta a automático (Ctrl 0).
    [28.0, 'aumenta', () => mais(op, 3)],
    [28.9, 'diminui', () => menos(op, 6)],
    [29.8, 'ctrl-mais', () => mais(op, 3)],
    [30.6, 'ctrl-menos', () => menos(op, 2)],
    [32.2, 'auto', () => op.combo('0', { ctrl: true }, 'Digit0', 48)],
  ],

  async cleanup(op, h) {
    // Escala automática y diseño original (la toma corre en un Chrome con perfil nuevo, pero por si acaso).
    await op.combo('0', { ctrl: true }, 'Digit0', 48);
    await op.js(`localStorage.removeItem('avivo.layout'); window.dispatchEvent(new Event('avivo:layout-reset')); const m=document.querySelector('.menu-btn.on'); if(m) m.click(); document.querySelector('.ph-menu') && document.body.click();`);
    await h.sleep(300);
  },

  meta: {
    boxes: [
      { key: 'left', t0: 3.2, t1: 5.6, label: 'Músicas e Bíblia' },
      { key: 'biblia', t0: 4.7, t1: 5.7, label: 'Bíblia', small: 'Ctrl+B' },
      { key: 'culto', t0: 6.3, t1: 7.4, label: 'Culto do dia' },
      { key: 'slides', t0: 7.5, t1: 9.2, label: 'Slides da música escolhida' },
            { key: 'splitter', t0: 13.9, t1: 15.8, label: 'Arraste a borda', small: 'duplo clique: tamanho original' },
      { key: 'ocultar', t0: 16.0, t1: 16.9, label: 'Esconder painel', small: '✕ no canto do painel' },
      { key: 'ordem', t0: 18.0, t1: 19.4, label: 'Mudar a ordem' },
      { key: 'restaurar', t0: 21.0, t1: 22.4, label: 'Janelas → Restaurar layout' },
      { key: 'aviso', t0: 22.6, t1: 24.6, label: 'Painéis no tamanho e ordem originais' },
    ],
    captions: [
      { t0: 0.3, t1: 3.0, html: 'A <b>tela do operador</b>: daqui você comanda tudo' },
      { t0: 12.5, t1: 15.8, html: 'Os painéis se ajustam: <b>arraste a borda</b>' },
      { t0: 24.8, t1: 28.0, html: 'O tamanho da interface se adapta à tela <b>sozinho</b>' },
      { t0: 32.0, t1: 33.2, html: '<kbd>Ctrl</kbd> <kbd>0</kbd> volta ao automático' },
    ],
    heroes: [
      { kind: 'lift', t0: 9.4, t1: 12.3, box: 'noar', chips: [{ t: 10.3, label: 'o que vai pro telão', value: 'Ao vivo' }, { t: 11.4, label: 'agora', value: 'No ar' }] },
      { kind: 'keys', t0: 28.0, t1: 30.5, label: 'Aumentar', keys: ['Ctrl', '+'] },
      { kind: 'keys', t0: 30.5, t1: 31.9, label: 'Diminuir', keys: ['Ctrl', '−'] },
    ],
  },
};
