import { describe, expect, it } from 'vitest';
import { findSpokenRefs, readNumber } from '../src/shared/bible/spoken';

const one = (t: string) => {
  const r = findSpokenRefs(t);
  return r.length ? { book: r[0].book, chapter: r[0].chapter, from: r[0].from, to: r[0].to } : null;
};

describe('números dichos', () => {
  const n = (s: string) => readNumber(s.split(' '), 0)?.value;
  it('portugués', () => {
    expect(n('três')).toBe(undefined); // sin acento lo normaliza words(); aquí va directo
    expect(n('tres')).toBe(3);
    expect(n('dezesseis')).toBe(16);
    expect(n('vinte e tres')).toBe(23);
    expect(n('cento e dezenove')).toBe(119);
    expect(n('cento e cinquenta')).toBe(150);
  });
  it('español', () => {
    expect(n('dieciseis')).toBe(16);
    expect(n('veintitres')).toBe(23);
    expect(n('treinta y uno')).toBe(31);
    expect(n('ciento diecinueve')).toBe(119);
  });
  it('cifras', () => expect(n('16')).toBe(16));
  it('no junta dos números sueltos', () => expect(readNumber(['tres', 'dezesseis'], 0)).toEqual({ value: 3, next: 1 }));
});

describe('citas en la predicación', () => {
  it('João capítulo três versículo dezesseis', () =>
    expect(one('vamos abrir em João capítulo três versículo dezesseis')).toEqual({ book: 43, chapter: 3, from: 16, to: undefined }));
  it('sin las palabras capítulo/versículo', () =>
    expect(one('leia comigo joão três dezesseis')).toEqual({ book: 43, chapter: 3, from: 16, to: undefined }));
  it('Salmo vinte e três (solo capítulo)', () =>
    expect(one('o salmo vinte e três diz que o senhor é o meu pastor')).toEqual({ book: 19, chapter: 23, from: undefined, to: undefined }));
  it('rango de versículos', () =>
    expect(one('romanos capítulo oito versículos vinte e oito a trinta')).toEqual({ book: 45, chapter: 8, from: 28, to: 30 }));
  it('primeira carta aos coríntios', () =>
    expect(one('na primeira carta aos coríntios capítulo treze')).toEqual({ book: 46, chapter: 13, from: undefined, to: undefined }));
  it('español: primera de Corintios', () =>
    expect(one('en primera de corintios trece versículo cuatro')).toEqual({ book: 46, chapter: 13, from: 4, to: undefined }));
  it('español: Juan tres dieciséis', () =>
    expect(one('como dice juan capítulo tres versículo dieciséis')).toEqual({ book: 43, chapter: 3, from: 16, to: undefined }));
  it('Santiago / Tiago', () => {
    expect(one('santiago uno cinco')).toEqual({ book: 59, chapter: 1, from: 5, to: undefined });
    expect(one('tiago capítulo um versículo cinco')).toEqual({ book: 59, chapter: 1, from: 5, to: undefined });
  });
  it('1 João no se confunde con João', () =>
    expect(one('primeira de joão capítulo quatro versículo oito')).toEqual({ book: 62, chapter: 4, from: 8, to: undefined }));
  it('evangelho segundo João es João, no 2 João', () =>
    expect(one('o evangelho segundo joão capítulo um versículo um')).toEqual({ book: 43, chapter: 1, from: 1, to: undefined }));
  it('nombre de persona sin número no es cita', () => {
    expect(findSpokenRefs('o apóstolo joão escreveu com muito amor')).toEqual([]);
    expect(findSpokenRefs('marcos y lucas vinieron al culto')).toEqual([]);
  });
  it('capítulo que no existe no es cita', () => expect(findSpokenRefs('judas trinta')).toEqual([]));
  it('respeta la cantidad de versículos si se conoce', () => {
    const r = findSpokenRefs('joão três versículo noventa', () => 36);
    expect(r[0]).toMatchObject({ book: 43, chapter: 3 });
    expect(r[0].from).toBeUndefined();
  });
  it('varias citas en la misma frase', () => {
    const r = findSpokenRefs('veja romanos três vinte e três e depois romanos seis vinte e três');
    expect(r.map(x => `${x.book}:${x.chapter}:${x.from}`)).toEqual(['45:3:23', '45:6:23']);
  });
  it('lo que el motor oyó con micrófono real', () => {
    expect(one('o segunda de samuel vinte quinze')).toEqual({ book: 10, chapter: 20, from: 15, to: undefined });
    expect(one('primeira de correntes capítulo treze')).toEqual({ book: 46, chapter: 13, from: undefined, to: undefined });
  });
  it('libros mal oídos por cómo suenan', () => {
    expect(one('segunda corônicas sete quatorze')).toEqual({ book: 14, chapter: 7, from: 14, to: undefined });
    expect(one('segunda de cronica sete quatorze')).toEqual({ book: 14, chapter: 7, from: 14, to: undefined });
    expect(one('abacuque capítulo três versículo dezessete')).toEqual({ book: 35, chapter: 3, from: 17, to: undefined });
    expect(one('geremias vinte e nove onze')).toEqual({ book: 24, chapter: 29, from: 11, to: undefined });
    expect(one('felipense quatro treze')).toEqual({ book: 50, chapter: 4, from: 13, to: undefined });
    expect(one('deuteronómio seis cinco')).toEqual({ book: 5, chapter: 6, from: 5, to: undefined });
    expect(one('eclesiaste três um')).toEqual({ book: 21, chapter: 3, from: 1, to: undefined });
    expect(one('isaias quarenta trinta e um')).toEqual({ book: 23, chapter: 40, from: 31, to: undefined });
    expect(one('jenesis uno uno')).toEqual({ book: 1, chapter: 1, from: 1, to: undefined });
  });
  it('lo parecido no dispara citas con palabras comunes', () => {
    expect(findSpokenRefs('hoje vamos todos juntos três vezes')).toEqual([]);
    expect(findSpokenRefs('a gente tinha dois carros')).toEqual([]);
    expect(findSpokenRefs('o hermano tem trinta anos')).toEqual([]);
  });
});
