// Capítulo 9: Temas (voz 22,6 s).
// El editor de temas guarda solo (500 ms después de cada cambio): no hay "Cancelar". Por eso prep() copia
// settings.themes / themeDefaults y cleanup() los devuelve tal cual con PUT /api/settings.
// Ojo: en una página recién abierta la columna derecha está en "Culto" y el menú Tema → Editor de temas solo
// cambia a la pestaña Temas sin abrir el editor (el que escucha el evento aún no existe). Por eso se abre
// antes la pestaña Temas y, si igual no aparece, se usa el botón "Editar" de esa columna.

let snap = null; // copia de los temas antes de grabar (también queda en window.__thSnap)

/** Desliza un range de a pasos, como si se arrastrara. */
async function slide(op, h, sel, from, to, steps = 6, ms = 80) {
  await op.moveTo(sel, 350);
  for (let i = 1; i <= steps; i++) { await h.setInput(sel, String(+(from + (to - from) * i / steps).toFixed(2))); await h.sleep(ms); }
}

async function openEditor(op, h) {
  await op.click('text=Editor de temas (fonte, cores, posição)…');
  for (let i = 0; i < 12; i++) { if (await op.js(`return !!document.querySelector('.te')`)) return; await h.sleep(150); }
  await op.js(`document.querySelector('.col5-edit')?.click()`);
  for (let i = 0; i < 20; i++) { if (await op.js(`return !!document.querySelector('.te')`)) return; await h.sleep(150); }
}

export default {
  id: '09',
  total: 24.1,
  outputs: ['proyector'],
  async prep(op, h) {
    snap = await op.js(`const s=await (await fetch('/api/settings')).json(); window.__thSnap={themes:s.themes??[],themeDefaults:s.themeDefaults??{}}; return JSON.stringify(window.__thSnap)`);
    // Una música al aire (contexto en el telão): A Alegria, Estrofa 1.
    await h.tag('.lib-row', '^A Alegria', 'song'); await op.click('[data-cap=song]'); await h.sleep(800);
    await op.js(`document.querySelectorAll('.slide-rows .srow')[1]?.setAttribute('data-cap','s1')`);
    await op.click('[data-cap=s1]', { double: true }); await h.sleep(800);
    // Precarga del editor y de la lista de fuentes (la primera vez lee ~250 fuentes del sistema y traba ~2 s).
    await h.tag('button', '^Temas$', 'tTemas'); await op.js(`document.querySelector('[data-cap=tTemas]')?.click()`); await h.sleep(500);
    await op.js(`document.querySelector('.col5-edit')?.click()`);
    for (let i = 0; i < 30 && !(await op.js(`return !!document.querySelector('.fp-btn')`)); i++) await h.sleep(200);
    await op.js(`document.querySelector('.fp-btn')?.click()`);
    for (let i = 0; i < 30 && !(await op.js(`return document.querySelectorAll('.fp-opt').length > 20`)); i++) await h.sleep(200);
    await h.sleep(800);
    await op.js(`document.querySelector('.fp-btn')?.click()`); await h.sleep(300);
    await op.js(`document.querySelector('.te-x')?.click()`); await h.sleep(500);
    // Precarga del editor de textos (Novo → Texto) y se cierra sin cambios.
    await h.tag('.menu-btn', '^Novo$', 'mNovo'); await op.js(`document.querySelector('[data-cap=mNovo]').click()`); await h.sleep(300);
    await h.tag('.menu-item', '^Texto$', 'mTexto'); await op.js(`document.querySelector('[data-cap=mTexto]')?.click()`);
    for (let i = 0; i < 30 && !(await op.js(`return !!document.querySelector('.se-ta')`)); i++) await h.sleep(200);
    await op.js(`document.querySelector('.se-bg')?.dispatchEvent(new MouseEvent('mousedown',{bubbles:true}))`); await h.sleep(400);
    // Vuelve a la pestaña Culto: la grabación muestra el paso a Temas.
    await h.tag('button', '^Culto$', 'tCulto'); await op.js(`document.querySelector('[data-cap=tCulto]')?.click()`); await h.sleep(400);
  },
  steps: (op, h) => [
    // "O tema decide como o texto aparece no telão"
    [0.4, 'aba-temas', async () => { await h.tag('button', '^Temas$', 'tTemas'); await op.click('[data-cap=tTemas]'); }, { temas: '.col5' }],
    [2.6, 'miniaturas', () => op.moveTo('.col5')],
    // "Abra o Editor de temas no menu Tema"
    [6.3, 'menu-tema', async () => { await h.tag('.menu-btn', '^Tema$', 'mTema'); await op.click('[data-cap=mTema]'); }, { itemEditor: 'text=Editor de temas (fonte, cores, posição)…' }],
    [7.4, 'abre-editor', () => openEditor(op, h), { editor: '.te' }],
    // "As mudanças aparecem na hora, na prévia": fonte, tamanho, cor, posição
    [9.1, 'fonte', () => op.click('.fp-btn'), { fonte: '.fp-btn', previa: '.te-preview' }],
    [9.95, 'digita-fonte', () => op.type('Georgia', 16)],
    [10.5, 'escolhe-fonte', () => op.key('Enter', 'Enter', 13)],
    [10.9, 'tamanho', async () => { await h.tag('.te-ctl label.te-row', '^Máximo$', 'rMax'); await slide(op, h, '[data-cap=rMax] input[type=range]', 100, 140); }, { tamanho: '[data-cap=rMax]' }],
    [11.9, 'cor', async () => { await op.moveTo('.te-ctl input[type=color]', 300); await h.setInput('.te-ctl input[type=color]', '#ffd166'); }, { cor: '.te-ctl input[type=color]' }],
    [12.6, 'posicao', async () => { await h.tag('.te-seg button', '^Base$', 'vBase'); await op.click('[data-cap=vBase]'); }, { posicao: '[data-cap=vBase]' }],
    // "um tema para as músicas, outro para a Bíblia"
    [13.5, 'padrao', () => op.moveTo('.te-defbar'), { padrao: '.te-defbar' }],
    [15.2, 'amostra-biblia', async () => { await h.tag('.te-samples button', '^Bíblia$', 'smB'); await op.click('[data-cap=smB]'); }],
    // "e até um tema especial para uma música só"
    [16.2, 'fecha-editor', () => op.click('.te-x')],
    [16.9, 'tema-musica', () => op.moveTo('.song-theme'), { porMusica: '.song-theme' }],
    // "E o Texto rápido usa o mesmo editor, para mostrar uma frase na hora"
    [18.0, 'menu-novo', async () => { await h.tag('.menu-btn', '^Novo$', 'mNovo'); await op.click('[data-cap=mNovo]'); }],
    [18.65, 'novo-texto', async () => { await h.tag('.menu-item', '^Texto$', 'mTexto'); await op.click('[data-cap=mTexto]'); }],
    [19.9, 'escreve', async () => { for (let i = 0; i < 15 && !(await op.js(`return !!document.querySelector('.se-ta')`)); i++) await h.sleep(100); await op.click('.se-ta'); await op.type('Bem-vindos à casa do Senhor', 22); }, { textoEd: '.se' }],
    [22.5, 'tema-texto', () => op.moveTo('.se-f-theme'), { temaSel: '.se-f-theme' }],
  ],
  async cleanup(op, h) {
    // Cierra el editor de texto sin guardar ("Há alterações não salvas. Descartar?" → Sim).
    await op.js(`document.querySelector('.se-bg')?.dispatchEvent(new MouseEvent('mousedown',{bubbles:true}))`); await h.sleep(500);
    await op.js(`document.querySelector('.dlg .btn.primary, .dlg .btn.danger')?.click()`); await h.sleep(400);
    await op.js(`document.querySelector('.te-x')?.click()`); await h.sleep(900);
    // Devuelve los temas como estaban.
    const body = snap ?? await op.js(`return window.__thSnap ? JSON.stringify(window.__thSnap) : null`);
    if (body) await op.js(`await fetch('/api/settings',{method:'PUT',headers:{'content-type':'application/json'},body:${JSON.stringify(body)}})`);
  },
  meta: {
    boxes: [
      { key: 'temas', t0: 0.5, t1: 6.2, label: 'Temas', small: true },
      { key: 'itemEditor', t0: 6.4, t1: 7.6, label: 'Tema → Editor de temas…' },
      { key: 'fonte', t0: 9.4, t1: 10.8, label: 'Fonte' },
      { key: 'tamanho', t0: 11.0, t1: 11.8, label: 'Tamanho' },
      { key: 'cor', t0: 12.0, t1: 12.6, label: 'Cor' },
      { key: 'posicao', t0: 12.7, t1: 13.4, label: 'Posição' },
      { key: 'padrao', t0: 13.6, t1: 16.1, label: 'Um tema para músicas, outro para a Bíblia' },
      { key: 'porMusica', t0: 17.0, t1: 18.3, label: 'Tema por música' },
      { key: 'textoEd', t0: 19.8, t1: 22.4, label: 'Texto rápido: o mesmo editor' },
      { key: 'temaSel', t0: 22.5, t1: 24.0, label: 'Tema', small: true },
    ],
    captions: [
      { t0: 0.3, t1: 6.9, html: 'O tema: <b>fonte, tamanho, cores, sombra e posição</b>' },
      { t0: 7.0, t1: 9.7, html: 'Menu <b>Tema</b> → <b>Editor de temas…</b>' },
      { t0: 9.8, t1: 12.6, html: 'As mudanças aparecem <b>na hora</b>, na prévia' },
      { t0: 12.7, t1: 18.4, html: 'Tema para <b>músicas</b>, para a <b>Bíblia</b> e para <b>uma música só</b>' },
      { t0: 18.5, t1: 24.0, html: '<b>Texto rápido</b>: o mesmo editor, para uma frase na hora' },
    ],
    heroes: [
      { kind: 'lift', t0: 9.4, t1: 13.3, box: 'previa', chips: [
        { t: 10.5, label: 'Fonte', value: 'Georgia' },
        { t: 11.3, label: 'Tamanho', value: '140' },
        { t: 12.0, label: 'Cor', value: 'Dourado' },
        { t: 12.7, label: 'Posição', value: 'Base' },
      ] },
      { kind: 'chips', t0: 13.6, t1: 18.3, chips: [
        { t: 13.9, label: 'Músicas' },
        { t: 15.4, label: 'Bíblia' },
        { t: 16.6, label: 'Uma música só' },
      ] },
    ],
  },
};
