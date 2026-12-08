// Capítulo 19b: Sala, el celular (390×844), con la misma voz que 19.mjs (16,00 s).
// Necesita la sala de mentira recién arrancada: node scripts/sala-mock.mjs 8788 --demo
// (sala 123456 con un anfitrión de mentira que responde a los pedidos). Grabar 19b ANTES que 19.
// En el celular, tocar un campo esconde la barra de abajo ('.sr.typing'): por eso se suelta el foco después de escribir.
// Toque rápido: el cursor se desliza 350 ms y se toca (el clic normal tarda ~0,9 s y aquí la voz va rápido).
const tab = name => `[data-cap=tab-${name}]`;

export default {
  id: '19b',
  total: 17.5,
  outputs: [],
  page: '/sala?c=123456&p=' + encodeURIComponent('http://localhost:8788'),
  viewport: { w: 390, h: 844 },
  async prep(op, h) {
    // Espera a que entre a la sala y marca las pestañas.
    for (let i = 0; i < 30; i++) {
      if (await op.js(`return !!document.querySelector('.sr-tabs')`)) break;
      await h.sleep(300);
    }
    for (const [re, n] of [['^Ao vivo$', 'vivo'], ['^Músicas$', 'musicas'], ['^Bíblia$', 'biblia'], ['^Mídias$', 'midias'], ['^Temas$', 'temas'], ['^Avisos$', 'avisos']]) {
      await h.tag('.sr-tabs button', re, `tab-${n}`);
    }
    await op.click(tab('vivo'));
    await op.js(`document.querySelector('.sr-main').scrollTop=0`);
    await op.moveTo('.sr-now', 300);
  },
  steps: (op, h) => {
    const tap = async (sel, ms = 350) => {
      const { x, y } = await op.moveTo(sel, ms);
      await op.cdp('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', clickCount: 1 });
      await op.cdp('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', clickCount: 1 });
    };
    return [
      [0.2, 'ao-vivo', () => op.moveTo('.sr-now', 400), { aoVivo: '.sr-now' }],
      // Culto de hoy → primera entrada al aire (si el mock ya tenía algo al aire, toca el primer slide).
      [1.4, 'culto', async () => { const has = await op.js(`return !!document.querySelector('.sr-list .sr-row')`); await op.click(has ? '.sr-list .sr-row' : '.sr-slide'); }, { culto: '.sr-main' }],
      [3.0, 'segue', () => op.moveTo('.sr-text', 500)],
      [10.55, 'proximo', () => tap('.sr-nav .next'), { proximo: '.sr-nav .next' }],
      [11.15, 'proximo2', () => tap('.sr-nav .next')],
      [11.7, 'tab-musicas', () => tap(tab('musicas')), { tabs: '.sr-tabs' }],
      [12.1, 'musica', async () => {
        await op.js(`const l=[...document.querySelectorAll('.sr-list')].pop(); const r=l?.querySelectorAll('.sr-row')[1]||l?.querySelector('.sr-row'); if(r){r.setAttribute('data-cap','song2'); r.scrollIntoView({block:'center'});}`);
        await tap('[data-cap=song2]', 300);
      }, { musica: '[data-cap=song2]' }],
      [12.65, 'tab-biblia', async () => { await tap(tab('biblia')); await op.js(`document.querySelector('.sr-main').scrollTop=0`); }],
      [13.0, 'digita-ref', async () => {
        await tap('form.sr-search input', 250);
        await op.type('jo 3 16', 24);
        await op.js(`document.querySelector('form.sr-search')?.requestSubmit(); document.activeElement?.blur()`);
      }, { biblia: 'form.sr-search' }],
      [13.8, 'tab-midias', () => tap(tab('midias'))],
      [14.3, 'tab-temas', () => tap(tab('temas'))],
      [15.2, 'tab-avisos', () => tap(tab('avisos'))],
      [15.8, 'passar-avisos', () => tap('.sr-ann .sr-go'), { avisos: '.sr-ann' }],
      [16.6, 'repouso', () => op.moveTo('.sr-now', 500)],
    ];
  },
  meta: {
    pair: '19', // el Operador, mismo tiempo de voz
    boxes: [
      { key: 'aoVivo', t0: 0.2, t1: 3.9, label: 'O que está no telão agora' },
      { key: 'proximo', t0: 10.55, t1: 11.6, label: 'Passar os slides' },
      { key: 'musica', t0: 12.1, t1: 12.6, label: 'Músicas', small: true },
      { key: 'biblia', t0: 13.0, t1: 13.7, label: 'Versículos: “jo 3 16”', small: true },
      { key: 'tabs', t0: 13.8, t1: 15.7, label: 'Ao vivo · Músicas · Bíblia · Mídias · Temas · Avisos' },
      { key: 'avisos', t0: 15.8, t1: 16.9, label: 'Mandar avisos' },
    ],
    captions: [
      { t0: 9.95, t1: 16.0, html: 'Slides, músicas, versículos, mídias, temas e <b>avisos</b>' },
    ],
    heroes: [
      { kind: 'chips', t0: 10.6, t1: 16.0, chips: [
        { t: 10.64, label: 'Slides' }, { t: 12.08, label: 'Músicas' }, { t: 12.72, label: 'Versículos' },
        { t: 13.84, label: 'Mídias' }, { t: 14.32, label: 'Temas' }, { t: 15.44, label: 'Avisos' },
      ] },
    ],
  },
};
