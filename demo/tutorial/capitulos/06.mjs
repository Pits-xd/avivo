// Capítulo 6 · Projetar (voz 26,3 s).
// Slide al aire, música del culto con doble clic, flechas, "No ar: …" junto al título, Esc / Encerrar,
// y quitar un ítem del culto con "Desfazer".
// Ojo: con la configuración por defecto un clic en el slide solo lo muestra en el centro; al aire va con doble
// clic (o con "clique = no ar" en Ferramentas). Por eso el primer paso usa doble clic en el slide.
// El culto se guarda al quitar el ítem: "Desfazer" lo devuelve, y cleanup() lo restaura si algo falló.
let antes = null; // copia del culto antes de grabar

export default {
  id: '06',
  total: 27.8,
  outputs: ['proyector'],

  async prep(op, h) {
    antes = await op.js(`return await (await fetch('/api/playlists')).json()`);
    // "Chuva de Graça" vista en el centro (nada al aire todavía).
    await h.tag('.col4 .lib-list .lib-row', '^Chuva de Graça', 'pl1');
    await op.click('[data-cap=pl1]'); await h.sleep(700);
    await h.tag('.col2 .srow', '^Estrofa 1', 's1');
    await h.tag('.col4 .lib-list .lib-row', '^Grandioso', 'pl2');
    await h.tag('.col4 .lib-list .lib-row', '^Porque Ele Vive', 'pl3');
    await h.tag('.col4 .lib-list .lib-row', '^Deus Velará', 'pl5');
    await op.js(`const c=document.getElementById('__cur'); if(c) c.style.transform='translate(900px,600px)'`);
  },

  steps: (op, h) => [
    // "clique no slide e ele vai para o telão"
    [0.7, 'slide', () => op.click('[data-cap=s1]', { double: true }), { slide: '[data-cap=s1]', telao: '.col3 .live-wrap' }],
    // "Com dois cliques, a música entra direto no ar"
    [3.1, 'duplo-culto', () => op.click('[data-cap=pl2]', { double: true }), { culto: '[data-cap=pl2]' }],
    // Flechas: avanzar, avanzar, volver.
    [6.7, 'seta1', () => op.key('ArrowRight', 'ArrowRight', 39)],
    [7.6, 'seta2', () => op.key('ArrowRight', 'ArrowRight', 39), { slides: '.col2 .slide-rows' }],
    [8.5, 'seta-volta', () => op.key('ArrowLeft', 'ArrowLeft', 37)],
    // Ver otra música: aparece "No ar: Grandioso És Tu" al lado del título.
    [9.8, 'outra-musica', () => op.click('[data-cap=pl3]')],
    [12.9, 'no-ar', () => op.moveTo('.act-live', 500), { noar: '.act-live' }],
    // Esc = Encerrar.
    [18.6, 'esc', () => h.esc()],
    [19.3, 'encerrar', () => op.moveTo('button[title^="Encerrar a apresentação"]', 500), { encerrar: 'button[title^="Encerrar a apresentação"]' }],
    // Quitar un ítem del culto (tecla Del) y deshacer.
    [20.9, 'escolhe-item', () => op.click('[data-cap=pl5]')],
    [21.9, 'del', () => op.key('Delete', 'Delete', 46)],
    [23.0, 'desfazer-aponta', () => op.moveTo('.toast-act', 500), { desfazer: '.toast-act', aviso: '.toast' }],
    [24.6, 'desfazer', () => op.click('.toast-act')],
  ],

  async cleanup(op, h) {
    // Si el culto no quedó igual que antes, se devuelve la copia.
    if (!antes) return;
    const ids = list => JSON.stringify(list.map(p => [p.id, p.items.map(i => i.id)]));
    const ahora = await op.js(`return await (await fetch('/api/playlists')).json()`);
    if (ids(ahora) !== ids(antes)) {
      for (const p of antes) await op.js(`await fetch('/api/playlists',{method:'POST',headers:{'content-type':'application/json'},body:${JSON.stringify(JSON.stringify(p))}})`);
      console.log('  cleanup 06: culto restaurado');
    }
  },

  meta: {
    boxes: [
      { key: 'culto', t0: 3.5, t1: 6.2, label: 'Dois cliques = música no ar' },
      { key: 'noar', t0: 13.2, t1: 16.8, label: 'No ar: o que está no telão' },
      { key: 'encerrar', t0: 19.6, t1: 21.0, label: 'Encerrar', small: 'Esc' },
      { key: 'desfazer', t0: 23.3, t1: 25.8, label: 'Desfazer' },
    ],
    captions: [
      { t0: 9.5, t1: 12.9, html: 'Olhando outra música, o telão continua com a anterior' },
      { t0: 21.1, t1: 23.0, html: 'Tirou algo do culto sem querer? (<kbd>Del</kbd>)' },
      { t0: 25.8, t1: 27.8, html: 'Um clique e <b>volta</b>' },
    ],
    heroes: [
      { kind: 'split', t0: 0.9, t1: 3.3, dot: 1.3, output: 'telao', text: 'O slide vai direto pro *telão*' },
      { kind: 'keys', t0: 6.4, t1: 9.3, label: 'Avançar e voltar', keys: ['←', '→'] },
      { kind: 'keys', t0: 17.0, t1: 19.5, label: 'Tirar tudo do telão', keys: ['Esc'] },
    ],
  },
};
