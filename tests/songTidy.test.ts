import { describe, it, expect } from 'vitest';
import { tidySong, tidyTitle, tidyLine } from '../src/shared/songTidy';
import type { Song } from '../src/shared/types';

describe('unificar letras del banco', () => {
  it('títulos: sin número delante, sin punto final, mayúsculas parejas', () => {
    expect(tidyTitle('001. Chuva de graça')).toBe('Chuva de Graça');
    expect(tidyTitle('002. Abra os olhos do meu coração.')).toBe('Abra os Olhos do Meu Coração');
    expect(tidyTitle('321. AOs TEUS PÉS')).toBe('Aos Teus Pés');
    expect(tidyTitle('tua fidelidade')).toBe('Tua Fidelidade');
    expect(tidyTitle('Oceanos (Onde Meus Pés Podem Falhar)')).toBe('Oceanos (Onde Meus Pés Podem Falhar)');
    expect(tidyTitle('O nome de Jesus')).toBe('O Nome de Jesus');
  });
  it('líneas: sin coma ni punto final; ? y ! se quedan', () => {
    expect(tidyLine('  Santo,  santo, ')).toBe('Santo, santo');
    expect(tidyLine('Quem é Ele?')).toBe('Quem é Ele?');
    expect(tidyLine('Aleluia!')).toBe('Aleluia!');
    expect(tidyLine('Abra os olhos do meu coração//')).toBe('Abra os olhos do meu coração');
    expect(tidyLine('0 Senhor da ceifa')).toBe('O Senhor da ceifa');
  });
  it('partes repetidas una vez, el orden las repite; la estrofa repetida pasa a Coro', () => {
    const s: Song = { id: 'x', title: '010. teste', order: ['v1', 'v2', 'v3', 'v4'], sections: [
      { id: 'v1', kind: 'verse', label: 'Estrofa 1', lines: ['Primeira linha,'] },
      { id: 'v2', kind: 'verse', label: 'Estrofa 2', lines: ['Refrão aqui.'] },
      { id: 'v3', kind: 'verse', label: 'Estrofa 3', lines: ['(Coro)'] },
      { id: 'v4', kind: 'verse', label: 'Estrofa 4', lines: ['Refrão aqui'] },
    ] } as Song;
    const t = tidySong(s);
    expect(t.title).toBe('Teste');
    expect(t.sections.map(x => `${x.label}:${x.lines.join('|')}`)).toEqual(['Estrofa 1:Primeira linha', 'Coro:Refrão aqui']);
    expect(t.order).toEqual(['v1', 'v2', 'v2']);
  });
});
