// Graba los capítulos de la previa (4 Músicas, 7 Bíblia) al ritmo de su voz: el Operador y el telão a la vez.
// Uso: node demo/tutorial/grabar-previa.mjs [4|7]
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { open, sleep } from './cdp.mjs';

const OUT = resolve('demo/tutorial/tomas'); mkdirSync(OUT, { recursive: true });
const ONLY = process.argv[2];
let CUR; // Operador que se está grabando

/** Corre las acciones cada una en su segundo (contado desde que empieza la grabación). */
async function timeline(steps, total, mark) {
  const t0 = Date.now();
  for (const [t, name, fn, boxes] of steps) {
    const wait = t * 1000 - (Date.now() - t0); if (wait > 0) await sleep(wait);
    try { await fn(); } catch (e) { console.log('  fallo en', name, e.message); }
    // Cajas de los botones de este momento (para los recuadros del montaje).
    const rects = {};
    for (const [k, sel] of Object.entries(boxes ?? {})) rects[k] = await CUR.rect(sel).catch(() => null);
    mark(name, { rects });
  }
  const rest = total * 1000 - (Date.now() - t0); if (rest > 0) await sleep(rest);
}

/** Marca un elemento por su texto (dentro de root) para poder hacerle clic. */
const tag = (op, root, re, name) => op.js(`const e=[...document.querySelectorAll(${JSON.stringify(root)})].find(x=>x.offsetParent&&new RegExp(${JSON.stringify(re)}).test(x.textContent.trim())); if(e) e.setAttribute('data-cap',${JSON.stringify(name)}); return !!e`);

async function chapter(id, total, prep, steps) {
  if (ONLY && ONLY !== String(Number(id))) return;
  const op = await open({ port: 9340 });
  const pj = await open({ port: 9341 });
  await op.go('/operador', 5000);
  await pj.go('/proyector', 3000);
  await pj.js(`document.getElementById('__cur')?.remove()`);
  await op.js(`document.querySelectorAll('.toast').forEach(t=>t.remove())`);
  CUR = op;
  await op.key('Escape', 'Escape', 27); await sleep(800); // nada al aire al empezar
  await prep(op);
  const rec2 = pj.record(`${OUT}/${id}-telao.mp4`, () => sleep(total * 1000 + 300));
  const r = await op.record(`${OUT}/${id}-operador.mp4`, ({ mark }) => timeline(steps(op), total, mark));
  await rec2;
  console.log(`${id}: ${r.frames} cuadros, marcas: ${r.marks.map(m => `${m.name}@${m.t.toFixed(1)}`).join(' ')}`);
  op.close(); pj.close();
}

// Capítulo 4: Músicas e banco de letras (voz 37,7 s)
await chapter('04', 39, async op => { await op.js(`const b=[...document.querySelectorAll('button')].find(x=>/Ir para Letras/.test(x.textContent)); b&&b.click()`); await sleep(500); }, op => [
  [1.0, 'lista', () => op.moveTo('.lib-list'), { lista: '.lib-list' }],
  [2.2, 'rolar', () => op.js(`document.querySelector('.lib-list').scrollBy({top:900,behavior:'smooth'})`)],
  [5.5, 'rolar2', () => op.js(`document.querySelector('.lib-list').scrollTo({top:0,behavior:'smooth'})`)],
  [9.4, 'busca', () => op.click('input[placeholder^="Buscar"]'), { busca: 'input[placeholder^="Buscar"]' }],
  [10.6, 'digita-titulo', () => op.type('graça', 7)],
  [12.6, 'na-letra', () => op.click('text=buscar também na letra'), { naLetra: 'text=buscar também na letra' }],
  [13.0, 'limpa', () => op.js(`const i=document.querySelector('input[placeholder^="Buscar"]'); const set=Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set; set.call(i,''); i.dispatchEvent(new Event('input',{bubbles:true})); i.focus()`)],
  [13.3, 'digita-letra', () => op.type('chuva de bênçãos', 9)],
  [16.2, 'limpa2', () => op.js(`const i=document.querySelector('input[placeholder^="Buscar"]'); const set=Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set; set.call(i,''); i.dispatchEvent(new Event('input',{bubbles:true}))`)],
  [16.4, 'desmarca', () => op.click('text=buscar também na letra')],
  [19.2, 'arquivo', () => op.click('text=Arquivo')],
  [20.1, 'importar', () => op.moveTo('text=Importar músicas…'), { importar: 'text=Importar músicas…' }],
  [26.8, 'fecha', async () => { await tag(op, '.menu-btn', '^Arquivo$', 'mA'); await op.click('[data-cap=mA]'); await op.moveTo('.lib-list'); }],
  [32.8, 'musica', async () => { await tag(op, '.menu-btn', '^Música$', 'mM'); await op.click('[data-cap=mM]'); }],
  [34.3, 'duplicadas', () => op.moveTo('text=Remover duplicadas'), { duplicadas: 'text=Remover duplicadas' }],
  [38.0, 'fecha2', async () => { await op.click('[data-cap=mM]'); }],
]);

// Capítulo 7: Bíblia (voz 38,6 s)
await chapter('07', 40, async () => {}, op => [
  [0.4, 'ir-biblia', () => op.click('text=Ir para a Bíblia'), { versos: '.bv-verses' }],
  [4.0, 'digita', () => op.type('jo 3 16', 6)],
  [6.2, 'enter', () => op.key('Enter', 'Enter', 13), { voz: '.bv-voz' }],
  [15.2, 'versao2', async () => { await tag(op, '.bv-foot button', '^2$', 'v2'); await op.click('[data-cap=v2]'); }, { v2: '[data-cap=v2]' }],
  [20.0, 'historico', () => op.click('text=⟲ Histórico'), { historico: 'text=⟲ Histórico' }],
  [22.4, 'busca', () => op.click('button[title="Buscar palavra"]'), { buscaBiblia: 'button[title="Buscar palavra"]' }],
  [23.0, 'digita-busca', async () => { await op.type('amor', 6); await op.key('Enter', 'Enter', 13); }],
  [25.0, 'fecha-busca', async () => { await tag(op, 'button', '^[×✕✖]$', 'fx'); await op.click('[data-cap=fx]'); }],
  [25.8, 'clica-v18', async () => { await tag(op, '.bv-verse', '^18\\b', 'v18'); await op.click('[data-cap=v18]'); }, { v18: '[data-cap=v18]' }],
  [27.4, 'clica-v20', async () => { await tag(op, '.bv-verse', '^20\\b', 'v20'); await op.click('[data-cap=v20]'); }],
  [31.6, 'previa', () => op.click('.bv-prevbtn'), { previa: '.bv-prevbtn' }],
  [36.0, 'previa-off', () => op.click('.bv-prevbtn')],
]);
process.exit(0);
