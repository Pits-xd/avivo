// Sonda: abre el Operador, ejecuta un JS y saca foto. Uso: node demo/tutorial/sondear.mjs "<js>" salida.png
import { open, sleep } from './cdp.mjs';
const p = await open({ port: 9336 });
await p.go('/operador', 5000);
console.log(await p.js(process.argv[2] || 'return 1'));
await sleep(1500);
await p.shot(process.argv[3] || 'sonda.png');
p.close(); process.exit(0);
