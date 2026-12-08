// Capítulo 2 · Instalar e configurar (voz 37,9 s).
// La parte de instalar (0–11 s) y la de actualizaciones (30,8–37,9 s) no se pueden grabar: el operador queda
// quieto y el montaje las cubre con gráficos (heroes 'statement'). Solo se graba el asistente "Configuração inicial".
// Ojo: el asistente tiene 11 pasos (la voz dice "oito"); por eso ningún texto en pantalla dice el número.
// Se navega con los puntos de arriba (no con "Próximo", que guarda ajustes) y se cierra con "Pular configuração"
// (solo escribe setupDone: true, que ya está en true en el Avivo de prueba).
export default {
  id: '02',
  total: 39.4,
  outputs: [],

  async prep(op, h) {
    // Sin micrófono en Chrome sin ventana aparece un error (y en español): se oculta solo para la toma.
    await op.js(`if(!document.getElementById('cap-hide')){const s=document.createElement('style');s.id='cap-hide';s.textContent='.mic-note.err{display:none!important}';document.head.appendChild(s)}`);
    await h.sleep(300);
  },

  steps: (op, h) => [
    // 0–11,3 s: instalar (montaje). El operador queda quieto.
    [11.5, 'abre-asistente', () => op.js(`window.dispatchEvent(new Event('avivo:open-setup'))`), { wizard: '.sw' }],
    [14.1, 'pasos', () => op.moveTo('.sw-dots', 500), { dots: '.sw-dots' }],
    [16.4, 'idioma', () => op.moveTo('.sw-body .sw-themes', 500), { idioma: '.sw-body .sw-themes' }],
    [18.3, 'telas', () => op.click('.sw-dots button[title="Telas"]'), { telas: '.sw-body' }],
    [20.1, 'abrir-projetor', () => op.moveTo('.sw-body .sw-col .btn.primary', 500)],
    [21.3, 'palco-obs', () => op.moveTo('.sw-side', 500), { side: '.sw-side' }],
    [23.1, 'microfone', () => op.click('.sw-dots button[title="Microfone"]'), { mic: '.sw-body .sw-col' }],
    [24.0, 'mic-select', () => op.moveTo('.sw-body select', 500)],
    [26.1, 'fecha-asistente', () => op.click('.sw-skip')],
    [27.3, 'menu-ajuda', async () => { await h.tag('.menu-btn', '^Ajuda$', 'mH'); await op.click('[data-cap=mH]'); }],
    [28.0, 'config-inicial', () => op.moveTo('text=Configuração inicial…', 500), { ajuda: 'text=Configuração inicial…' }],
    [30.7, 'cierra-ajuda', () => op.click('[data-cap=mH]')],
    // 30,8–37,9 s: se actualiza solo (montaje). El operador queda quieto.
  ],

  async cleanup(op, h) {
    // Si el asistente siguiera abierto, se cierra; y se quita el estilo de la toma.
    await op.js(`document.querySelector('.sw-skip')?.click(); document.getElementById('cap-hide')?.remove(); const m=document.querySelector('.menu-btn.on'); if(m) m.click();`);
    await h.sleep(300);
  },

  meta: {
    boxes: [
      { key: 'wizard', t0: 12.2, t1: 14.0, label: 'Configuração inicial' },
      { key: 'dots', t0: 14.2, t1: 16.2, label: 'Passos rápidos', small: 'todos podem ser pulados' },
      { key: 'idioma', t0: 16.3, t1: 18.2, label: 'Primeiro: o idioma' },
      { key: 'telas', t0: 18.6, t1: 21.1, label: 'Telas: telão, palco e transmissão' },
      { key: 'side', t0: 21.2, t1: 23.0, label: 'Palco e OBS', small: 'abrem pelo menu Janelas' },
      { key: 'mic', t0: 23.3, t1: 25.9, label: 'Microfone para a voz' },
      { key: 'ajuda', t0: 28.2, t1: 30.6, label: 'Ajuda → Configuração inicial…' },
    ],
    captions: [
      { t0: 11.3, t1: 14.1, html: 'Na primeira vez: <b>Configuração inicial</b>' },
      { t0: 26.1, t1: 30.6, html: 'Mudou de ideia? Está sempre em <b>Ajuda</b>' },
    ],
    heroes: [
      { kind: 'statement', t0: 0.2, t1: 6.4, lines: ['Entre na página do Avivo e clique em'], big: 'Baixar', bigT: 3.2,
        badges: [{ t: 4.8, label: 'Windows' }, { t: 5.6, label: 'Mac' }] },
      { kind: 'image', t0: 6.4, t1: 11.2, src: 'demo/capturas/instalador-windows.png', title: 'Abra o instalador e *pronto*',
        tags: [{ t: 8.4, label: 'Pronto em segundos', x: 1380, y: 880 }] },
      { kind: 'statement', t0: 30.8, t1: 39.2, lines: ['O Avivo se atualiza'], big: 'sozinho', bigT: 31.9,
        badges: [{ t: 33.4, label: 'Versão nova' }, { t: 35.1, label: 'Pela internet' }, { t: 36.4, label: 'Sem baixar de novo' }] },
    ],
  },
};
