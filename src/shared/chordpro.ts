const CHORD = /\[([^\]]+)\]/g;

export function stripChords(line: string): string {
  return line.replace(CHORD, '').replace(/\s{2,}/g, ' ').trim();
}

export function hasChords(line: string): boolean {
  return /\[[^\]]+\]/.test(line);
}

/** Convierte "[G]Santo [D]es" en { chords: "G     D", text: "Santo es" } para la pantalla de escenario. */
export function chordsAbove(line: string): { chords: string; text: string } {
  let text = '';
  let chords = '';
  let last = 0;
  for (const m of line.matchAll(CHORD)) {
    text += line.slice(last, m.index);
    const col = Math.max(text.length, chords.length ? chords.length + 1 : 0);
    chords = chords.padEnd(col, ' ') + m[1];
    last = m.index! + m[0].length;
  }
  text += line.slice(last);
  return { chords: chords.trimEnd(), text };
}
