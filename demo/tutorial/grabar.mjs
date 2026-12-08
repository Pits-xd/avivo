// Graba los capítulos del tutorial al ritmo de su voz, usando las fichas de demo/tutorial/capitulos/NN.mjs.
// Uso: node demo/tutorial/grabar.mjs 05            (uno)
//      node demo/tutorial/grabar.mjs 03,05,06      (varios)
// Necesita el Avivo de prueba en http://localhost:3100 (launch "avivo-prueba"). Nunca el 3000.
//
// Ficha de un capítulo (export default):
//   id: '05'
//   total: segundos de grabación (voz + 1)
//   outputs: ['proyector'] | ['proyector', 'palco'] | []   páginas de salida que se graban en paralelo
//   page: '/operador' (por defecto) · viewport: { w, h } (por defecto 1920×1080)
//   prep(op, h): antes de grabar (deja la app lista)
//   steps(op, h): [[t, nombre, fn, { clave: selector }], ...]   t = segundo de la voz
//   cleanup(op, h): después (deshace cambios)
// h = { sleep, tag(root, regex, nombre), setInput(sel, valor), esc() }
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { open, sleep } from './cdp.mjs';

const OUT = resolve('demo/tutorial/tomas'); mkdirSync(OUT, { recursive: true });
const ids = (process.argv[2] || '').split(',').filter(Boolean);
if (!ids.length) { console.error('Uso: node demo/tutorial/grabar.mjs 05[,06]'); process.exit(1); }

const helpers = op => ({
  sleep,
  /** Marca un elemento por su texto (dentro de root) para poder hacerle clic: queda como [data-cap=nombre]. */
  tag: (root, re, name) => op.js(`const e=[...document.querySelectorAll(${JSON.stringify(root)})].find(x=>x.offsetParent&&new RegExp(${JSON.stringify(re)}).test(x.textContent.trim())); if(e) e.setAttribute('data-cap',${JSON.stringify(name)}); return !!e`),
  /** Cambia el valor de un input como si se escribiera (React lo ve). */
  setInput: (sel, v) => op.js(`const i=document.querySelector(${JSON.stringify(sel)}); const set=Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set; set.call(i,${JSON.stringify(v)}); i.dispatchEvent(new Event('input',{bubbles:true}));`),
  esc: () => op.key('Escape', 'Escape', 27),
});

async function timeline(op, steps, total, mark) {
  const t0 = Date.now();
  for (const [t, name, fn, boxes] of steps) {
    const wait = t * 1000 - (Date.now() - t0); if (wait > 0) await sleep(wait);
    try { await fn(); } catch (e) { console.log('  fallo en', name, e.message); }
    const rects = {};
    for (const [k, sel] of Object.entries(boxes ?? {})) rects[k] = await op.rect(sel).catch(() => null);
    mark(name, { rects });
  }
  const rest = total * 1000 - (Date.now() - t0); if (rest > 0) await sleep(rest);
}

for (const id of ids) {
  const cap = (await import(pathToFileURL(resolve(`demo/tutorial/capitulos/${id}.mjs`)).href)).default;
  const vp = cap.viewport ?? { w: 1920, h: 1080 };
  const op = await open({ port: 9340, ...vp });
  const outs = [];
  for (const [i, o] of (cap.outputs ?? ['proyector']).entries()) {
    const p = await open({ port: 9341 + i }); await p.go('/' + o, 3000);
    await p.js(`document.getElementById('__cur')?.remove()`); outs.push([o, p]);
  }
  const h = helpers(op);
  await op.go(cap.page ?? '/operador', 5000);
  await op.js(`document.querySelectorAll('.toast').forEach(t=>t.remove())`);
  await h.esc(); await sleep(800); // nada al aire al empezar
  if (cap.prep) await cap.prep(op, h);
  const recs = outs.map(([o, p]) => p.record(`${OUT}/${id}-${o === 'proyector' ? 'telao' : o}.mp4`, () => sleep(cap.total * 1000 + 300)));
  const r = await op.record(`${OUT}/${id}-operador.mp4`, ({ mark }) => timeline(op, cap.steps(op, h), cap.total, mark));
  await Promise.all(recs);
  console.log(`${id}: ${r.frames} cuadros · ${r.marks.map(m => `${m.name}@${m.t.toFixed(1)}`).join(' ')}`);
  if (cap.cleanup) await cap.cleanup(op, h).catch(e => console.log('  cleanup:', e.message));
  await h.esc();
  op.close(); outs.forEach(([, p]) => p.close());
  await sleep(2500); // que Chrome suelte el puerto antes del siguiente capítulo
  writeFileSync(`${OUT}/${id}-ficha.json`, JSON.stringify({ id, total: cap.total, outputs: cap.outputs ?? ['proyector'] }));
}
process.exit(0);
