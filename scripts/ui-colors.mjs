// Convierte los grises fijos de los estilos del operador en variables (--k-xxxxxx), para que los temas de la interfaz
// (Ferramentas → Cor da interface) puedan cambiarlos. Deja la lista en src/client/uiColors.ts.
// Uso: node scripts/ui-colors.mjs   (se puede correr de nuevo: lo ya convertido no se toca)
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const root = 'src/client';
const files = ['theme.css', ...readdirSync(join(root, 'operador')).filter(f => f.endsWith('.css')).map(f => `operador/${f}`)];

const full = h => (h.length === 4 ? '#' + [...h.slice(1)].map(c => c + c).join('') : h).toLowerCase();
function sat(hex) {
  const n = parseInt(hex.slice(1), 16), r = (n >> 16) / 255, g = ((n >> 8) & 255) / 255, b = (n & 255) / 255;
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2;
  return mx === mn ? 0 : (mx - mn) / (1 - Math.abs(2 * l - 1));
}

const found = new Set();
for (const f of files) {
  const p = join(root, f);
  const src = readFileSync(p, 'utf8');
  // No se tocan las definiciones de :root (esas variables las cambia el tema por nombre) ni lo ya convertido.
  const out = src.replace(/(:root\s*\{[^}]*\})|var\(--k-[0-9a-f]{6}, #[0-9a-f]{6}\)|#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b/g, (m, rootBlock) => {
    if (rootBlock || m.startsWith('var(')) return m;
    const h = full(m);
    if (h === '#000000' || h === '#ffffff' || sat(h) > 0.5) return m;
    found.add(h);
    return `var(--k-${h.slice(1)}, ${h})`;
  });
  if (out !== src) writeFileSync(p, out);
}

// Junta también los que ya estaban convertidos.
for (const f of files) for (const m of readFileSync(join(root, f), 'utf8').matchAll(/var\(--k-([0-9a-f]{6}),/g)) found.add('#' + m[1]);
const list = [...found].sort();
writeFileSync(join(root, 'uiColors.ts'), `// Generado por scripts/ui-colors.mjs: grises de los estilos del operador que cambian con el color de la interfaz.\nexport const UI_GREYS: string[] = ${JSON.stringify(list)};\n`);
console.log('grises', list.length);
