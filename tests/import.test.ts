import { describe, it, expect } from 'vitest';
import { readFileSync, mkdtempSync, readdirSync, createWriteStream } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import yazl from 'yazl';
import { parseHolyricsTxt } from '../src/shared/import/holyricsTxt';
import { parseHolyricsJson } from '../src/shared/import/holyricsJson';
import { parseOpenLyrics } from '../src/shared/import/openlyrics';
import { parsePro6, rtfToText } from '../src/shared/import/pro6';
import { parsePlainTxt, detectLabel } from '../src/shared/import/plainTxt';
import { detectAndParse } from '../src/shared/import';
import { songToSlides } from '../src/shared/slides';
import { extractHbacMedia } from '../src/server/hbacMedia';

const fx = (f: string) => readFileSync(join(__dirname, 'fixtures', f), 'utf8');

describe('detectLabel', () => {
  it('reconoce etiquetas en PT/ES/EN', () => {
    expect(detectLabel('Refrão:')?.kind).toBe('chorus');
    expect(detectLabel('[Coro]')?.kind).toBe('chorus');
    expect(detectLabel('Chorus 2')?.kind).toBe('chorus');
    expect(detectLabel('Ponte')?.kind).toBe('bridge');
    expect(detectLabel('(Puente)')?.kind).toBe('bridge');
    expect(detectLabel('Pré-refrão')?.kind).toBe('prechorus');
    expect(detectLabel('Verso 2')?.kind).toBe('verse');
    expect(detectLabel('Final')?.kind).toBe('ending');
    expect(detectLabel('Nós Te louvamos')).toBeNull();
  });
});

describe('Holyrics TXT', () => {
  const s = parseHolyricsTxt(fx('holyrics.txt'), 'Grande é o Senhor.txt');
  it('título y artista del encabezado', () => {
    expect(s.title).toBe('Grande é o Senhor');
    expect(s.author).toBe('Adhemar de Campos');
  });
  it('etiquetas y coro repetido sin duplicar sección', () => {
    expect(s.sections.map(x => x.kind)).toEqual(['verse', 'chorus', 'bridge']);
    expect(songToSlides(s).map(x => x.label)).toEqual(['Estrofa 1', 'Coro', 'Puente', 'Coro']);
  });
});

describe('TXT simple', () => {
  it('sin etiquetas: cada bloque es una estrofa; crlf ok', () => {
    const s = parsePlainTxt(fx('simple.txt'), 'Mi canción.txt');
    expect(s.title).toBe('Mi canción');
    expect(s.sections.map(x => x.label)).toEqual(['Estrofa 1', 'Estrofa 2']);
    expect(s.sections[0].lines).toEqual(['Primera estrofa', 'linea dos']);
  });
});

describe('OpenLyrics', () => {
  const s = parseOpenLyrics(fx('openlyrics.xml'));
  it('título, autor, orden y acordes', () => {
    expect(s.title).toBe('Amazing Grace');
    expect(s.author).toBe('John Newton');
    expect(s.order).toEqual(['v1', 'c1', 'v2', 'c1']);
    expect(s.sections[0].lines).toEqual(['Amazing [G]grace how sweet', 'the sound & more']);
    expect(s.sections.find(x => x.id === 'c1')?.kind).toBe('chorus');
  });
});

describe('ProPresenter 6', () => {
  it('rtfToText', () => {
    expect(rtfToText(String.raw`{\rtf1{\fonttbl\f0 Helv;}\f0 Se\u241?or\par b\'f3veda}`)).toBe('Señor\nbóveda');
  });
  it('grupos y texto', () => {
    const s = parsePro6(fx('song.pro6'));
    expect(s.title).toBe('Cuán Grande Es Él');
    expect(s.sections.map(x => x.kind)).toEqual(['verse', 'chorus']);
    expect(s.sections[0].lines).toEqual(['Señor mi Dios', 'cuando yo pienso en la bóveda']);
    expect(s.sections[1].lines[1]).toBe('cuán grande es Él');
  });
});

describe('Holyrics JSON', () => {
  const list = parseHolyricsJson(JSON.parse(fx('holyrics.json')));
  it('párrafos con descripción y repetidos', () => {
    expect(list).toHaveLength(2);
    expect(list[0].title).toBe('Santo Espírito');
    expect(list[0].key).toBe('A');
    expect(songToSlides(list[0]).map(x => x.label)).toEqual(['Estrofa 1', 'Coro', 'Coro']);
  });
  it('letra como texto plano', () => {
    expect(list[1].sections).toHaveLength(2);
  });
});

describe('detectAndParse', () => {
  it('elige el formato por extensión/contenido', () => {
    expect(detectAndParse('a.xml', fx('openlyrics.xml'))[0].title).toBe('Amazing Grace');
    expect(detectAndParse('a.pro6', fx('song.pro6'))[0].title).toBe('Cuán Grande Es Él');
    expect(detectAndParse('a.json', fx('holyrics.json'))).toHaveLength(2);
    expect(detectAndParse('Grande é o Senhor.txt', fx('holyrics.txt'))[0].author).toBe('Adhemar de Campos');
  });
  it('ProPresenter 7 avisa', () => {
    expect(() => detectAndParse('a.pro', 'binario')).toThrow(/ProPresenter 7/);
  });
});

describe('extractHbacMedia', () => {
  it('copia solo imágenes y videos', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'hbac-'));
    const zipPath = join(dir, 'b.hbac');
    const z = new yazl.ZipFile();
    z.addBuffer(Buffer.from('img'), 'files/media/image/fondo.png');
    z.addBuffer(Buffer.from('vid'), 'files/media/video/loop.mp4');
    z.addBuffer(Buffer.from('db'), 'files/database.db');
    z.end();
    await new Promise(r => z.outputStream.pipe(createWriteStream(zipPath)).on('close', r));
    const out = join(dir, 'out');
    const r = await extractHbacMedia(zipPath, out);
    expect(r).toEqual({ images: 1, videos: 1, audios: 0, skipped: 0 });
    expect(readdirSync(out).sort()).toEqual(['fondo.png', 'loop.mp4']);
    // Importar otra vez no duplica.
    expect(await extractHbacMedia(zipPath, out)).toEqual({ images: 0, videos: 0, audios: 0, skipped: 2 });
    expect(readdirSync(out)).toHaveLength(2);
  });
});

describe('Holyrics JSON: orden de párrafos', () => {
  it('respeta el campo order "1,3,2,3"', () => {
    const [s] = parseHolyricsJson([{ title: 'X', order: '1,3,2,3', lyrics: { paragraphs: [
      { number: 1, description: '', text: 'uno' }, { number: 2, description: '', text: 'dos' }, { number: 3, description: '', text: 'coro' }] } }]);
    expect(songToSlides(s).map(x => x.lines[0])).toEqual(['uno', 'coro', 'dos', 'coro']);
  });
});
