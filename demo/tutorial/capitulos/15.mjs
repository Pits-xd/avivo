// Capítulo 15: Telão e palco (voz 19,6 s).
// Proyecta "Chuva de Graça" desde el culto: el telão (projetor) muestra la letra con fondo; la tela del palco
// muestra la parte actual, la próxima, el reloj y el aviso del operador ("Repete o coro", botón ♪ Aviso ao palco).
// Al final abre Janelas → Multiview… y se graba también la página /multiview.
// Salidas: proyector → 15-telao.mp4, escenario (ruta real de la tela do palco; /palco no existe) → 15-escenario.mp4,
// multiview → 15-multiview.mp4. El montaje corta a 15-multiview.mp4 desde ~15,4 s.

/** Marca una fila de la lista del culto (columna derecha) por su texto. */
const tagCulto = (op, re, name) => op.js(`const l=[...document.querySelectorAll('.lib-list')].find(x=>x.offsetParent&&x.getBoundingClientRect().x>1200); const e=l&&[...l.querySelectorAll('.lib-row')].find(r=>new RegExp(${JSON.stringify(re)}).test(r.textContent.trim())); if(e) e.setAttribute('data-cap',${JSON.stringify(name)}); return !!e`);

/** Texto de la cabecera AO VIVO (para saber si algo salió al aire). */
const liveTxt = op => op.js(`return [...document.querySelectorAll('span,div')].filter(e=>/^AO VIVO/.test(e.textContent)).map(e=>e.parentElement.textContent).pop() ?? ''`);

/** Duplo clique con el puntero; si el primer clic re-pintó la fila y el doble se perdió, manda el dblclick directo. */
async function dbl(op, sel) {
  const before = await liveTxt(op);
  await op.click(sel, { double: true });
  await new Promise(r => setTimeout(r, 350));
  if ((await liveTxt(op)) === before) await op.js(`document.querySelector(${JSON.stringify(sel)})?.dispatchEvent(new MouseEvent('dblclick',{bubbles:true}))`);
}

export default {
  id: '15',
  total: 21.1,
  outputs: ['proyector', 'escenario', 'multiview'],

  async prep(op, h) {
    // Botones de salida de arriba a la derecha.
    await h.tag('button', '^\\W*Projetor$', 'bProj');
    await h.tag('button', '^\\W*Palco$', 'bPalco');
    // Pestaña "Letras" del culto y sin aviso al palco.
    await op.js(`const t=[...document.querySelectorAll('.ltab')].find(x=>x.offsetParent&&x.getBoundingClientRect().x>1200&&x.textContent.trim()==='Letras'); if(t) t.click();
      document.querySelector('.stagenote-x')?.click();`);
    await tagCulto(op, '^Chuva de Graça', 'sChuva');
    await h.sleep(300);
  },

  steps: (op, h) => [
    [0.3, 'saidas', () => op.moveTo('[data-cap=bProj]'), { projetor: '[data-cap=bProj]', palco: '[data-cap=bPalco]' }],
    // Duplo clique: la música al aire (diapositiva de título) y → a la primera estrofa.
    [2.2, 'musica', () => dbl(op, '[data-cap=sChuva]'), { musica: '[data-cap=sChuva]' }],
    [3.7, 'estrofe', () => op.key('ArrowRight', 'ArrowRight', 39)],
    [5.6, 'palco', () => op.moveTo('[data-cap=bPalco]')],
    // → pasa al coro: en el palco cambian la parte atual y la próxima.
    [9.0, 'coro', () => op.key('ArrowRight', 'ArrowRight', 39)],
    // ♪ Aviso ao palco → "Repete o coro" + Enter (franja amarilla solo en el palco).
    [11.2, 'aviso-btn', async () => { await op.click('.stagenote-btn'); await h.sleep(200); }, { aviso: '.stagenote-btn', avisoPop: '.stagenote-pop' }],
    [12.2, 'digita', async () => { await op.type('Repete o coro', 16); await op.key('Enter', 'Enter', 13); await h.sleep(200); }, { avisoNoAr: '.stagenote' }],
    // Janelas → Multiview (várias saídas numa tela)…
    [14.3, 'janelas', async () => { await h.tag('.menu-btn', '^Janelas$', 'mJ'); await op.click('[data-cap=mJ]'); }],
    [15.2, 'multiview', async () => { await h.tag('.menu-item', '^Multiview', 'iMv'); await op.click('[data-cap=iMv]'); await h.sleep(400); }, { modalMv: '.modal' }],
  ],

  async cleanup(op, h) {
    await op.js(`document.querySelector('.modal-bg')?.dispatchEvent(new MouseEvent('mousedown',{bubbles:true}))`);
    await op.js(`document.querySelector('.stagenote-x')?.click()`);
    await h.sleep(300);
  },

  meta: {
    boxes: [
      { key: 'projetor', t0: 0.4, t1: 2.4, label: 'Projetor' },
      { key: 'palco', t0: 1.2, t1: 2.4, label: 'Palco' },
      { key: 'musica', t0: 2.5, t1: 3.6, label: 'Duplo clique: no ar' },
      { key: 'aviso', t0: 11.4, t1: 12.4, label: 'Aviso ao palco' },
      { key: 'avisoNoAr', t0: 13.2, t1: 14.4, label: 'Só o palco vê' },
      { key: 'modalMv', t0: 15.8, t1: 19.6, label: 'Multiview: todas as saídas numa tela' },
    ],
    captions: [
      { t0: 6.2, t1: 11.2, html: 'Palco: <b>parte atual</b> · <b>próxima</b> · <b>relógio</b>' },
      { t0: 12.4, t1: 14.4, html: 'Mensagem do operador: <b>“Repete o coro”</b>' },
    ],
    heroes: [
      { kind: 'split', t0: 3.6, t1: 5.9, output: 'telao', text: 'Projetor: a letra com o fundo' },
      { kind: 'split', t0: 6.2, t1: 14.4, output: 'escenario', text: 'Palco: *parte* *atual*, próxima e relógio' },
      { kind: 'statement', t0: 15.4, t1: 19.6, lines: ['Todas as saídas', 'numa tela só'], big: 'Multiview', badges: [{ t: 16.0, label: 'Projetor' }, { t: 16.4, label: 'Palco' }, { t: 16.8, label: 'Transmissão' }, { t: 17.2, label: 'Texto' }] },
    ],
  },
};
