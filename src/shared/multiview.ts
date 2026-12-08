// Multiview: distribuciones de la cuadrícula y lo guardado en los ajustes (settings.multiview).

export type MvLayout = '2x2' | '1+2' | '1+3' | '2x1' | '3x3';
export interface MultiviewCfg { layout: MvLayout; cells: string[] }

/** Cada distribución: columnas, filas, áreas y el orden de los cuadros. */
export const MV_LAYOUTS: Record<MvLayout, { name: string; cols: string; rows: string; areas: string; cells: string[] }> = {
  '2x2': { name: '2 × 2', cols: '1fr 1fr', rows: '1fr 1fr', areas: '"a b" "c d"', cells: ['a', 'b', 'c', 'd'] },
  '1+2': { name: '1 grande + 2', cols: '2fr 1fr', rows: '1fr 1fr', areas: '"a b" "a c"', cells: ['a', 'b', 'c'] },
  '1+3': { name: '1 grande + 3', cols: '1fr 1fr 1fr', rows: '2fr 1fr', areas: '"a a a" "b c d"', cells: ['a', 'b', 'c', 'd'] },
  '2x1': { name: '2 lado a lado', cols: '1fr 1fr', rows: '1fr', areas: '"a b"', cells: ['a', 'b'] },
  '3x3': { name: '3 × 3', cols: '1fr 1fr 1fr', rows: '1fr 1fr 1fr', areas: '"a b c" "d e f" "g h i"', cells: ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i'] },
};

export const MV_DEFAULT: MultiviewCfg = { layout: '2x2', cells: ['proyeccion', 'palco', 'livestream', 'texto'] };

export function multiviewOf(settings: { multiview?: unknown } | null | undefined): MultiviewCfg {
  const m = settings?.multiview as Partial<MultiviewCfg> | undefined;
  const layout = m?.layout && m.layout in MV_LAYOUTS ? m.layout : MV_DEFAULT.layout;
  const cells = Array.isArray(m?.cells) ? m!.cells.map(String) : MV_DEFAULT.cells;
  return { layout, cells };
}
