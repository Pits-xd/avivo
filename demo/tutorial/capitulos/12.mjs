// Capítulo 12: Mídias (voz 16,2 s).
// Pestañas Vídeo / Imagem / Apres., miniaturas, grupos "Para apresentar" y "Loop / fundo",
// pausar y continuar el video por el menú del botón derecho, y PowerPoint/PDF como slides.
// No guarda nada: el loop se muestra con el menú del video al aire ("Repetir"), sin mover videos de grupo.

/** Clic derecho con el puntero visible (cdp.mjs no lo trae). */
async function rclick(op, sel) {
  const { x, y } = await op.moveTo(sel, 350);
  await op.cdp('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'right', clickCount: 1 });
  await op.cdp('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'right', clickCount: 1 });
}

/** Clic rápido (puntero en 0,3 s) para los ítems de un menú ya abierto: el cursor casi no viaja. */
async function fastClick(op, sel) {
  const { x, y } = await op.moveTo(sel, 300);
  await op.cdp('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', clickCount: 1 });
  await op.cdp('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', clickCount: 1 });
  await new Promise(r => setTimeout(r, 150));
}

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
  id: '12',
  total: 17.7,
  outputs: ['proyector'],

  async prep(op, h) {
    // Contenedor de las pestañas de arriba a la izquierda (Áudio · Vídeo · Imagem · Apres.) para el recuadro.
    await op.js(`const t=[...document.querySelectorAll('.ltab')].find(x=>x.offsetParent&&x.textContent.trim()==='Vídeo'); if(t) t.parentElement.setAttribute('data-cap','abas')`);
  },

  steps: (op, h) => [
    [0.2, 'video', () => op.click('text=Vídeo'), { abas: '[data-cap=abas]' }],
    [1.3, 'imagem', () => op.click('text=Imagem')],
    [2.2, 'apres', () => op.click('text=Apres.')],
    [3.2, 'video2', async () => {
      await op.click('text=Vídeo');
      await h.sleep(250);
      await h.tag('.ml-row', '^.*Aviso da semana', 'aviso');
      await h.tag('.ml-row', '^.*Malha', 'vit');
      await op.moveTo('text=+ Enviar');
    }, { enviar: 'text=+ Enviar' }],
    [5.6, 'miniatura', () => op.moveTo('[data-cap=aviso] .ml-thumb'), { miniatura: '[data-cap=aviso] .ml-thumb' }],
    [7.0, 'grupo-apresentar', () => op.moveTo('.ml-group.present'), { apresentar: '.ml-group.present' }],
    [8.0, 'grupo-loop', () => op.moveTo('.ml-group.loop'), { loop: '.ml-group.loop' }],
    // Duplo clique: el video de loop sale al aire.
    [8.8, 'ao-vivo', () => dbl(op, '[data-cap=vit]'), { vitral: '[data-cap=vit]' }],
    // Menú del video (botón derecho en el panel Vídeo): Pausar / Repetir (✓ = loop).
    [9.75, 'menu', async () => { await rclick(op, '.media-panel'); await h.sleep(150); await h.tag('.rcm-item', 'Repetir', 'rep'); }, { menuVideo: '.rcm', repetir: '[data-cap=rep]' }],
    [10.3, 'pausar', async () => { await h.tag('.rcm-item', '^Pausar', 'pau'); await fastClick(op, '[data-cap=pau]'); }],
    [11.0, 'menu2', async () => { await rclick(op, '.media-panel'); await h.sleep(150); }],
    [11.5, 'continuar', async () => { await h.tag('.rcm-item', '^Tocar', 'toc'); await fastClick(op, '[data-cap=toc]'); }],
    // PowerPoint y PDF: cada página vira un slide.
    [12.2, 'apres2', () => op.click('text=Apres.'), { importar: 'text=+ Importar PowerPoint / PDF' }],
    [13.2, 'ppt', async () => {
      await op.js(`document.querySelector('.pres-list')?.children[0]?.setAttribute('data-cap','ppt')`);
      await op.click('[data-cap=ppt]');
      await h.sleep(400);
    }, { lista: '.pres-list', slides: '.slide-rows' }],
    // Duplo clique sobre la imagen del slide (.srow-txt): al aire. (Clic + Enter falla después del menú del video.)
    [14.6, 'slide2', () => dbl(op, '.slide-rows .srow:nth-child(2) .srow-txt'), { slide2: '.slide-rows .srow:nth-child(2)' }],
  ],

  async cleanup(op, h) {
    // Shift+Esc: también quita el video de base.
    await op.combo('Escape', { shift: true }, 'Escape', 27);
    await h.sleep(400);
    // Deja el panel izquierdo otra vez en Letras (la primera pestaña "Letras" es la de la izquierda).
    await h.tag('.ltab', '^Letras$', 'lLetras');
    await op.click('[data-cap=lLetras]').catch(() => {});
  },

  meta: {
    boxes: [
      { key: 'abas', t0: 0.3, t1: 3.4, label: 'Vídeos · Imagens · Apresentações' },
      { key: 'enviar', t0: 3.9, t1: 5.9, label: 'Arraste os arquivos ou + Enviar' },
      { key: 'miniatura', t0: 6.0, t1: 7.2, label: 'Miniatura' },
      { key: 'apresentar', t0: 7.3, t1: 8.3, label: 'Toca uma vez' },
      { key: 'loop', t0: 8.3, t1: 9.6, label: 'Em loop' },
      { key: 'menuVideo', t0: 10.0, t1: 12.3, label: 'Pausar / Continuar pelo menu', small: true },
      { key: 'importar', t0: 12.6, t1: 14.0, label: 'PowerPoint e PDF' },
      { key: 'slides', t0: 14.2, t1: 16.6, label: 'Cada página vira um slide' },
    ],
    captions: [
      { t0: 6.0, t1: 9.0, html: '<b>Clique</b>: ver na prévia · <b>Duplo clique</b>: ao vivo' },
      { t0: 10.0, t1: 12.4, html: 'Botão direito no vídeo: <b>Pausar</b> · <b>Tocar</b> · <b>Repetir</b>' },
    ],
    heroes: [
      { kind: 'chips', t0: 0.2, t1: 3.6, chips: [{ t: 1.1, label: 'Vídeos' }, { t: 2.0, label: 'Imagens' }, { t: 2.7, label: 'Apresentações' }] },
      { kind: 'split', t0: 9.7, t1: 12.2, output: 'telao', text: 'Vídeo em loop no telão' },
      { kind: 'statement', t0: 12.5, t1: 14.4, lines: ['PowerPoint e PDF', 'viram slides'], big: 'PPT · PDF', badges: [{ t: 12.9, label: 'PowerPoint' }, { t: 13.3, label: 'PDF' }] },
    ],
  },
};
