import { describe, expect, it } from 'vitest';
import { FiltersEngine, Request } from '@ghostery/adblocker';
import { AVIVO_EXCEPTIONS } from '../src/server/adblockRules';

// Reglas genéricas como las de EasyList: sin las excepciones bloquearían archivos del propio Avivo.
const GENERIC = '||doubleclick.net^\n/banner_\n/ads/*';

describe('excepciones de Avivo en el bloqueador', () => {
  const engine = FiltersEngine.parse(`${GENERIC}\n${AVIVO_EXCEPTIONS.join('\n')}`);
  const blocked = (url: string, sourceUrl: string, type: 'image' | 'xhr' = 'image') =>
    engine.match(Request.fromRawDetails({ url, sourceUrl, type })).match;

  it('no toca los archivos ni las pantallas de Avivo', () => {
    expect(blocked('http://localhost:3000/media/banner_culto.jpg', 'http://localhost:3000/operador')).toBe(false);
    expect(blocked('http://127.0.0.1:3000/ads/aviso.png', 'http://127.0.0.1:3000/proyector')).toBe(false);
  });
  it('sigue bloqueando anuncios de verdad', () => {
    expect(blocked('https://googleads.g.doubleclick.net/pagead/id', 'https://www.youtube-nocookie.com/embed/x', 'xhr')).toBe(true);
  });
});
