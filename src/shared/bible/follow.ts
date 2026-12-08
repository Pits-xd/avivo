// Lectura por voz: sigue a quien lee y dice cuándo pasar a la siguiente diapositiva.
// Función pura (sin micrófono ni React): recibe el texto que va reconociendo el motor de voz
// y lo compara con el texto de la diapositiva en vivo. Probado en tests/follow.test.ts.

/** Palabras sin acentos ni signos, en minúscula. */
export function words(s: string): string[] {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
    .replace(/[^a-z0-9ñç\s]/g, ' ').split(/\s+/).filter(Boolean);
}

/** Vocabulario para el motor de voz: palabras en minúscula CON acentos (como las tiene el modelo). */
export function vocab(texts: string[]): string[] {
  const out = new Set<string>();
  for (const t of texts) for (const w of t.toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, ' ').split(/\s+/)) if (w) out.add(w);
  return [...out];
}

function lev(a: string, b: string, max: number): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    let best = i;
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      best = Math.min(best, cur[j]);
    }
    if (best > max) return max + 1;
    prev = cur;
  }
  return prev[b.length];
}

/** ¿El motor oyó esta palabra? Tolera errores chicos del reconocimiento y plurales. */
export function sameWord(heard: string, expected: string): boolean {
  if (heard === expected) return true;
  const n = Math.min(heard.length, expected.length);
  if (n < 4) return false;
  if (n >= 5 && (heard.startsWith(expected.slice(0, 5)) && expected.startsWith(heard.slice(0, 5)))) return true;
  return lev(heard, expected, n >= 7 ? 2 : 1) <= (n >= 7 ? 2 : 1);
}

export interface FollowOpts {
  /** Cuántas palabras puede saltarse el lector (o no oír el motor) de una vez. */
  window?: number;
  /** Palabras del inicio de la siguiente diapositiva que confirman que ya la está leyendo. */
  nextConfirm?: number;
}

/** Avance dentro de una diapositiva: hasta qué palabra se leyó (por cada línea/versión). */
class Track {
  pos = 0;
  constructor(readonly exp: string[]) {}
  /** Intenta avanzar con una palabra oída. */
  feed(w: string, window: number): boolean {
    for (let k = 0; k <= window && this.pos + k < this.exp.length; k++) {
      const e = this.exp[this.pos + k];
      // Saltar palabras solo con palabras con peso: "de", "e", "a" aparecen en todas partes.
      if (k > 0 && w.length < 4) break;
      if (sameWord(w, e)) { this.pos += k + 1; return true; }
    }
    return false;
  }
  get done(): boolean {
    const n = this.exp.length;
    if (!n) return false;
    const slack = n <= 4 ? 0 : Math.min(2, Math.floor(n * 0.15));
    return this.pos >= n - slack;
  }
}

/**
 * Uso:
 *   const f = new ReadingFollower();
 *   f.setSlide(['texto del versículo'], ['texto del siguiente']);   // cada vez que cambia el vivo
 *   f.hear('lo que va oyendo', false)  -> true si hay que pasar a la siguiente
 *   f.hear('frase completa', true)     -> al terminar cada frase (el motor reinicia el texto)
 */
export class ReadingFollower {
  private cur: Track[] = [];
  private next: Track[] = [];
  private used = 0; // palabras ya procesadas de la frase actual del motor
  private readonly window: number;
  private readonly nextConfirm: number;

  constructor(opts: FollowOpts = {}) {
    this.window = opts.window ?? 4;
    this.nextConfirm = opts.nextConfirm ?? 3;
  }

  /** Diapositiva en vivo (una línea por versión) y la siguiente, o null si es la última. */
  setSlide(current: string[], following: string[] | null) {
    this.cur = current.map(l => new Track(words(l))).filter(t => t.exp.length);
    this.next = (following ?? []).map(l => new Track(words(l))).filter(t => t.exp.length);
  }

  /** Cuánto se leyó de la diapositiva en vivo (0 a 1), para mostrar en el operador. */
  get progress(): number {
    return Math.max(0, ...this.cur.map(t => t.pos / t.exp.length));
  }

  hear(text: string, final: boolean): boolean {
    const all = words(text);
    // Frase más corta que la anterior: el motor empezó una frase nueva.
    if (all.length < this.used) this.used = 0;
    // El motor va corrigiendo la frase mientras habla; solo se usan las palabras nuevas.
    const fresh = all.slice(Math.min(this.used, all.length));
    this.used = final ? 0 : Math.max(this.used, all.length);
    let advance = false;
    for (const w of fresh) {
      for (const t of this.cur) t.feed(w, this.window);
      if (this.next.length && this.progress >= 0.5) {
        // La siguiente solo cuenta con la mitad de la actual ya leída y desde su primera palabra,
        // para no adelantarse cuando el versículo actual repite cómo empieza el otro.
        for (const t of this.next) if (t.pos > 0 || sameWord(w, t.exp[0])) t.feed(w, t.pos > 0 ? 1 : 0);
      }
      const curDone = this.cur.some(t => t.done);
      const nextStarted = this.next.some(t => t.pos >= Math.min(this.nextConfirm, t.exp.length));
      if (this.next.length && (curDone || nextStarted)) { advance = true; break; }
    }
    if (advance) this.used = final ? 0 : all.length;
    return advance;
  }
}
