// Capítulo 13: O culto (voz 22,5 s).
// Arrastra una música al culto, agrega un versículo (botón derecho → Adicionar ao culto), muestra los títulos
// de sección, tira un item con Delete y lo devuelve con Desfazer; después Avisos y Contagem regressiva en el telão.
// cleanup(): para la contagem y los avisos y deja el culto "Culto de Domingo" exactamente como estaba.

let ORIGINAL = null; // copia del culto antes de grabar

/** Clic derecho con el puntero visible (cdp.mjs no lo trae). */
async function rclick(op, sel) {
  const { x, y } = await op.moveTo(sel, 350);
  await op.cdp('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'right', clickCount: 1 });
  await op.cdp('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'right', clickCount: 1 });
}

/**
 * Arrastra con el puntero visible. En Chrome sin ventana el arrastre nativo empieza pero el "drop" no llega:
 * se guarda lo que la fila puso en el dragstart y, si no hubo drop, se suelta a mano sobre el destino.
 */
async function dragTo(op, from, to) {
  await op.js(`window.__dd=null; window.__dropped=false;
    if(!window.__ddh){ window.__ddh=1;
      window.addEventListener('dragstart', e=>{ try{ window.__dd=e.dataTransfer.getData('application/x-avivo-entry') }catch{} });
      window.addEventListener('drop', ()=>{ window.__dropped=true }, true); }`);
  await op.drag(from, to, 1000);
  await op.js(`if(!window.__dropped && window.__dd){ const t=document.querySelector(${JSON.stringify(to)}); if(!t) return;
    const dt=new DataTransfer(); dt.setData('application/x-avivo-entry', window.__dd);
    const r=t.getBoundingClientRect(); const o={bubbles:true,cancelable:true,dataTransfer:dt,clientX:r.x+20,clientY:r.y+r.height/2};
    t.dispatchEvent(new DragEvent('dragenter',o)); t.dispatchEvent(new DragEvent('dragover',o)); t.dispatchEvent(new DragEvent('drop',o)); }`);
}

/** Marca una fila de la lista del culto (columna derecha) por su texto. */
const tagCulto = (op, re, name) => op.js(`const l=[...document.querySelectorAll('.lib-list')].find(x=>x.offsetParent&&x.getBoundingClientRect().x>1200); const e=l&&[...l.querySelectorAll('.lib-row')].find(r=>new RegExp(${JSON.stringify(re)}).test(r.textContent.trim())); if(e) e.setAttribute('data-cap',${JSON.stringify(name)}); return !!e`);

export default {
  id: '13',
  total: 24.0,
  outputs: ['proyector'],

  async prep(op, h) {
    ORIGINAL = await op.js(`return (await fetch('/api/playlists').then(r=>r.json())).find(p=>p.name==='Culto de Domingo') ?? null`);
    if (!ORIGINAL) throw new Error('no está el culto "Culto de Domingo"');
    // Lista del culto y pestaña "Letras" de la columna derecha.
    await op.js(`const l=[...document.querySelectorAll('.lib-list')].find(x=>x.offsetParent&&x.getBoundingClientRect().x>1200); if(l) l.setAttribute('data-cap','plList');
      const t=[...document.querySelectorAll('.ltab')].find(x=>x.offsetParent&&x.getBoundingClientRect().x>1200&&x.textContent.trim()==='Letras'); if(t){ t.setAttribute('data-cap','plLetras'); t.click(); }`);
    await op.js(`document.querySelector('.lib-list.virt')?.scrollTo({top:0})`);
    await h.sleep(300);
  },

  steps: (op, h) => [
    [0.2, 'culto', () => op.moveTo('[data-cap=plList]'), { culto: '[data-cap=plList]' }],
    // Música: de la lista de la izquierda al culto (se suelta sobre "Palavra": queda al final del Louvor).
    [1.0, 'arrasta-musica', async () => {
      await h.tag('.lib-list.virt .lib-row', '^A Alegria', 'sAle');
      await tagCulto(op, '^Palavra', 'hPal');
      await dragTo(op, '[data-cap=sAle]', '[data-cap=hPal]');
    }, { musica: '[data-cap=sAle]' }],
    // Versículo: Bíblia → sl 23 1 → botón derecho → Adicionar ao culto.
    [2.8, 'biblia', () => op.click('text=Ir para a Bíblia')],
    [3.75, 'digita', async () => { await op.type('sl 23 1', 18); await op.key('Enter', 'Enter', 13); }],
    [4.3, 'menu-verso', async () => { await rclick(op, '.bv-verse'); await h.sleep(150); await h.tag('.rcm-item', '^Adicionar ao culto', 'addV'); }, { verso: '.bv-verse', addVerso: '[data-cap=addV]' }],
    [4.8, 'add-verso', () => op.click('[data-cap=addV]')],
    // Enter en la Bíblia proyecta el versículo: al volver, Esc lo tira del telão (si no, la contagem iría al rincón).
    [5.8, 'volta', async () => { await op.click('text=Ir para Letras'); await h.sleep(200); await h.esc(); }, { toastAdd: '.toast' }],
    // Títulos de sección.
    [7.9, 'louvor', async () => {
      await tagCulto(op, '^Louvor', 'hLou'); await tagCulto(op, '^Palavra', 'hPal');
      await op.moveTo('[data-cap=hLou]');
    }, { louvor: '[data-cap=hLou]', palavra: '[data-cap=hPal]' }],
    [9.0, 'palavra', () => op.moveTo('[data-cap=hPal]')],
    // Delete + Desfazer.
    [10.9, 'escolhe', async () => { await tagCulto(op, '^A Alegria', 'cAle'); await op.click('[data-cap=cAle]'); }, { item: '[data-cap=cAle]' }],
    [12.6, 'delete', async () => { await op.key('Delete', 'Delete', 46); await h.sleep(200); }, { toast: '.toast', desfazer: '.toast-act' }],
    [13.9, 'desfazer', () => op.click('.toast-act')],
    // Avisos: Avisos → Apresentar avisos… → Apresentar.
    [15.0, 'menu-avisos', async () => { await h.tag('.menu-btn', '^Avisos$', 'mAv'); await op.click('[data-cap=mAv]'); }, { menuAvisos: '[data-cap=mAv]' }],
    [15.95, 'apresentar-avisos', async () => { await h.tag('.menu-item', '^Apresentar avisos', 'iAv'); await op.click('[data-cap=iAv]'); await h.sleep(300); }, { modalAvisos: '.modal' }],
    [17.2, 'apresentar', () => op.click('.modal .btn.primary')],
    // Contagem regressiva: Ferramentas → Contagem regressiva no telão… → Apresentar.
    [18.3, 'menu-ferr', async () => { await h.tag('.menu-btn', '^Ferramentas$', 'mF'); await op.click('[data-cap=mF]'); }],
    [19.2, 'contagem', async () => { await h.tag('.menu-item', '^Contagem regressiva no telão', 'iCd'); await op.click('[data-cap=iCd]'); await h.sleep(300); }, { modalCd: '.modal' }],
    [20.4, 'apresentar-cd', async () => { await op.click('.modal .btn.primary'); await h.sleep(300); }, { contagem: '.cd-float' }],
  ],

  async cleanup(op, h) {
    // Para la contagem regressiva (botón Parar de la ventanita, o el ■ si está minimizada).
    await op.js(`const b=document.querySelector('.cd-float .btn.danger, .cd-float .cd-x.danger'); if(b) b.click();`);
    await h.sleep(300);
    // Para los avisos: Avisos → Parar.
    await h.tag('.menu-btn', '^Avisos$', 'mAv'); await op.click('[data-cap=mAv]');
    await h.tag('.menu-item', '^Parar$', 'iPa'); await op.click('[data-cap=iPa]');
    await h.sleep(300);
    // El culto vuelve a estar como antes (sin la música ni el versículo agregados).
    if (ORIGINAL) {
      const ok = await op.js(`const r=await fetch('/api/playlists',{method:'POST',headers:{'content-type':'application/json'},body:${JSON.stringify(JSON.stringify(ORIGINAL))}}); return r.ok`);
      if (!ok) console.log('  cleanup 13: no se pudo restaurar el culto');
    }
  },

  meta: {
    boxes: [
      { key: 'culto', t0: 0.2, t1: 1.6, label: 'Culto: a lista do dia' },
      { key: 'musica', t0: 1.2, t1: 2.8, label: 'Arraste para o culto' },
      { key: 'addVerso', t0: 4.6, t1: 5.6, label: 'Versículo: Adicionar ao culto', small: true },
      { key: 'louvor', t0: 7.6, t1: 9.2, label: 'Título de seção' },
      { key: 'palavra', t0: 9.2, t1: 10.8, label: 'Título de seção' },
      { key: 'item', t0: 11.3, t1: 12.6, label: 'Escolha o item' },
      { key: 'toast', t0: 12.8, t1: 14.9, label: 'Delete tira · Desfazer volta', small: true },
      { key: 'modalAvisos', t0: 16.2, t1: 17.6, label: 'Avisos' },
      { key: 'modalCd', t0: 19.5, t1: 20.9, label: 'Contagem regressiva' },
    ],
    captions: [
      { t0: 1.6, t1: 6.6, html: 'Músicas, versículos e vídeos <b>na ordem do culto</b>' },
      { t0: 12.8, t1: 14.9, html: '<b>Delete</b> tira o item · <b>Desfazer</b> traz de volta' },
    ],
    heroes: [
      { kind: 'keys', t0: 12.5, t1: 14.0, keys: ['Delete'] },
      { kind: 'split', t0: 17.9, t1: 19.3, output: 'telao', text: 'Avisos no telão antes do culto' },
      { kind: 'split', t0: 21.3, t1: 23.6, output: 'telao', text: 'Contagem regressiva' },
    ],
  },
};
