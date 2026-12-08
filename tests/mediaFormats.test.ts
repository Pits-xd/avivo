import { describe, it, expect } from 'vitest';
import { mediaKind, needsConversion, convertTarget, renamedFile, fmtDuration, acceptFor } from '../src/shared/mediaFormats';

describe('formatos de medios', () => {
  it('reconoce todos los tipos comunes', () => {
    expect(mediaKind('culto.MP4')).toBe('video');
    expect(mediaKind('viejo.avi')).toBe('video');
    expect(mediaKind('camara.MTS')).toBe('video');
    expect(mediaKind('pista.wma')).toBe('audio');
    expect(mediaKind('hino.flac')).toBe('audio');
    expect(mediaKind('foto.HEIC')).toBe('image');
    expect(mediaKind('arte.psd')).toBe('image');
    expect(mediaKind('logo.svg')).toBe('image');
    expect(mediaKind('notas.docx')).toBeNull();
    expect(mediaKind('sin-extension')).toBeNull();
  });

  it('solo convierte lo que el navegador no abre', () => {
    expect(needsConversion('a.mp4')).toBe(false);
    expect(needsConversion('a.mp3')).toBe(false);
    expect(needsConversion('a.png')).toBe(false);
    expect(needsConversion('a.wmv')).toBe(true);
    expect(convertTarget('a.wma')).toBe('mp3');
    expect(convertTarget('a.heic')).toBe('jpg');
    expect(convertTarget('a.tiff')).toBe('png');
    expect(convertTarget('a.jpg')).toBeNull();
  });

  it('renombrar conserva la extensión y limpia caracteres raros', () => {
    expect(renamedFile('fundo azul.mp4', 'Fundo Natal')).toBe('Fundo Natal.mp4');
    expect(renamedFile('fundo.mp4', 'Fundo Natal.mp4')).toBe('Fundo Natal.mp4');
    expect(renamedFile('fundo.mp4', 'a/b:c?')).toBe('a_b_c_.mp4');
    expect(renamedFile('fundo.mp4', '   ')).toBeNull();
  });

  it('formatea la duración', () => {
    expect(fmtDuration(65_000)).toBe('1:05');
    expect(fmtDuration(3_725_000)).toBe('1:02:05');
  });

  it('el selector de archivos acepta las extensiones raras', () => {
    expect(acceptFor('audio')).toContain('.wma');
    expect(acceptFor('video')).toContain('.avi');
    expect(acceptFor('image')).toContain('.heic');
  });
});
