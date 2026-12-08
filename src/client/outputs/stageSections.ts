// Colores de las secciones en el Palco: el que canta ve de un vistazo dónde está (Estrofa, Coro, Puente…).
// Las etiquetas se guardan en español (Estrofa, Coro, Puente…) y también llegan en portugués (Verso, Refrão, Ponte…).

export interface Section {
  kind: 'verse' | 'pre' | 'chorus' | 'bridge' | 'end' | 'intro' | 'bible' | 'other';
  /** Color fuerte (bloques, barra, etiqueta). */
  color: string;
  /** Color del texto del siguiente (más claro, se lee sobre negro). */
  text: string;
  /** Rótulo corto para el mapa (E1, PC, C, P, F…). */
  short: (label: string) => string;
}

const num = (l: string) => (l.match(/\d+/)?.[0] ?? '');
const mk = (kind: Section['kind'], color: string, text: string, pre: string): Section => ({ kind, color, text, short: l => `${pre}${num(l)}` });

const S = {
  pre: mk('pre', '#a78bfa', '#d8ccff', 'PC'),
  chorus: mk('chorus', '#fdb913', '#ffe39a', 'C'),
  bridge: mk('bridge', '#34d399', '#a7f3d0', 'P'),
  end: mk('end', '#f87171', '#fecaca', 'F'),
  intro: mk('intro', '#94a3b8', '#cbd5e1', 'I'),
  verse: mk('verse', '#38bdf8', '#bae6fd', 'E'),
  bible: { kind: 'bible', color: '#60a5fa', text: '#bfdbfe', short: (l: string) => l.split(':').pop() ?? l } as Section,
  other: mk('other', '#64748b', '#cbd5e1', ''),
};

const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

export function sectionOf(label: string): Section {
  const l = norm(label.trim());
  if (!l) return S.other;
  if (/^\d+:\d+/.test(l)) return S.bible; // "3:16"
  if (/pre[-\s]?(coro|refrao|chorus)/.test(l)) return S.pre;
  if (/^(coro|refrao|refrain|chorus|estribillo)/.test(l)) return S.chorus;
  if (/^(puente|ponte|bridge)/.test(l)) return S.bridge;
  if (/^(final|coda|outro|fim|fin|tag|ending)/.test(l)) return S.end;
  if (/^(intro|interludio|instrumental)/.test(l)) return S.intro;
  if (/^(estrofa|verso|verse|estrofe|parte)/.test(l)) return S.verse;
  return { ...S.other, short: lab => lab.slice(0, 3).toUpperCase() };
}
