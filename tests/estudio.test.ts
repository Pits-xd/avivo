import { describe, expect, it } from 'vitest';
import { LOOKS, FINISHES, PALETTES, LOOK_CATS, FIN_CATS, estValues, estId, findLook, findFinish, matches, randomDesign, EST_DEFAULTS } from '../src/client/backgrounds/estudio/catalog';
import { encodeDesign, decodeDesign } from '../src/client/backgrounds/estudio/code';
import { imgPalId, findPalette } from '../src/client/backgrounds/estudio/catalog';
import { imagePalette } from '../src/client/backgrounds/estudio/fromImage';
import { findGenerator, defaultsFor } from '../src/client/backgrounds/generators';

describe('Estudio de fondos: catálogo', () => {
  it('trae 95 visuales, 48 acabados y 15 paletas con ids únicos', () => {
    expect(LOOKS).toHaveLength(102); // 95 + 7 de cámara
    expect(FINISHES).toHaveLength(48);
    expect(PALETTES).toHaveLength(15);
    for (const list of [LOOKS, FINISHES, PALETTES]) expect(new Set(list.map(x => x.id)).size).toBe(list.length);
  });
  it('cada item tiene nombre en portugués y español y una categoría conocida', () => {
    const lc = new Set(LOOK_CATS.map(c => c.id)), fc = new Set(FIN_CATS.map(c => c.id));
    for (const l of LOOKS) { expect(l.pt && l.es).toBeTruthy(); expect(lc.has(l.cat as never)).toBe(true); }
    for (const f of FINISHES) { expect(f.pt && f.es).toBeTruthy(); expect(fc.has(f.cat as never)).toBe(true); }
  });
  it('no hay nada de Navidad', () => {
    const all = [...LOOKS, ...FINISHES, ...PALETTES].map(x => `${x.pt} ${x.es}`.toLowerCase()).join(' ');
    expect(all).not.toMatch(/navid|natal|advient|advento|pesebre|presépio|nieve|neve|reno/);
  });
  it('los valores raros se corrigen y los ids desconocidos caen en uno válido', () => {
    const v = estValues({ speed: 99, bright: 'x', look: 'no-existe', fin: 'tampoco' });
    expect(v.speed).toBe(3);
    expect(v.bright).toBe(1);
    expect(findLook(v.look).id).toBe('malla');
    expect(findFinish(v.fin).id).toBe('limpio');
  });
  it('busca sin acentos en los dos idiomas', () => {
    expect(matches({ pt: 'Céu aberto', es: 'Cielo abierto' }, 'ceu')).toBe(true);
    expect(matches({ pt: 'Céu aberto', es: 'Cielo abierto' }, 'CIELO')).toBe(true);
    expect(matches({ pt: 'Céu aberto', es: 'Cielo abierto' }, 'xyz')).toBe(false);
  });
  it('el azar siempre da ids que existen', () => {
    for (let i = 0; i < 50; i++) {
      const d = randomDesign();
      expect(LOOKS.some(l => l.id === d.look)).toBe(true);
      expect(FINISHES.some(f => f.id === d.fin)).toBe(true);
      expect(PALETTES.some(p => p.id === d.pal)).toBe(true);
    }
  });
});

describe('Estudio de fondos: integración y Código Avivo', () => {
  it('findGenerator arma un generador por visual con acabado y paleta por defecto', () => {
    const g = findGenerator(estId('portal'));
    expect(g.estudio).toBe(true);
    expect(g.id).toBe('est:portal');
    const d = defaultsFor(g);
    expect(d.fin).toBe('limpio');
    expect(d.pal).toBe('original');
    expect(d.speed).toBe(1);
  });
  it('el código lleva el diseño y vuelve igual', () => {
    const v = { ...EST_DEFAULTS, look: 'rayos-dorados', fin: 'vitral', pal: 'dorado', speed: 0.5, grain: 0.6 };
    const code = encodeDesign(v);
    expect(code).toMatch(/^AV1-[a-z0-9.-]+$/);
    expect(code.length).toBeLessThan(50);
    expect(decodeDesign(code)).toEqual(v);
  });
  it('el código lleva la capa y la zona de letra', () => {
    const v = { ...EST_DEFAULTS, look: 'portal', layer: 'logo', safe: 0.6, layerA: 0.5 };
    const back = decodeDesign(encodeDesign(v))!;
    expect(back.layer).toBe('logo');
    expect(back.safe).toBe(0.6);
    expect(back.layerA).toBe(0.5);
  });
  it('un código roto o de otra cosa no hace nada', () => {
    expect(decodeDesign('hola')).toBeNull();
    expect(decodeDesign('AV1-@@@')).toBeNull();
    expect(decodeDesign('AV1-' + btoa('{"l":"no-existe"}'))).toBeNull();
  });
});

describe('cores de uma imagem', () => {
  it('la paleta propia viaja en el id y en el Código Avivo', () => {
    const id = imgPalId(['#05030A', '#c2410c', '#fbbf24', '#fff3c4']);
    expect(id).toBe('img-05030ac2410cfbbf24fff3c4');
    expect(findPalette(id).colors).toEqual(['#05030a', '#c2410c', '#fbbf24', '#fff3c4']);
    expect(decodeDesign(encodeDesign({ ...EST_DEFAULTS, look: 'malla', pal: id }))?.pal).toBe(id);
  });
  it('imagePalette: de oscuro (casi negro) a claro, siempre 4 tonos', () => {
    const sw = (hex: string, lum: number, share = 0.2, sat = 0.5) => ({ hex, lum, share, sat, hue: 0 });
    const p = imagePalette([sw('#fbbf24', 0.7), sw('#7a2a10', 0.25), sw('#c2410c', 0.4), sw('#3a2010', 0.15)]);
    expect(p).toHaveLength(4);
    const lum = (h: string) => { const [r, g, b] = [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)); return (0.3 * r + 0.59 * g + 0.11 * b) / 255; };
    expect(lum(p[0])).toBeLessThanOrEqual(0.06);
    expect(lum(p[3])).toBeGreaterThan(lum(p[1]));
    expect(imagePalette([])).toHaveLength(4);
  });
});
