import { describe, it, expect } from 'vitest';
import { songTitleText, frameSlides, withBlankEnd, joinItems, slideNumber, hasTitleSlide } from '../src/shared/slides';
import { initialState, reduce } from '../src/shared/live';
import type { LiveItem, Slide } from '../src/shared/types';

const sl = (t: string): Slide => ({ label: 'Estrofa 1', lines: [t] });
const song = (title: string, n: number): LiveItem => ({ kind: 'song', title, refId: title, slides: frameSlides(title, Array.from({ length: n }, (_, i) => sl(`l${i}`))) });

describe('título y slide vacío de canciones', () => {
  it('título con número: NNN. TÍTULO en mayúsculas', () => {
    expect(songTitleText('1. Santo')).toBe('001. SANTO');
    expect(songTitleText('231 - Com muito louvor')).toBe('231. COM MUITO LOUVOR');
    expect(songTitleText('001 Chuva de Graça')).toBe('001. CHUVA DE GRAÇA');
  });
  it('sin número: solo el título', () => {
    expect(songTitleText('Caminho no Deserto')).toBe('CAMINHO NO DESERTO');
    expect(songTitleText('10 mil razões')).toBe('10 MIL RAZÕES');
  });
  it('frameSlides: título al inicio y vacío al final', () => {
    const s = frameSlides('5. Hino', [sl('a'), sl('b')]);
    expect(s.map(x => x.role)).toEqual(['title', undefined, undefined, 'blank']);
    expect(s[0].lines).toEqual(['005. HINO']);
    expect(s[3].lines).toEqual([]);
  });
  it('numeración: con título el índice, sin título índice + 1', () => {
    const a = song('A', 2);
    expect(hasTitleSlide(a)).toBe(true);
    expect(slideNumber(a, 0)).toBe(0);
    expect(slideNumber(a, 1)).toBe(1);
    expect(slideNumber({ slides: withBlankEnd([sl('x')]) }, 0)).toBe(1);
  });
});

describe('→ sobre el slide vacío termina la presentación', () => {
  it('avanza normal y al llegar al vacío final termina', () => {
    let s = reduce(initialState(), { t: 'show', item: song('A', 1) }, 0); // título, l0, vacío
    s = reduce(s, { t: 'next' }, 1);
    s = reduce(s, { t: 'next' }, 2);
    expect(s.index).toBe(2);
    expect(s.item).not.toBeNull();
    s = reduce(s, { t: 'next' }, 3);
    expect(s.item).toBeNull();
  });
  it('sin slide vacío (Biblia) no termina solo', () => {
    const bible: LiveItem = { kind: 'bible', title: 'Jo 3', slides: [sl('a'), sl('b')] };
    let s = reduce(initialState(), { t: 'show', item: bible, index: 1 }, 0);
    s = reduce(s, { t: 'next' }, 1);
    expect(s.item).not.toBeNull();
    expect(s.index).toBe(1);
  });
});

describe('presentación continua de varias canciones', () => {
  it('concatena con numeración corrida y solo termina en el último vacío', () => {
    const j = joinItems([song('A', 2), song('B', 1)], '2');
    expect(j.slides.length).toBe(4 + 3);
    expect(j.slides[3].role).toBe('blank');
    expect(j.slides[4].role).toBe('title');
    expect(slideNumber(j, 4)).toBe(4);
    let s = reduce(initialState(), { t: 'show', item: j, index: 3 }, 0);
    s = reduce(s, { t: 'next' }, 1); // del vacío de A al título de B
    expect(s.index).toBe(4);
    expect(s.item).not.toBeNull();
    s = reduce(s, { t: 'goto', index: 6 }, 2);
    s = reduce(s, { t: 'next' }, 3);
    expect(s.item).toBeNull();
  });
});
