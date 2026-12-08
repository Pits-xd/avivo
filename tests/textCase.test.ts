import { describe, it, expect } from 'vitest';
import { fixLineCase, fixTitleCase, fixSongCase } from '../src/shared/textCase';

describe('mismo formato en las letras', () => {
  it('línea en mayúsculas → normal, con los nombres propios', () => {
    expect(fixLineCase('DEUS FORTE COMO JESUS,')).toBe('Deus forte como Jesus,');
    expect(fixLineCase('O SENHOR ESTÁ NESTE LUGAR////')).toBe('O Senhor está neste lugar////');
    expect(fixLineCase('VEM ESPÍRITO SANTO, VEM SOBRE ISRAEL')).toBe('Vem Espírito Santo, vem sobre Israel');
  });
  it('cada línea empieza con mayúscula; lo demás no se toca', () => {
    expect(fixLineCase('e que nos ajuda')).toBe('E que nos ajuda');
    expect(fixLineCase('"oh, quão grande"')).toBe('"Oh, quão grande"');
    expect(fixLineCase('Grande é o Senhor')).toBe('Grande é o Senhor');
    expect(fixLineCase('EU')).toBe('EU'); // corta: no se toca
  });
  it('el senhor no se confunde dentro de otra palabra', () => {
    expect(fixLineCase('DEUSA NÃO')).toBe('Deusa não');
  });
  it('títulos y canciones', () => {
    expect(fixTitleCase('GRANDE É O SENHOR')).toBe('Grande é o Senhor');
    const s = { title: 'X', sections: [{ lines: ['Igual'] }] };
    expect(fixSongCase(s)).toBe(s);
    expect(fixSongCase({ title: 'X', sections: [{ lines: ['ALEGRIA DE TODA A TERRA'] }] }).sections[0].lines[0]).toBe('Alegria de toda a terra');
  });
});
