import { describe, expect, it } from 'vitest';
import { ReadingFollower, sameWord, words } from '../src/shared/bible/follow';

const V16 = 'Porque Deus amou o mundo de tal maneira que deu o seu Filho unigênito, para que todo aquele que nele crê não pereça, mas tenha a vida eterna.';
const V17 = 'Porque Deus enviou o seu Filho ao mundo, não para que condenasse o mundo, mas para que o mundo fosse salvo por ele.';
const V18 = 'Quem crê nele não é condenado; mas quem não crê já está condenado.';

/** Simula el motor: va mandando la frase parcial palabra por palabra y al final la frase completa. */
function read(f: ReadingFollower, text: string): number | null {
  const ws = text.split(' ');
  for (let i = 1; i <= ws.length; i++) if (f.hear(ws.slice(0, i).join(' '), false)) return i;
  return f.hear(text, true) ? ws.length : null;
}

describe('palabras', () => {
  it('quita acentos y signos', () => expect(words('Unigênito, crê!')).toEqual(['unigenito', 'cre']));
  it('tolera errores chicos y plurales', () => {
    expect(sameWord('unigenita', 'unigenito')).toBe(true);
    expect(sameWord('mundos', 'mundo')).toBe(true);
    expect(sameWord('de', 'e')).toBe(false);
    expect(sameWord('vida', 'ira')).toBe(false);
  });
});

describe('lectura por voz', () => {
  it('pasa cuando termina de leer el versículo, no antes', () => {
    const f = new ReadingFollower();
    f.setSlide([V16], [V17]);
    const at = read(f, V16);
    expect(at).not.toBeNull();
    expect(at!).toBeGreaterThan(words(V16).length * 0.8);
  });

  it('no pasa con la mitad del versículo', () => {
    const f = new ReadingFollower();
    f.setSlide([V16], [V17]);
    expect(read(f, 'Porque Deus amou o mundo de tal maneira que deu o seu Filho unigênito')).toBeNull();
  });

  it('aguanta palabras que el motor no oyó o entendió mal', () => {
    const f = new ReadingFollower();
    f.setSlide([V16], [V17]);
    const ruido = 'porque deus amou mundo de tal maneira que deu seu filho unigenita para que todo aquele que nele cre nao pereca mas tenha vida eterna';
    expect(read(f, ruido)).not.toBeNull();
  });

  it('pasa si el lector ya empezó el siguiente sin terminar bien el actual', () => {
    const f = new ReadingFollower();
    f.setSlide([V16], [V17]);
    expect(read(f, 'porque deus amou o mundo de tal maneira que deu o seu filho unigenito para que todo aquele porque deus enviou o seu filho')).not.toBeNull();
  });

  it('no se mueve con charla que no es el texto', () => {
    const f = new ReadingFollower();
    f.setSlide([V16], [V17]);
    expect(read(f, 'buenos días hermanos vamos a abrir la biblia en el evangelio de juan capítulo tres')).toBeNull();
    expect(f.progress).toBeLessThan(0.2);
  });

  it('en la última diapositiva no pide pasar', () => {
    const f = new ReadingFollower();
    f.setSlide([V18], null);
    expect(read(f, V18)).toBeNull();
  });

  it('con dos versiones sigue la que se esté leyendo', () => {
    const f = new ReadingFollower();
    const es = 'Porque de tal manera amó Dios al mundo, que ha dado a su Hijo unigénito, para que todo aquel que en él cree, no se pierda, mas tenga vida eterna.';
    f.setSlide([V16, es], [V17]);
    expect(read(f, es)).not.toBeNull();
  });

  it('versículo a versículo en un capítulo', () => {
    const f = new ReadingFollower();
    const vs = [V16, V17, V18];
    let i = 0;
    f.setSlide([vs[0]], [vs[1]]);
    for (const v of vs) {
      if (read(f, v) !== null) { i++; f.setSlide([vs[i]], vs[i + 1] ? [vs[i + 1]] : null); }
    }
    expect(i).toBe(2);
  });
});

describe('lectura continua (sin pausas entre versículos)', () => {
  it('sigue el capítulo con una sola frase larga del motor', () => {
    const f = new ReadingFollower();
    const vs = [V16, V17, V18];
    let i = 0;
    f.setSlide([vs[0]], [vs[1]]);
    const ws = vs.join(' ').split(' ');
    for (let n = 1; n <= ws.length; n++) {
      if (f.hear(ws.slice(0, n).join(' '), false)) { i++; f.setSlide([vs[i]], vs[i + 1] ? [vs[i + 1]] : null); }
    }
    expect(i).toBe(2);
  });
});
