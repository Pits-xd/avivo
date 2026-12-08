import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { generateKeyPairSync } from 'node:crypto';
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync, existsSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  SHELL, buildManifest, checkFile, installBuild, isComplete, isSafePath, listFiles, parseManifest, pickActive, prune, sha256, signText, verifyText,
} from '../electron/ota';

let tmp: string;
beforeEach(() => { tmp = mkdtempSync(join(tmpdir(), 'avivo-ota-')); });
afterEach(() => { rmSync(tmp, { recursive: true, force: true }); });

const keys = () => {
  const { publicKey, privateKey } = generateKeyPairSync('ed25519');
  return { pub: publicKey.export({ type: 'spki', format: 'pem' }).toString(), priv: privateKey.export({ type: 'pkcs8', format: 'pem' }).toString() };
};

/** Arma una carpeta de build con archivos dados y devuelve manifiesto + texto. */
function makeSource(dir: string, build: number, extra: Record<string, string> = {}, shell = SHELL) {
  const content: Record<string, string> = { 'client/index.html': `<html>${build}</html>`, 'client/assets/a.js': 'console.log(1)', 'server/start.mjs': `export const b=${build}`, ...extra };
  for (const [p, c] of Object.entries(content)) { mkdirSync(join(dir, p, '..'), { recursive: true }); writeFileSync(join(dir, p), c); }
  const man = buildManifest(listFiles(dir), { build, version: '1.0.' + build, shell });
  return { man, text: JSON.stringify(man), content };
}

describe('manifiesto', () => {
  it('lista archivos con tamaño y sha256, ordenados y con "/"', () => {
    const { man, content } = makeSource(join(tmp, 's'), 5);
    expect(man.files.map(f => f.path)).toEqual(['client/assets/a.js', 'client/index.html', 'server/start.mjs']);
    const f = man.files.find(x => x.path === 'client/index.html')!;
    expect(f.size).toBe(Buffer.byteLength(content['client/index.html']));
    expect(f.sha256).toBe(sha256(Buffer.from(content['client/index.html'])));
    expect(man.shell).toBe(SHELL);
  });

  it('parseManifest acepta uno válido y rechaza rutas peligrosas o faltantes', () => {
    const { man, text } = makeSource(join(tmp, 's'), 5);
    expect(parseManifest(text)?.build).toBe(5);
    const bad = (mut: (m: any) => void) => { const m = JSON.parse(text); mut(m); return parseManifest(JSON.stringify(m)); };
    expect(bad(m => { m.files[0].path = '../x'; })).toBeNull();
    expect(bad(m => { m.files[0].path = '/etc/passwd'; })).toBeNull();
    expect(bad(m => { m.files[0].path = 'a\\b'; })).toBeNull();
    expect(bad(m => { m.files[0].sha256 = 'zz'; })).toBeNull();
    expect(bad(m => { m.files = m.files.filter((f: any) => f.path !== 'server/start.mjs'); })).toBeNull();
    expect(bad(m => { m.files.push(m.files[0]); })).toBeNull();
    expect(bad(m => { m.build = 'x'; })).toBeNull();
    expect(parseManifest('no json')).toBeNull();
    expect(man.files.length).toBe(3);
  });

  it('isSafePath', () => {
    for (const p of ['client/index.html', 'a/b.c']) expect(isSafePath(p)).toBe(true);
    for (const p of ['', '/a', '../a', 'a/../b', 'a//b', 'a\\b', 'C:/x', './a', 5]) expect(isSafePath(p)).toBe(false);
  });
});

describe('firma ed25519', () => {
  it('verifica con la clave pública correcta y rechaza texto cambiado, otra clave o basura', () => {
    const k = keys(), other = keys();
    const text = JSON.stringify({ build: 1 });
    const sig = signText(text, k.priv);
    expect(verifyText(text, sig, k.pub)).toBe(true);
    expect(verifyText(text + ' ', sig, k.pub)).toBe(false);
    expect(verifyText(text, sig, other.pub)).toBe(false);
    expect(verifyText(text, '', k.pub)).toBe(false);
    expect(verifyText(text, 'no-es-base64!!', k.pub)).toBe(false);
    expect(verifyText(text, sig, 'no es una clave')).toBe(false);
  });

  it('la clave pública del repo es una ed25519 válida', () => {
    const pem = readFileSync(join(__dirname, '..', 'electron', 'ota-public-key.pem'), 'utf8');
    expect(verifyText('x', 'AAAA', pem)).toBe(false); // no lanza; solo no verifica
    expect(pem).toContain('BEGIN PUBLIC KEY');
    expect(pem).not.toContain('PRIVATE');
  });
});

describe('verificación de archivos', () => {
  it('checkFile compara tamaño y sha256', () => {
    const buf = Buffer.from('hola');
    const f = { path: 'a', size: 4, sha256: sha256(buf) };
    expect(checkFile(buf, f)).toBe(true);
    expect(checkFile(Buffer.from('holX'), f)).toBe(false);
    expect(checkFile(Buffer.from('hola!'), f)).toBe(false);
  });
});

describe('elegir la build activa', () => {
  const install = (ota: string, build: number, shell = SHELL) => {
    const src = join(tmp, `src-${build}`);
    const { text } = makeSource(src, build, {}, shell);
    const dest = join(ota, String(build));
    mkdirSync(ota, { recursive: true });
    for (const f of listFiles(src)) { mkdirSync(join(dest, f.path, '..'), { recursive: true }); writeFileSync(join(dest, f.path), readFileSync(join(src, f.path))); }
    writeFileSync(join(dest, 'ota.json'), text);
    return dest;
  };

  it('sin carpeta ota o vacía → null (usa la incluida)', () => {
    expect(pickActive(join(tmp, 'no-existe'), 100)).toBeNull();
    mkdirSync(join(tmp, 'ota'));
    expect(pickActive(join(tmp, 'ota'), 100)).toBeNull();
  });

  it('elige la más nueva completa, mayor que la incluida', () => {
    const ota = join(tmp, 'ota');
    install(ota, 150); install(ota, 200); install(ota, 90);
    const a = pickActive(ota, 100)!;
    expect(a.build).toBe(200);
    expect(a.dir).toBe(join(ota, '200'));
    expect(a.version).toBe('1.0.200');
  });

  it('ignora las que no son más nuevas que la incluida', () => {
    const ota = join(tmp, 'ota');
    install(ota, 100);
    expect(pickActive(ota, 100)).toBeNull();
  });

  it('salta una build incompleta o dañada y cae a la anterior completa', () => {
    const ota = join(tmp, 'ota');
    install(ota, 150);
    const d = install(ota, 200);
    rmSync(join(d, 'server', 'start.mjs'));
    expect(pickActive(ota, 100)!.build).toBe(150);
    expect(isComplete(d, 200)).toBe(false);
    writeFileSync(join(ota, '150', 'client', 'index.html'), 'truncado');
    expect(pickActive(ota, 100)).toBeNull();
  });

  it('salta una build cuyo ota.json no coincide con su carpeta, y la de un shell más nuevo', () => {
    const ota = join(tmp, 'ota');
    install(ota, 150);
    const d = install(ota, 200);
    const m = JSON.parse(readFileSync(join(d, 'ota.json'), 'utf8')); m.build = 201;
    writeFileSync(join(d, 'ota.json'), JSON.stringify(m));
    install(ota, 300, SHELL + 1);
    expect(pickActive(ota, 100)!.build).toBe(150);
  });

  it('ignora carpetas tmp- y archivos sueltos', () => {
    const ota = join(tmp, 'ota');
    install(ota, 150);
    mkdirSync(join(ota, 'tmp-999999'));
    writeFileSync(join(ota, 'current.json'), '{}');
    expect(pickActive(ota, 100)!.build).toBe(150);
  });
});

describe('instalar una build', () => {
  it('baja todo, verifica y deja la carpeta final con ota.json; no deja tmp', async () => {
    const pub = join(tmp, 'pub');
    const { man, text, content } = makeSource(pub, 500);
    const ota = join(tmp, 'ota'); mkdirSync(ota);
    const asked: string[] = [];
    const progress: number[] = [];
    const dir = await installBuild({
      man, manText: text, otaDir: ota,
      fetchFile: async p => { asked.push(p); return Buffer.from(content[p]); },
      onProgress: (d, t) => progress.push(Math.round((d / t) * 100)),
    });
    expect(dir).toBe(join(ota, '500'));
    expect(asked.sort()).toEqual(Object.keys(content).sort());
    expect(progress.at(-1)).toBe(100);
    expect(isComplete(dir, 500)).toBe(true);
    expect(readdirSync(ota)).toEqual(['500']);
    expect(pickActive(ota, 1)!.build).toBe(500);
  });

  it('un archivo corrupto aborta sin dejar nada a medias', async () => {
    const pub = join(tmp, 'pub');
    const { man, text, content } = makeSource(pub, 500);
    const ota = join(tmp, 'ota'); mkdirSync(ota);
    await expect(installBuild({
      man, manText: text, otaDir: ota,
      fetchFile: async p => Buffer.from(p === 'server/start.mjs' ? 'malicioso!!!!!!!!!!!' : content[p]),
    })).rejects.toThrow(/corrupto/);
    expect(readdirSync(ota)).toEqual([]);
  });

  it('un error de red aborta y no deja nada', async () => {
    const { man, text } = makeSource(join(tmp, 'pub'), 500);
    const ota = join(tmp, 'ota'); mkdirSync(ota);
    await expect(installBuild({ man, manText: text, otaDir: ota, fetchFile: async () => { throw new Error('404'); } })).rejects.toThrow('404');
    expect(readdirSync(ota)).toEqual([]);
  });

  it('copia de la build en uso lo que no cambió (mismo sha) y baja solo lo nuevo', async () => {
    const ota = join(tmp, 'ota'); mkdirSync(ota);
    const v1 = makeSource(join(tmp, 'pub1'), 100);
    const d1 = await installBuild({ man: v1.man, manText: v1.text, otaDir: ota, fetchFile: async p => Buffer.from(v1.content[p]) });
    const v2 = makeSource(join(tmp, 'pub2'), 200); // index.html y start.mjs cambian; assets/a.js igual
    const asked: string[] = [];
    const d2 = await installBuild({ man: v2.man, manText: v2.text, otaDir: ota, activeDir: d1, fetchFile: async p => { asked.push(p); return Buffer.from(v2.content[p]); } });
    expect(asked.sort()).toEqual(['client/index.html', 'server/start.mjs']);
    expect(isComplete(d2, 200)).toBe(true);
    expect(readFileSync(join(d2, 'client/assets/a.js'), 'utf8')).toBe('console.log(1)');
  });

  it('rechaza rutas con ".." en el manifiesto', async () => {
    const { man, text } = makeSource(join(tmp, 'pub'), 500);
    man.files[0] = { ...man.files[0], path: '../escape.txt' };
    const ota = join(tmp, 'ota'); mkdirSync(ota);
    await expect(installBuild({ man, manText: text, otaDir: ota, fetchFile: async () => Buffer.from('x') })).rejects.toThrow();
    expect(existsSync(join(tmp, 'escape.txt'))).toBe(false);
  });

  it('prune deja solo lo indicado', async () => {
    const ota = join(tmp, 'ota');
    for (const n of ['100', '200', '300', 'tmp-1']) mkdirSync(join(ota, n), { recursive: true });
    prune(ota, [join(ota, '200'), undefined, join(ota, '300')]);
    expect(readdirSync(ota).sort()).toEqual(['200', '300']);
  });
});
