// Capítulo 19: Sala, el celular como control (voz 16,00 s). Parte del Operador; el celular está en 19b.mjs (misma voz).
// Necesita la sala de mentira: node scripts/sala-mock.mjs 8788 --demo  (8788 y no 8787: en este PC el 8787 lo usa wrangler)  (sala 123456, clave de anfitrión "demo").
// prep conecta este Avivo de prueba como anfitrión de esa sala (Portal http://localhost:8788, código 123456, clave demo)
// si todavía no lo está; así el diálogo muestra el QR, el código y el link. cleanup cierra la sala.
// Orden: grabar 19b ANTES que 19 (al entrar el anfitrión real, reemplaza al anfitrión de mentira del --demo).
const S = 'text=Controle pela internet (sala)…';
const FECHA = '.modal header .btn.ghost.icon';
const PORTAL = 'http://localhost:8788';

async function abrirSala(op, h) {
  await h.tag('.menu-btn', '^Janelas$', 'mJ');
  await op.click('[data-cap=mJ]'); await h.sleep(300);
  await op.click(S); await h.sleep(900);
}

export default {
  id: '19',
  total: 17.5,
  outputs: [],
  async prep(op, h) {
    await abrirSala(op, h);
    const joined = await op.js(`return !!document.querySelector('.sala-code')`);
    if (!joined) {
      const P = 'input[placeholder^="https://"]';
      await op.click(P); await h.setInput(P, PORTAL);
      await op.click('input[placeholder="Código"]'); // al salir del campo se guarda el portal
      await h.sleep(800);
      await h.setInput('input[placeholder="Código"]', '123456');
      await h.setInput('input[placeholder="Chave de anfitrião"]', 'demo');
      await h.sleep(300);
      await op.click('text=Conectar à sala');
    }
    // Espera "Conectado" (hasta 6 s); si no, se graba igual con "Conectando…".
    for (let i = 0; i < 20; i++) {
      if (await op.js(`return !!document.querySelector('.modal .sala-dot.conectado')`)) break;
      await h.sleep(300);
    }
    await op.click(FECHA); await h.sleep(400);
    await op.moveTo('.lib-list', 300);
  },
  steps: (op, h) => [
    [0.3, 'botao-internet', () => op.moveTo('text=☁ Internet'), { internetBtn: 'text=☁ Internet' }],
    [3.9, 'menu-janelas', () => op.click('[data-cap=mJ]')],
    [4.85, 'item-sala', () => op.moveTo(S), { salaItem: S }],
    [5.55, 'abre-sala', () => op.click(S)],
    [6.6, 'janela', () => h.sleep(10), { modal: '.modal', status: '.modal .sala-dot' }],
    [7.5, 'qr', () => op.moveTo('.sala-qr'), { qr: '.sala-qr' }],
    [9.0, 'codigo', () => op.moveTo('.sala-code'), { codigo: '.sala-code' }],
    [10.6, 'link', () => op.moveTo('.sala-link'), { link: '.sala-link' }],
    [15.9, 'fecha', () => op.click(FECHA)],
  ],
  async cleanup(op, h) {
    // Cierra la sala (borra settings.sala) para que los otros capítulos no se conecten al mock.
    await op.js(`document.querySelector(${JSON.stringify(FECHA)})?.click()`); await h.sleep(300);
    await abrirSala(op, h);
    if (await op.js(`return !!document.querySelector('.sala-code')`)) {
      await op.click('text=Fechar sala'); await h.sleep(400);
      await op.click('.dlg-foot .btn.danger'); await h.sleep(800);
    }
    await op.click(FECHA);
  },
  meta: {
    pair: '19b', // el celular, mismo tiempo de voz
    boxes: [
      { key: 'internetBtn', t0: 0.3, t1: 3.8, label: 'Controle pela internet', small: true },
      { key: 'salaItem', t0: 4.85, t1: 5.7, label: 'Janelas → Controle pela internet (sala)…' },
      { key: 'qr', t0: 7.5, t1: 9.0, label: 'Leia o QR com o celular' },
      { key: 'codigo', t0: 9.0, t1: 10.6, label: 'Código da sala' },
    ],
    captions: [
      { t0: 0.1, t1: 4.0, html: 'O celular vira <b>controle remoto</b>, de qualquer rede' },
      { t0: 4.1, t1: 7.4, html: 'Janelas → <b>Controle pela internet</b>' },
      { t0: 7.5, t1: 9.9, html: 'Leia o <b>QR</b> com o celular e entre' },
    ],
    heroes: [
      { kind: 'statement', t0: 0.1, t1: 3.9, lines: ['O celular vira', 'controle remoto'], big: 'De qualquer rede', badges: [{ t: 2.9, label: 'Wi-Fi' }, { t: 3.36, label: 'Dados móveis' }] },
      { kind: 'lift', t0: 7.5, t1: 9.9, box: 'qr', chips: [{ t: 7.84, label: 'QR', value: 'leia com o celular' }, { t: 9.1, label: 'Código', value: '123456' }] },
      // El celular (toma 19b, mismo tiempo de voz).
      { kind: 'phone', take: '19b-operador', t0: 9.9, t1: 17.4, title: 'Tudo pelo *celular*', chips: [
        { t: 10.64, label: 'Passar slides' }, { t: 12.08, label: 'Músicas' }, { t: 12.72, label: 'Versículos' },
        { t: 13.84, label: 'Mídias' }, { t: 14.32, label: 'Temas' }, { t: 15.44, label: 'Avisos' },
      ] },
    ],
  },
};
