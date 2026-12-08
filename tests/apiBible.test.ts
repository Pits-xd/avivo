import { describe, expect, it } from 'vitest';
import { USFM, versesFromContent, isApiId } from '../src/server/apiBible';

// Contenido inventado con la forma del JSON de API.Bible (no se guarda texto con derechos en el repo).
const t = (text: string, v: number) => ({ type: 'text', text, attrs: { verseId: `JHN.3.${v}` } });
const num = (v: number) => ({ type: 'tag', name: 'verse', attrs: { number: String(v) }, items: [{ type: 'text', text: String(v) }] });
const content = [
  { type: 'tag', name: 'para', items: [num(1), t('Primeiro versículo. ', 1), num(2), t('Segundo começa:', 2)] },
  { type: 'tag', name: 'para', items: [t('— e segue no outro parágrafo', 2), t(', com vírgula.', 2)] },
  { type: 'tag', name: 'para', items: [num(3), t('Terceiro.', 3), { type: 'text', text: 'Outro capítulo', attrs: { verseId: 'JHN.4.1' } }] },
];

describe('API.Bible', () => {
  it('66 libros en USFM', () => {
    expect(USFM).toHaveLength(66);
    expect(USFM[42]).toBe('JHN');
    expect(USFM[65]).toBe('REV');
  });
  it('junta el texto de cada versículo sin los números', () => {
    expect(versesFromContent(content, 43, 3)).toEqual([
      'Primeiro versículo.',
      'Segundo começa: — e segue no outro parágrafo, com vírgula.',
      'Terceiro.',
    ]);
  });
  it('ids de internet', () => {
    expect(isApiId('api-naa')).toBe(true);
    expect(isApiId('blivre')).toBe(false);
  });
});
