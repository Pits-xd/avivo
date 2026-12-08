import { tr } from '../i18n';
import type { Generator, GenValues } from '../backgrounds/generators';
import './gen-colors.css';

const lum = (h: string) => { const n = parseInt(h.replace('#', '').padEnd(6, '0').slice(0, 6), 16); return ((n >> 16) & 255) * 0.299 + ((n >> 8) & 255) * 0.587 + (n & 255) * 0.114; };

/** Cuál de los colores del generador es el fondo: el más oscuro de los de fábrica (en casi todos es el primero). */
export const bgIndex = (g: Generator) => g.colors.reduce((best, c, i) => (lum(c) < lum(g.colors[best]) ? i : best), 0);

/**
 * Colores del generador con nombre: Fondo (primero) y Color 1, Color 2… Así se sabe cuál cambia el fondo.
 * Incluye el 3er color opcional (agregar / quitar).
 */
export function GenColors({ g, vals, set, remove3 }: { g: Generator; vals: GenValues; set: (k: string, v: string) => void; remove3: () => void }) {
  const bi = bgIndex(g);
  const order = [bi, ...g.colors.map((_, i) => i).filter(i => i !== bi)];
  const extra = g.optionalColor3 && g.colors.length === 2;
  return (
    <div className="gcol">
      {order.map((i, n) => (
        <label key={i} className={`gcol-item ${n === 0 ? 'bg' : ''}`} title={n === 0 ? tr('Cor do fundo', 'Color del fondo') : ''}>
          <input type="color" value={String(vals[`c${i + 1}`] ?? g.colors[i])} onChange={e => set(`c${i + 1}`, e.target.value)} />
          <span>{n === 0 ? tr('Fundo', 'Fondo') : `${tr('Cor', 'Color')} ${n}`}</span>
        </label>
      ))}
      {extra && (vals.c3 === undefined
        ? <button className="btn sm" onClick={() => set('c3', g.optionalColor3!)}>+ {tr('Cor', 'Color')} {order.length}</button>
        : (
          <label className="gcol-item">
            <input type="color" value={String(vals.c3)} onChange={e => set('c3', e.target.value)} />
            <span>{tr('Cor', 'Color')} {order.length} <b className="gcol-x" title={tr('Tirar esta cor', 'Quitar este color')} onClick={e => { e.preventDefault(); remove3(); }}>×</b></span>
          </label>
        ))}
    </div>
  );
}
