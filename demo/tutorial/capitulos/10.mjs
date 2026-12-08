// Capítulo 10: Estilos animados da letra (voz 16,5 s).
// Todo pasa dentro del editor de temas (pestaña Efeitos → Estilo animado → Escolher…), que guarda solo:
// prep() copia los temas y cleanup() los devuelve con PUT /api/settings (no queda ningún estilo elegido).
// La grabación empieza con el editor ya abierto en "Efeitos".

let snap = null;

async function slide(op, h, sel, from, to, steps = 5, ms = 70) {
  await op.moveTo(sel, 300);
  for (let i = 1; i <= steps; i++) { await h.setInput(sel, String(+(from + (to - from) * i / steps).toFixed(2))); await h.sleep(ms); }
}
/** Clic rápido: la galería anima 43 vistas a la vez y la página va lenta; el puntero llega y se hace clic por JS. */
const quick = async (op, sel) => { await op.moveTo(sel, 320); await op.js(`document.querySelector('${sel}')?.click()`); };
/** Clic en un chip de familia de la galería (Todos, Parede de palavras, Luz, Movimento). */
const chip = async (op, h, re, name) => { await h.tag('.tfx-gal .gen-chip', re, name); await quick(op, `[data-cap=${name}]`); };
/** Clic en una tarjeta de estilo por su nombre. */
const card = async (op, h, re, name) => { await h.tag('.tfx-card', re, name); await quick(op, `[data-cap=${name}]`); };
const row = (h, label, name) => h.tag('.te-ctl label.te-row', `^${label}$`, name);

export default {
  id: '10',
  total: 18.0,
  outputs: ['proyector'],
  async prep(op, h) {
    snap = await op.js(`const s=await (await fetch('/api/settings')).json(); window.__thSnap={themes:s.themes??[],themeDefaults:s.themeDefaults??{}}; return JSON.stringify(window.__thSnap)`);
    // Abre el editor (pestaña Temas primero: ver nota en 09.mjs) y va a "Efeitos".
    for (let tries = 0; tries < 3 && !(await op.js(`return !!document.querySelector('.te-preview')`)); tries++) {
      await h.tag('button', '^Temas$', 'tTemas'); await op.js(`document.querySelector('[data-cap=tTemas]')?.click()`); await h.sleep(600);
      await op.js(`document.querySelector('.col5-edit')?.click()`);
      for (let i = 0; i < 25 && !(await op.js(`return !!document.querySelector('.te-preview')`)); i++) await h.sleep(200);
    }
    await op.js(`[...document.querySelectorAll('.te-tabs button')].find(b=>/^Efeitos/.test(b.textContent.trim()))?.click()`);
    await h.sleep(500);
    await op.moveTo('.te-preview', 300);
  },
  steps: (op, h) => [
    // "Dentro do editor de temas, a letra pode ganhar vida"
    [0.3, 'estilo', () => op.moveTo('.te-fxcur'), { fxcur: '.te-fxcur' }],
    [1.4, 'galeria', async () => { await h.tag('.te-mini', '^Escolher', 'bEsc'); await op.click('[data-cap=bEsc]'); }, { galeria: '.te-gallery' }],
    // "São quarenta e três estilos animados em três famílias"
    [3.4, 'todos', async () => { await h.tag('.tfx-gal .gen-chip', '^Todos', 'cTodos'); await op.moveTo('[data-cap=cTodos]'); }, { todos: '[data-cap=cTodos]', grade: '.tfx-grid' }],
    [5.0, 'grade', () => op.moveTo('.tfx-grid')],
    // "paredes de palavras, luz e movimento"
    [6.1, 'paredes', () => chip(op, h, '^Parede de palavras', 'cPar'), { familias: '.tfx-gal .gen-chips' }],
    [7.45, 'luz', () => chip(op, h, '^Luz', 'cLuz')],
    [8.15, 'movimento', () => chip(op, h, '^Movimento', 'cMov')],
    [9.0, 'liquida', () => card(op, h, 'Palavra líquida$', 'fxLiq'), { previa: '.te-preview' }],
    // "Cada um tem intensidade e velocidade, e pode até seguir a música"
    [10.0, 'intensidade', async () => { await h.tag('.te-ctl .te-grp', '^Estilo animado', 'gFx'); await row(h, 'Intensidade', 'rInt'); await slide(op, h, '[data-cap=rInt] input[type=range]', 0.6, 1); }, { ctlFx: '[data-cap=gFx]' }],
    [10.9, 'velocidade', async () => { await row(h, 'Velocidade', 'rVel'); await slide(op, h, '[data-cap=rVel] input[type=range]', 1, 1.8); }],
    [12.0, 'musica', async () => { await row(h, 'Seguir música', 'rMus'); await slide(op, h, '[data-cap=rMus] input[type=range]', 0, 0.6); }, { musica: '[data-cap=rMus]' }],
    // "Escolha na galeria e veja o resultado na hora"
    [13.3, 'paredes2', () => chip(op, h, '^Parede de palavras', 'cPar')],
    [13.9, 'espiral', () => card(op, h, 'Espiral de palavras$', 'fxEsp')],
    [14.7, 'luz2', () => chip(op, h, '^Luz', 'cLuz')],
    [15.3, 'neon', () => card(op, h, 'Neon$', 'fxNeon')],
    [16.2, 'resultado', () => op.moveTo('.te-preview'), { previa: '.te-preview' }],
  ],
  async cleanup(op, h) {
    await op.js(`document.querySelector('.te-x')?.click()`); await h.sleep(900);
    const body = snap ?? await op.js(`return window.__thSnap ? JSON.stringify(window.__thSnap) : null`);
    if (body) await op.js(`await fetch('/api/settings',{method:'PUT',headers:{'content-type':'application/json'},body:${JSON.stringify(body)}})`);
  },
  meta: {
    boxes: [
      { key: 'fxcur', t0: 0.3, t1: 1.4, label: 'Estilo animado', small: true },
      { key: 'galeria', t0: 1.6, t1: 3.3, label: 'Galeria de estilos' },
      { key: 'todos', t0: 3.4, t1: 6.5, label: '43 estilos' },
      { key: 'familias', t0: 6.6, t1: 9.4, label: 'Paredes · Luz · Movimento' },
      { key: 'ctlFx', t0: 9.8, t1: 13.3, label: 'Intensidade e velocidade' },
      { key: 'previa', t0: 16.1, t1: 17.8, label: 'O resultado na hora', small: true },
    ],
    captions: [
      { t0: 0.2, t1: 3.3, html: 'No editor de temas, a letra <b>ganha vida</b>' },
      { t0: 3.4, t1: 9.5, html: '<b>43 estilos</b>: paredes de palavras, luz e movimento' },
      { t0: 9.6, t1: 13.5, html: '<b>Intensidade</b>, <b>velocidade</b> e <b>seguir a música</b>' },
      { t0: 13.6, t1: 17.8, html: 'Escolha na galeria: o resultado aparece <b>na hora</b>' },
    ],
    heroes: [
      { kind: 'statement', t0: 3.4, t1: 6.5, lines: ['estilos animados'], big: '43', badges: [{ t: 5.6, label: '3 famílias' }] },
      { kind: 'chips', t0: 6.6, t1: 9.5, chips: [
        { t: 6.8, label: 'Paredes de palavras' },
        { t: 8.1, label: 'Luz' },
        { t: 8.6, label: 'Movimento' },
      ] },
      { kind: 'lift', t0: 9.8, t1: 13.4, box: 'ctlFx', chips: [
        { t: 10.2, label: 'Intensidade', value: '100%' },
        { t: 10.9, label: 'Velocidade', value: '1,8×' },
        { t: 12.4, label: 'Seguir a música', value: '60%' },
      ] },
    ],
  },
};
