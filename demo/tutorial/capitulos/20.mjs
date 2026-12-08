// Capítulo 20: Cópia de segurança e atualizações (voz 14,96 s).
// No hay "Ferramentas → Cópia de segurança…" como ítem propio: la sección "Cópia de segurança" está en
// Ferramentas → "Mensagem, temporizador, macros, MIDI, ajustes…". Solo se señala "Salvar cópia agora" (no se baja nada).
// Perfiles: se señala el selector "Congregação" y Novo → "Nova congregação…" sin cambiar de perfil.
// (Arquivo → "Exportar perfil" baja la copia directo: no se toca.)
const TOOLS = 'text=Mensagem, temporizador, macros, MIDI, ajustes…';
const NOV = 'text=Novidades e versão…';
const FECHA = '.modal header .btn.ghost.icon';

export default {
  id: '20',
  total: 16.5,
  outputs: [],
  async prep(op, h) {
    await h.tag('.menu-btn', '^Ferramentas$', 'mF');
    await h.tag('.menu-btn', '^Novo$', 'mN');
    await h.tag('.menu-btn', '^Ajuda$', 'mA');
    await op.moveTo('.lib-list', 300);
  },
  steps: (op, h) => [
    // Cada clic tarda ~0,9 s (el cursor se desliza): los tiempos ya lo tienen en cuenta.
    // Las cajas se miden DESPUÉS del paso: los ítems de menú se miden en un paso moveTo antes del clic.
    [0.2, 'menu-ferramentas', () => op.click('[data-cap=mF]')],
    [1.15, 'item-ajustes', () => op.click(TOOLS)],
    [2.1, 'secao-copia', async () => {
      await h.sleep(200);
      await h.tag('.modal .box', '^Cópia de segurança', 'bk');
      await op.js(`document.querySelector('[data-cap=bk]')?.scrollIntoView({block:'center',behavior:'smooth'})`);
      await h.sleep(500);
    }],
    [3.0, 'salvar-copia', () => op.moveTo('text=Salvar cópia agora'), { backup: '[data-cap=bk]', salvar: 'text=Salvar cópia agora' }],
    [4.6, 'descricao', () => op.moveTo('[data-cap=bk] .dim', 700)],
    [6.4, 'fecha-ajustes', () => op.click(FECHA)],
    [7.3, 'perfil', () => op.moveTo('.menubar select'), { perfil: '.menubar select' }],
    [8.0, 'menu-novo', () => op.click('[data-cap=mN]')],
    [8.95, 'nova-congregacao', () => op.moveTo('text=Nova congregação…'), { novaCong: 'text=Nova congregação…' }],
    [9.9, 'menu-ajuda', () => op.click('[data-cap=mA]')], // abre Ajuda (y cierra Novo)
    [10.85, 'item-novidades', () => op.moveTo(NOV), { novidadesItem: NOV }],
    [11.55, 'novidades', () => op.click(NOV)],
    [13.0, 'versoes', () => op.moveTo('.modal .sect-title'), { versoes: '.modal .sect-title' }],
    [13.8, 'rola', () => op.js(`const b=document.querySelector('.modal header')?.nextElementSibling; b?.scrollBy({top:520,behavior:'smooth'})`)],
    [15.6, 'fecha', () => op.click(FECHA)],
  ],
  async cleanup(op) {
    await op.js(`document.querySelector(${JSON.stringify(FECHA)})?.click(); document.querySelector('.menu-pop') && document.querySelector('[data-cap=mN]')?.click()`);
  },
  meta: {
    boxes: [
      { key: 'backup', t0: 3.0, t1: 6.4, label: 'Ferramentas → Cópia de segurança' },
      { key: 'perfil', t0: 7.3, t1: 8.0, label: 'Congregação (perfil)', small: true },
      { key: 'novaCong', t0: 8.95, t1: 9.9, label: 'Novo → Nova congregação…' },
      { key: 'novidadesItem', t0: 10.85, t1: 11.8, label: 'Ajuda → Novidades e versão…' },
      { key: 'versoes', t0: 13.0, t1: 15.5, label: 'Tudo o que mudou em cada versão' },
    ],
    captions: [
      { t0: 0.1, t1: 3.1, html: 'Para não perder nada: <b>cópia de segurança</b>' },
      { t0: 3.2, t1: 6.9, html: 'Músicas, temas e configurações <b>num arquivo só</b>' },
      { t0: 7.0, t1: 10.7, html: 'Cada congregação com <b>seu perfil</b>' },
      { t0: 10.9, t1: 15.0, html: 'Ajuda → <b>Novidades e versão</b>' },
    ],
    heroes: [
      { kind: 'lift', t0: 3.2, t1: 6.4, box: 'backup', chips: [{ t: 3.68, label: 'Músicas' }, { t: 4.52, label: 'Temas' }, { t: 4.96, label: 'Configurações' }, { t: 5.92, label: 'Arquivo .avivo' }] },
      { kind: 'statement', t0: 7.0, t1: 10.7, lines: ['Várias congregações?'], big: 'Um perfil para cada', badges: [{ t: 9.12, label: 'INJ Principal' }, { t: 9.84, label: '+ Nova congregação' }] },
    ],
  },
};
