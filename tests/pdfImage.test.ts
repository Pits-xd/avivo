import { describe, expect, it } from 'vitest';
import { jpegPdf } from '../src/shared/pdfImage';

const latin = (b: Uint8Array) => Array.from(b, x => String.fromCharCode(x)).join('');

describe('jpegPdf', () => {
  const jpeg = new Uint8Array([0xff, 0xd8, 1, 2, 3, 0xff, 0xd9]);
  const pdf = latin(jpegPdf(jpeg, 1080, 1350));

  it('es un PDF de una página con la imagen', () => {
    expect(pdf.startsWith('%PDF-1.4')).toBe(true);
    expect(pdf.trimEnd().endsWith('%%EOF')).toBe(true);
    expect(pdf).toContain('/Type /Page ');
    expect(pdf).toContain('/Filter /DCTDecode');
    expect(pdf).toContain('/Width 1080 /Height 1350');
    expect(pdf).toContain(`/Length ${jpeg.length}`);
  });
  it('la tabla xref apunta al comienzo de cada objeto', () => {
    const xref = pdf.slice(pdf.indexOf('\nxref\n'));
    const offs = [...xref.matchAll(/^(\d{10}) 00000 n/gm)].map(m => Number(m[1]));
    expect(offs.length).toBe(5);
    offs.forEach((o, i) => expect(pdf.slice(o, o + 8)).toBe(`${i + 1} 0 obj\n`));
    const start = Number(pdf.match(/startxref\n(\d+)/)![1]);
    expect(pdf.slice(start, start + 4)).toBe('xref');
  });
});
