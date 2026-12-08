// Capítulo 14: Rótulos (voz 11,5 s).
// Ferramentas → Rótulos para a transmissão…: los rótulos ya preparados (nome e função) y ▶ para ponerlos al aire;
// después, en el panel Rótulos de la derecha, un clic coloca y otro tira.
// El rótulo solo sale en la transmisión (/livestream, /obs, /rotulo), no en el telão: se graba /livestream
// (archivo 14-livestream.mp4). Debajo va un video de loop para que el rótulo no quede sobre negro.
// Nota: ▶ del editor vuelve a guardar el mismo rótulo (sin cambios); el panel de la derecha no guarda nada.

export default {
  id: '14',
  total: 13.0,
  outputs: ['livestream'],

  async prep(op, h) {
    // Video de loop al aire como fondo de la transmisión.
    await op.click('text=Vídeo'); await h.sleep(500);
    await h.tag('.ml-row', 'Barras de brilho', 'bgv');
    await op.click('[data-cap=bgv]', { double: true }); await h.sleep(600);
    // Si el doble clic se perdió (la fila se re-pinta con el primer clic), dblclick directo.
    const vivo = await op.js(`return !!document.querySelector('.vid-ctl')`);
    if (!vivo) await op.js(`document.querySelector('[data-cap=bgv]')?.dispatchEvent(new MouseEvent('dblclick',{bubbles:true}))`);
    await h.sleep(800);
    // Panel izquierdo otra vez en Letras.
    await h.tag('.ltab', '^Letras$', 'lLetras'); await op.click('[data-cap=lLetras]');
    // Sin rótulo al aire al empezar.
    await op.js(`document.querySelector('.rdock-row.on')?.click()`);
    await h.sleep(400);
  },

  steps: (op, h) => [
    [0.1, 'ferramentas', async () => { await h.tag('.menu-btn', '^Ferramentas$', 'mF'); await op.click('[data-cap=mF]'); }],
    [1.0, 'item', async () => { await h.tag('.menu-item', '^Rótulos para a transmissão', 'iRot'); await op.moveTo('[data-cap=iRot]', 500); }, { itemRot: '[data-cap=iRot]' }],
    [1.6, 'abre', async () => { await op.click('[data-cap=iRot]'); await h.sleep(400); }, { modal: '.modal', listaModal: '.lt-list' }],
    // ▶ en "Pr. João Silva": al aire mientras se oye "o nome do pregador".
    [3.6, 'pregador', async () => { await op.click('.lt-list .lt-row:nth-child(1) .lt-go'); await h.sleep(200); },
      { nome: 'text=Nome (em destaque)', funcao: 'text=Linha de cima', previa: '.lt-prev' }],
    [5.0, 'ministerio', () => op.click('.lt-list .lt-row:nth-child(2) .lt-go')],
    [6.5, 'fecha', () => op.click('.modal header .btn.icon')],
    // Panel Rótulos: el que está al aire se tira con un clic.
    [7.3, 'lista', async () => { await op.moveTo('.rdock-list'); await op.js(`document.querySelector('.rdock-row.on')?.setAttribute('data-cap','rOn')`); }, { lista: '.rdock-list' }],
    [7.9, 'tira-ministerio', () => op.click('[data-cap=rOn]')],
    // Un clic coloca…
    [8.9, 'coloca', async () => {
      await h.tag('.rdock-row', 'Maria Aparecida', 'rMa');
      await op.click('[data-cap=rMa]'); await h.sleep(200);
    }, { noar: '.rdock-onair', rotulo: '[data-cap=rMa]' }],
    // …y otro tira.
    [10.4, 'tira', () => op.click('[data-cap=rMa]')],
  ],

  async cleanup(op, h) {
    await op.js(`document.querySelector('.modal-bg')?.dispatchEvent(new MouseEvent('mousedown',{bubbles:true}))`);
    await op.js(`document.querySelector('.rdock-row.on')?.click()`);
    await h.sleep(300);
    // Shift+Esc: también quita el video de base.
    await op.combo('Escape', { shift: true }, 'Escape', 27);
  },

  meta: {
    boxes: [
      { key: 'itemRot', t0: 1.0, t1: 1.9, label: 'Ferramentas → Rótulos para a transmissão…', small: true },
      { key: 'listaModal', t0: 2.2, t1: 3.6, label: 'Rótulos prontos' },
      { key: 'nome', t0: 3.9, t1: 5.2, label: 'Nome' },
      { key: 'funcao', t0: 5.2, t1: 6.5, label: 'Função' },
      { key: 'lista', t0: 7.3, t1: 8.9, label: 'Prepare antes' },
      { key: 'rotulo', t0: 9.3, t1: 11.6, label: 'Um clique no ar · outro tira' },
    ],
    captions: [
      { t0: 2.4, t1: 6.5, html: 'Só na transmissão: <b>OBS</b> e <b>live stream</b> · o telão da igreja não mostra' },
    ],
    heroes: [
      { kind: 'lift', t0: 3.9, t1: 6.4, box: 'nome', chips: [{ t: 4.3, label: 'Nome', value: 'Pr. João Silva' }, { t: 4.8, label: 'Função', value: 'Escola Dominical' }, { t: 5.7, label: 'Nome', value: 'Ministério Avivar' }] },
      { kind: 'chips', t0: 9.2, t1: 12.6, chips: [{ t: 9.5, label: '1 clique: no ar' }, { t: 11.0, label: 'Outro clique: sai' }] },
    ],
  },
};
