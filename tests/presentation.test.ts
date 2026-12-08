import { describe, it, expect } from 'vitest';
import { cleanName, filterPresentations, isWide, newPresId, pageFile, pageUrl, parseManifest, presentationItem, PRES_ID, thumbFile, type PresManifest } from '../src/shared/presentation';
import { screenContent } from '../src/shared/screen';
import { initialState, reduce } from '../src/shared/live';
import { detectConverters, OFFICE_EXT, type DetectEnv } from '../src/server/presentations';

const man = (over: Partial<PresManifest> = {}): PresManifest => ({ id: 'pr-abc123', name: 'Prédica', pages: 3, createdAt: 10, w: 1920, h: 1080, ...over });

describe('apresentações: manifiesto y páginas', () => {
  it('nombres de archivo con relleno para que ordenen bien', () => {
    expect(pageFile(1)).toBe('p001.png');
    expect(pageFile(120)).toBe('p120.png');
    expect(thumbFile(7)).toBe('t007.jpg');
    const names = [10, 2, 1].map(pageFile).sort();
    expect(names).toEqual(['p001.png', 'p002.png', 'p010.png']);
  });
  it('newPresId cumple el patrón de ids', () => {
    for (let i = 0; i < 20; i++) expect(newPresId()).toMatch(PRES_ID);
  });
  it('cleanName quita la extensión y caracteres raros, nunca queda vacío', () => {
    expect(cleanName('Prédica  Domingo.PPTX')).toBe('Prédica Domingo');
    expect(cleanName('a/b:c.pdf')).toBe('a b c');
    expect(cleanName('.pdf')).toBe('Apresentação');
    expect(cleanName('x'.repeat(300)).length).toBe(120);
  });
  it('parseManifest valida id y páginas', () => {
    expect(parseManifest(man())).toMatchObject({ id: 'pr-abc123', pages: 3 });
    expect(parseManifest(man({ id: '../x' }))).toBeNull();
    expect(parseManifest(man({ pages: 0 }))).toBeNull();
    expect(parseManifest(man({ pages: 1.5 }))).toBeNull();
    expect(parseManifest(null)).toBeNull();
    expect(parseManifest({ ...man(), w: 'x' as any })?.w).toBe(1920);
  });
  it('buscador sin tildes y más nuevas primero', () => {
    const l = [man({ id: 'pr-aaaa', name: 'Oração', createdAt: 1 }), man({ id: 'pr-bbbb', name: 'Prédica', createdAt: 5 }), man({ id: 'pr-cccc', name: 'Predica 2', createdAt: 9 })];
    expect(filterPresentations(l, '').map(x => x.id)).toEqual(['pr-cccc', 'pr-bbbb', 'pr-aaaa']);
    expect(filterPresentations(l, 'predica').map(x => x.id)).toEqual(['pr-cccc', 'pr-bbbb']);
    expect(filterPresentations(l, 'oracao').map(x => x.id)).toEqual(['pr-aaaa']);
  });
  it('isWide distingue 16:9 de 4:3', () => {
    expect(isWide({ w: 1920, h: 1080 })).toBe(true);
    expect(isWide({ w: 1920, h: 1440 })).toBe(false);
  });
});

describe('apresentações: LiveItem y pantalla', () => {
  it('un slide por página, en orden, con imagen y miniatura', () => {
    const it = presentationItem(man());
    expect(it.kind).toBe('presentation');
    expect(it.refId).toBe('pr-abc123');
    expect(it.slides.map(s => s.label)).toEqual(['1', '2', '3']);
    expect(it.slides[1].img).toBe(pageUrl('pr-abc123', 2));
    expect(it.slides[2].thumb).toBe('/media/presentations/pr-abc123/t003.jpg');
  });
  it('la pantalla muestra la página como imagen sin recortar', () => {
    let s = reduce(initialState(), { t: 'show', item: presentationItem(man()) }, 0);
    let c = screenContent(s);
    expect(c.isMedia).toBe(true);
    expect(c.background).toEqual({ type: 'image', value: pageUrl('pr-abc123', 1), params: { fit: 'contain' } });
    s = reduce(s, { t: 'next' }, 1);
    expect(screenContent(s).background.value).toBe(pageUrl('pr-abc123', 2));
  });
  it('→ y ← pasan página y se detienen en los extremos; Esc termina', () => {
    let s = reduce(initialState(), { t: 'show', item: presentationItem(man()) }, 0);
    for (let i = 0; i < 5; i++) s = reduce(s, { t: 'next' }, i);
    expect(s.index).toBe(2);
    s = reduce(s, { t: 'prev' }, 9);
    expect(s.index).toBe(1);
    s = reduce(s, { t: 'end' }, 10);
    expect(s.item).toBeNull();
  });
});

describe('apresentações: detección de conversor', () => {
  const env = (platform: NodeJS.Platform, files: string[], which: Record<string, string> = {}): DetectEnv => ({
    platform, env: { ProgramFiles: 'C:\\Program Files', 'ProgramFiles(x86)': 'C:\\Program Files (x86)' },
    exists: p => files.includes(p), which: c => which[c] ?? null,
  });
  it('Windows: PowerPoint primero y LibreOffice después', () => {
    const r = detectConverters(env('win32', ['C:\\Program Files\\Microsoft Office\\root\\Office16\\POWERPNT.EXE', 'C:\\Program Files\\LibreOffice\\program\\soffice.exe']));
    expect(r.map(c => c.kind)).toEqual(['powerpoint', 'libreoffice']);
  });
  it('Windows con Office 2013 en Program Files (x86)', () => {
    const r = detectConverters(env('win32', ['C:\\Program Files (x86)\\Microsoft Office\\Office15\\POWERPNT.EXE']));
    expect(r).toEqual([{ kind: 'powerpoint', path: 'C:\\Program Files (x86)\\Microsoft Office\\Office15\\POWERPNT.EXE' }]);
  });
  it('sin nada instalado no hay conversor', () => {
    expect(detectConverters(env('win32', []))).toEqual([]);
    expect(detectConverters(env('darwin', []))).toEqual([]);
    expect(detectConverters(env('linux', []))).toEqual([]);
  });
  it('Mac y Linux usan LibreOffice', () => {
    expect(detectConverters(env('darwin', ['/Applications/LibreOffice.app/Contents/MacOS/soffice']))[0].kind).toBe('libreoffice');
    expect(detectConverters(env('linux', [], { soffice: '/usr/bin/soffice' }))[0]).toEqual({ kind: 'libreoffice', path: '/usr/bin/soffice' });
  });
  it('extensiones de Office aceptadas', () => {
    for (const n of ['a.pptx', 'a.PPT', 'a.odp', 'a.ppsx']) expect(OFFICE_EXT.test(n)).toBe(true);
    for (const n of ['a.pdf', 'a.docx', 'a.key']) expect(OFFICE_EXT.test(n)).toBe(false);
  });
});
