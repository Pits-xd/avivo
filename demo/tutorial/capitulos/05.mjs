// Capítulo 5 · Editor de músicas (voz 24,6 s).
// Nova → pegar la letra → partes detectadas → orden (el Coro se repite) → fondo para el Coro.
// La música NUNCA se guarda: el editor queda abierto hasta el final y cleanup() lo cancela (sin guardar).
// Por seguridad, cleanup() también borra cualquier música con el título de prueba si existiera (p. ej. por Ctrl+S).
// La letra es propia (escrita para el tutorial), sin derechos de terceros.
const TITULO = 'Santo És Tu (exemplo)';
const LETRA = [
  'Estrofe 1', 'Quando a manhã desperta', 'teu nome vou cantar', '',
  'Coro', 'Santo, santo és tu, Senhor', 'toda a terra canta o teu louvor', '',
  'Estrofe 2', 'Na noite mais escura', 'tua luz me guiará', '',
  'Coro', 'Santo, santo és tu, Senhor', 'toda a terra canta o teu louvor', '',
  'Ponte', 'Eu me rendo, eu me rendo', 'a ti, meu Rei',
].join('\n');

export default {
  id: '05',
  total: 26.1,
  outputs: [],

  async prep(op, h) {
    // Una música vista en el centro, para que "Editar música" esté habilitado en el menú.
    await h.tag('.col4 .lib-list .lib-row', '^Chuva de Graça', 'pl1');
    await op.click('[data-cap=pl1]'); await h.sleep(600);
    await op.js(`const c=document.getElementById('__cur'); if(c) c.style.transform='translate(700px,600px)'`);
  },

  steps: (op, h) => [
    [0.9, 'nova', () => op.moveTo('text=+ Nova', 500), { nova: 'text=+ Nova' }],
    [2.6, 'menu-editar', async () => { await h.tag('.menu-btn', '^Editar$', 'mE'); await op.click('[data-cap=mE]'); }],
    [4.3, 'editar-musica', () => op.moveTo('text=Editar música', 450), { editar: 'text=Editar música' }],
    // Cierra el menú sin viajar el puntero y hace clic en Nova.
    [5.3, 'clica-nova', async () => { await op.js(`document.querySelector('[data-cap=mE]')?.click()`); await op.click('text=+ Nova'); }],
    // "Cole a letra": título y letra pegada de una vez (Input.insertText = como pegar).
    [6.3, 'cola', async () => {
      await op.js(`for (let i = 0; i < 30 && !document.querySelector('.se-ta'); i++) await new Promise(r => setTimeout(r, 50));`);
      await h.setInput('.se-f-title', TITULO);
      await op.moveTo('.se-ta', 250);
      await op.js(`const t=document.querySelector('.se-ta'); t.focus(); t.select();`);
      await op.cdp('Input.insertText', { text: LETRA });
    }, { texto: '.se-ta' }],
    [7.8, 'partes', () => op.moveTo('.se-pal', 400), { partes: '.se-pal' }],
    [8.9, 'chip-estrofe', async () => { await h.tag('.se-pal .se-chip', '^Estrofa 1$', 'chE'); await op.moveTo('[data-cap=chE]', 350); }],
    [9.7, 'chip-coro', async () => { await h.tag('.se-pal .se-chip', '^Coro$', 'chC'); await op.moveTo('[data-cap=chC]', 350); }],
    [10.3, 'chip-ponte', async () => { await h.tag('.se-pal .se-chip', '^Puente$', 'chP'); await op.moveTo('[data-cap=chP]', 350); }],
    [11.8, 'ordem', () => op.moveTo('.se-order', 450), { ordem: '.se-order' }],
    // "uma parte pode aparecer várias vezes": el Coro entra otra vez al final del orden.
    [14.3, 'mais-coro', () => op.click('[data-cap=chC]')],
    [15.4, 've-coro', () => op.moveTo('.se-order .se-ord:last-child', 400), { coroFim: '.se-order .se-ord:last-child', ordem2: '.se-order' }],
    // Fondo para el Coro: elegir un slide del Coro → "◆ Fundo aqui" → un tema con otro fondo.
    [18.4, 'slide-coro', async () => { await h.tag('.se-thumbs .se-th', '^Santo', 'thC'); await op.click('[data-cap=thC]'); }, { slideCoro: '[data-cap=thC]' }],
    [19.4, 'fundo-aqui', () => op.click('text=◆ Fundo aqui'), { fundo: 'text=◆ Fundo aqui' }],
    [20.8, 'escolhe-fundo', async () => {
      // Un tema con un fondo distinto del actual (si no hay, el primero de la lista).
      const ok = await h.tag('.rcm .rcm-item', '^Tema: (?!Tema Culto)', 'bgT');
      if (!ok) await h.tag('.rcm .rcm-item', '^Tema: ', 'bgT');
      await op.click('[data-cap=bgT]');
    }],
    [22.5, 've-marca', () => op.moveTo('.se-cue', 450), { marca: '.se-cue' }],
  ],

  async cleanup(op, h) {
    // 1) Cerrar el editor SIN guardar (Cancelar → "Sim, continuar").
    await op.js(`const b=[...document.querySelectorAll('.se-foot .se-b')].find(x=>x.textContent.trim()==='Cancelar'); b&&b.click();`);
    await h.sleep(500);
    await op.js(`document.querySelector('.dlg-foot .btn.primary, .dlg-foot .btn.danger')?.click(); document.querySelector('.rcm') && document.body.dispatchEvent(new MouseEvent('mousedown',{bubbles:true}));`);
    await h.sleep(500);
    // 2) Si por algo se guardó, borrar la música de prueba (solo la que tiene exactamente este título).
    const n = await op.js(`const s=await (await fetch('/api/songs')).json(); const m=s.filter(x=>x.title===${JSON.stringify(TITULO)}); for (const x of m) await fetch('/api/songs/'+x.id,{method:'DELETE'}); return m.length;`);
    if (n) console.log(`  cleanup 05: borrada(s) ${n} música(s) de prueba`);
  },

  meta: {
    boxes: [
      { key: 'nova', t0: 1.1, t1: 2.6, label: 'Nova música' },
      { key: 'editar', t0: 4.6, t1: 5.6, label: 'Editar música', small: 'para mudar uma que já existe' },
      { key: 'texto', t0: 6.8, t1: 7.8, label: 'Cole a letra' },
      { key: 'partes', t0: 8.0, t1: 11.2, label: 'Partes: estrofes, coro e ponte' },
      { key: 'ordem', t0: 12.0, t1: 14.2, label: 'Ordem em que é cantada' },
      { key: 'coroFim', t0: 15.6, t1: 17.9, label: 'O coro de novo, sem repetir o texto' },
      { key: 'fundo', t0: 19.8, t1: 20.9, label: 'Fundo aqui' },
      { key: 'marca', t0: 22.7, t1: 23.6, label: 'Fundo diferente no coro' },
    ],
    captions: [
      { t0: 0.2, t1: 2.6, html: 'Música nova: <b>+ Nova</b>' },
      { t0: 2.8, t1: 5.6, html: 'Mudar uma que já existe: <b>Editar → Editar música</b>' },
      { t0: 18.3, t1: 22.0, html: 'Um <b>fundo para cada parte</b>' },
    ],
    heroes: [
      { kind: 'chips', t0: 8.6, t1: 11.3, chips: [{ t: 9.2, label: 'Estrofes' }, { t: 10.0, label: 'Coro' }, { t: 10.6, label: 'Ponte' }] },
      { kind: 'lift', t0: 14.4, t1: 17.9, box: 'ordem2', chips: [{ t: 15.1, label: 'Coro', value: '×3' }, { t: 16.5, label: 'texto', value: 'uma vez só' }] },
      { kind: 'statement', t0: 23.6, t1: 26.0, lines: ['Um fundo mais forte no'], big: 'coro', bigT: 24.1 },
    ],
  },
};
