// Mismo formato en todas las letras: ninguna línea toda en MAYÚSCULAS y cada línea empieza con mayúscula.
// (Si se quiere todo en mayúsculas en pantalla, eso lo hace el tema: "Maiúsculas", sin tocar la letra guardada.)

/** Nombres que siempre van con mayúscula (pt/es), para no perderlos al pasar una línea a minúsculas. */
const PROPER = [
  'Deus', 'Dios', 'Jesus', 'Jesús', 'Cristo', 'Senhor', 'Señor', 'Espírito Santo', 'Espíritu Santo', 'Jeová', 'Jehová', 'Javé', 'Yahweh',
  'Emanuel', 'Messias', 'Mesías', 'Israel', 'Sião', 'Sion', 'Jerusalém', 'Jerusalén', 'Calvário', 'Calvario', 'Belém', 'Belén', 'Jordão', 'Jordán',
  'Abraão', 'Abraham', 'Davi', 'David', 'Moisés', 'Judá', 'Maria', 'María', 'Golgóta', 'Gólgota', 'Canaã', 'Canaán', 'Elohim', 'Adonai', 'El Shaddai',
];
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const PROPER_RE = PROPER.map(w => [new RegExp(`(^|[^\\p{L}])(${esc(w.toLowerCase())})(?=$|[^\\p{L}])`, 'gu'), w] as const);

const letters = (s: string) => s.replace(/[^\p{L}]/gu, '');
/** ¿La línea está toda en mayúsculas? (con al menos 4 letras, para no tocar "EU", "OH", siglas cortas). */
export const isShouting = (s: string) => { const l = letters(s); return l.length >= 4 && l === l.toUpperCase() && l !== l.toLowerCase(); };

/** Primera letra (después de signos y comillas) en mayúscula. */
export function capFirst(s: string): string {
  return s.replace(/^([^\p{L}]*)(\p{L})/u, (_m, pre: string, c: string) => pre + c.toUpperCase());
}

/** Una línea: si estaba toda en mayúsculas se pasa a minúsculas (con los nombres propios); siempre empieza con mayúscula. */
export function fixLineCase(line: string): string {
  let s = line;
  if (isShouting(s)) {
    s = s.toLowerCase();
    for (const [re, w] of PROPER_RE) s = s.replace(re, (_m, pre: string) => pre + w);
  }
  return capFirst(s);
}

/** Título: si está todo en mayúsculas, igual que una línea. */
export const fixTitleCase = (t: string) => (isShouting(t) ? fixLineCase(t) : t);

/** Aplica a una canción (secciones y título). Devuelve la misma si no cambió nada. */
export function fixSongCase<T extends { title: string; sections: { lines: string[] }[] }>(song: T): T {
  let changed = false;
  const sections = song.sections.map(sec => {
    const lines = sec.lines.map(l => { const n = fixLineCase(l); if (n !== l) changed = true; return n; });
    return changed ? { ...sec, lines } : sec;
  });
  const title = fixTitleCase(song.title);
  if (title !== song.title) changed = true;
  return changed ? { ...song, title, sections } : song;
}
