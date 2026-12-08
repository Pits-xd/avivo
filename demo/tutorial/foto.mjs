// Foto de una pantalla de Avivo de prueba para mirar el diseño antes de grabar. Uso: node demo/tutorial/foto.mjs /operador salida.png
import { open } from './cdp.mjs';
const p = await open({ port: 9335 });
await p.go(process.argv[2] || '/operador', 5000);
await p.shot(process.argv[3] || 'foto.png');
console.log(await p.js(`return [...document.querySelectorAll('input')].map(e=>{const r=e.getBoundingClientRect();return (e.placeholder||e.className)+' @'+Math.round(r.x)+','+Math.round(r.y)+' '+Math.round(r.width)+'x'+Math.round(r.height)}).join('\\n')`));
p.close(); process.exit(0);
