import { existsSync, mkdtempSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { REMOTE_BASE, fetchMissingBibles } from '../src/server/remoteBibles';

const bible = (id: string) => JSON.stringify({ id, abbr: id.toUpperCase(), name: id, lang: 'es', license: 'x', books: [[['Texto']]] });

describe('Biblias por internet', () => {
  it('baja solo las que faltan, con la cabecera de la app', async () => {
    const root = mkdtempSync(join(tmpdir(), 'avivo-rb-'));
    const builtin = join(root, 'builtin'), dest = join(root, 'rede');
    mkdirSync(builtin);
    writeFileSync(join(builtin, 'rvr1960.json'), bible('rvr1960'));
    const calls: { url: string; h: any }[] = [];
    const fake = (async (url: string, init: any) => { calls.push({ url, h: init?.headers }); return new Response(bible(url.split('/').pop()!.slice(0, -5))); }) as typeof fetch;
    const got = await fetchMissingBibles([builtin, dest], dest, fake, ['rvr1960', 'ntv']);
    expect(got).toEqual(['ntv']);
    expect(calls).toEqual([{ url: `${REMOTE_BASE}/bibles/ntv.json`, h: { 'x-avivo': '1' } }]);
    expect(JSON.parse(readFileSync(join(dest, 'ntv.json'), 'utf8')).abbr).toBe('NTV');
  });

  it('sin internet o con respuesta mala no deja archivos', async () => {
    const root = mkdtempSync(join(tmpdir(), 'avivo-rb-'));
    const dest = join(root, 'rede');
    const offline = (async () => { throw new Error('sin red'); }) as typeof fetch;
    const bad = (async () => new Response('<html>no</html>')) as typeof fetch;
    expect(await fetchMissingBibles([dest], dest, offline, ['dhh'])).toEqual([]);
    expect(await fetchMissingBibles([dest], dest, bad, ['dhh'])).toEqual([]);
    expect(existsSync(join(dest, 'dhh.json'))).toBe(false);
  });
});
