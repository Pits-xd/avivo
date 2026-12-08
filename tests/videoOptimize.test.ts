import { describe, it, expect } from 'vitest';
import { buildArgs, needsOptimize, parseProbe, progressPct, type ProbeInfo } from '../src/server/videoOptimize';

const ok: ProbeInfo = { container: 'mov,mp4,m4a,3gp,3g2,mj2', vcodec: 'h264', acodec: 'aac', pixFmt: 'yuv420p', width: 1920, height: 1080, bitrate: 4_000_000, durationMs: 60000 };

describe('video: ¿hay que convertirlo?', () => {
  it('h264/aac en mp4 a 1080p y <8 Mbps se deja como está', () => {
    expect(needsOptimize(ok)).toBe(false);
    expect(needsOptimize({ ...ok, acodec: null })).toBe(false); // sin audio
  });
  it('otro códec, contenedor, audio, formato de pixel, tamaño o bitrate → convertir', () => {
    expect(needsOptimize({ ...ok, vcodec: 'hevc' })).toBe(true);
    expect(needsOptimize({ ...ok, vcodec: 'vp9', container: 'matroska,webm' })).toBe(true);
    expect(needsOptimize({ ...ok, container: 'matroska,webm' })).toBe(true);
    expect(needsOptimize({ ...ok, acodec: 'ac3' })).toBe(true);
    expect(needsOptimize({ ...ok, pixFmt: 'yuv420p10le' })).toBe(true);
    expect(needsOptimize({ ...ok, width: 3840, height: 2160 })).toBe(true);
    expect(needsOptimize({ ...ok, bitrate: 20_000_000 })).toBe(true);
  });
});

describe('video: ffprobe y ffmpeg', () => {
  it('parseProbe lee la salida de ffprobe', () => {
    const p = parseProbe({
      streams: [{ codec_type: 'video', codec_name: 'h264', pix_fmt: 'yuv420p', width: 1280, height: 720 }, { codec_type: 'audio', codec_name: 'aac' }],
      format: { format_name: 'mov,mp4,m4a,3gp,3g2,mj2', bit_rate: '2500000', duration: '12.5' },
    });
    expect(p).toMatchObject({ vcodec: 'h264', acodec: 'aac', width: 1280, height: 720, bitrate: 2_500_000, durationMs: 12500 });
    expect(needsOptimize(p!)).toBe(false);
  });
  it('sin pista de video no es un video', () => {
    expect(parseProbe({ streams: [{ codec_type: 'audio', codec_name: 'aac' }], format: {} })).toBeNull();
    expect(parseProbe(null)).toBeNull();
  });
  it('progressPct: porcentaje por el tiempo, tope 99 hasta terminar', () => {
    expect(progressPct('out_time_us=30000000', 60000)).toBe(50);
    expect(progressPct('out_time_ms=30000000', 60000)).toBe(50);
    expect(progressPct('out_time_us=999999999', 60000)).toBe(99);
    expect(progressPct('frame=10', 60000)).toBeNull();
    expect(progressPct('out_time_us=100', 0)).toBeNull();
  });
  it('buildArgs: H.264 1080p ~4 Mbps + AAC', () => {
    const a = buildArgs('in.mov', 'out.mp4').join(' ');
    expect(a).toContain('libx264');
    expect(a).toContain('-b:v 4M');
    expect(a).toContain('-c:a aac');
    expect(a).toContain("min(1080,ih)");
    expect(a).toContain('+faststart');
    expect(a.endsWith('out.mp4')).toBe(true);
  });
});
