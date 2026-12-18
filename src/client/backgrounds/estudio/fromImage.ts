// "Cores de uma imagem": de una foto o un video saca una paleta propia (4 tonos, de oscuro a claro) y ordena
// los visuales del Estudio por parecido. No usa la imagen en el fondo: solo sus colores, su luz y su composición.
import { analyze, type BgFeatures, type Frame, type Swatch } from '../../../shared/bgAnalyze';
import { tr } from '../../i18n';
import { drawEstudioFrame } from './engine';
import { imgPalId } from './catalog';
import type { EstItem } from './types';

const FW = 96, FH = 54;

/** Dibuja la fuente recortada a 16:9 (como "cubrir") en un canvas chico y devuelve sus píxeles. */
function grab(ctx: CanvasRenderingContext2D, src: CanvasImageSource, sw: number, sh: number): Frame {
  const r = FW / FH;
  let w = sw, h = sw / r;
  if (h > sh) { h = sh; w = sh * r; }
  ctx.drawImage(src, (sw - w) / 2, (sh - h) / 2, w, h, 0, 0, FW, FH);
  return { data: ctx.getImageData(0, 0, FW, FH).data, w: FW, h: FH };
}

/** Cuadros de una imagen (1) o de un video (8 seguidos, 0,15 s entre sí, desde el 15 % del video) y una miniatura. */
export async function framesOf(file: File): Promise<{ frames: Frame[]; thumb: string }> {
  const url = URL.createObjectURL(file);
  const cv = document.createElement('canvas');
  cv.width = FW; cv.height = FH;
  const ctx = cv.getContext('2d', { willReadFrequently: true })!;
  const big = document.createElement('canvas');
  big.width = 160; big.height = 90;
  const thumbOf = (src: CanvasImageSource, sw: number, sh: number) => {
    let w = sw, h = sw / (16 / 9);
    if (h > sh) { h = sh; w = sh * (16 / 9); }
    big.getContext('2d')!.drawImage(src, (sw - w) / 2, (sh - h) / 2, w, h, 0, 0, 160, 90);
    return big.toDataURL('image/jpeg', 0.8);
  };
  try {
    if (file.type.startsWith('image/')) {
      const im = new Image();
      im.src = url;
      await im.decode();
      return { frames: [grab(ctx, im, im.naturalWidth, im.naturalHeight)], thumb: thumbOf(im, im.naturalWidth, im.naturalHeight) };
    }
    const v = document.createElement('video');
    v.muted = true; v.playsInline = true; v.preload = 'auto'; v.src = url;
    await new Promise<void>((ok, bad) => { v.onloadeddata = () => ok(); v.onerror = () => bad(new Error(tr('Não consegui abrir esse vídeo', 'No pude abrir ese video'))); });
    const dur = Number.isFinite(v.duration) && v.duration > 0 ? v.duration : 4;
    const t0 = Math.min(dur * 0.15, Math.max(0, dur - 1.3));
    const frames: Frame[] = [];
    let thumb = '';
    for (let i = 0; i < 8; i++) {
      await new Promise<void>(ok => { v.onseeked = () => ok(); v.currentTime = Math.min(dur - 0.05, t0 + i * 0.15); });
      frames.push(grab(ctx, v, v.videoWidth, v.videoHeight));
      if (!thumb) thumb = thumbOf(v, v.videoWidth, v.videoHeight);
    }
    return { frames, thumb };
  } finally {
    URL.revokeObjectURL(url);
  }
}

const rgb = (hex: string) => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
const hex = (c: number[]) => `#${c.map(x => Math.round(Math.max(0, Math.min(255, x))).toString(16).padStart(2, '0')).join('')}`;
const mix = (a: string, b: string, k: number) => { const x = rgb(a), y = rgb(b); return hex(x.map((v, i) => v + (y[i] - v) * k)); };
const lumOf = (h: string) => { const [r, g, b] = rgb(h); return (0.3 * r + 0.59 * g + 0.11 * b) / 255; };

/**
 * Paleta de 4 tonos para la rampa del Estudio: el más oscuro (llevado casi a negro, para que la letra se lea),
 * dos medios (los colores con más presencia y más saturados) y el más claro.
 */
export function imagePalette(sw: Swatch[]): string[] {
  const list = [...sw].sort((a, b) => a.lum - b.lum);
  if (!list.length) return ['#050a18', '#123a8c', '#3fa2ff', '#e8f4ff'];
  const dark = list[0].hex, light = list[list.length - 1].hex;
  const mids = list.slice(1, -1).sort((a, b) => b.share * (0.4 + b.sat) - a.share * (0.4 + a.sat)).slice(0, 2).sort((a, b) => a.lum - b.lum).map(s => s.hex);
  while (mids.length < 2) mids.push(mix(dark, light, mids.length ? 0.66 : 0.33));
  let c0 = dark;
  while (lumOf(c0) > 0.06) c0 = mix(c0, '#000000', 0.35);
  let c3 = light;
  if (lumOf(c3) < 0.55) c3 = mix(c3, '#ffffff', 0.45);
  return [c0, mids[0], mids[1], c3];
}

/** Qué tan distinto se ve un cuadro de otro (luz, contraste, bordes, brillo central, puntos, bandas, textura). */
function distance(a: BgFeatures, b: BgFeatures): number {
  const w: [keyof BgFeatures, number][] = [
    ['lum', 2], ['contrast', 2.5], ['edges', 1.5], ['horiz', 0.8], ['vert', 0.8], ['diag', 0.6], ['coherence', 0.6],
    ['centerGlow', 1.4], ['topLight', 1], ['lightY', 0.8], ['spots', 1.6], ['bands', 1], ['detail', 1.6],
  ];
  let d = 0;
  for (const [k, kw] of w) d += kw * Math.abs(Number(a[k]) - Number(b[k]));
  return d;
}

/** Ordena los visuales por parecido con la referencia: dibuja cada uno chico con la paleta de la imagen y los compara. */
export async function rankLooks(ref: BgFeatures, pal: string[], looks: EstItem[]): Promise<string[]> {
  const cv = document.createElement('canvas');
  cv.width = FW; cv.height = FH;
  const g = cv.getContext('2d', { willReadFrequently: true })!;
  const pid = imgPalId(pal);
  const out: { id: string; d: number }[] = [];
  for (let i = 0; i < looks.length; i++) {
    drawEstudioFrame(cv, { look: looks[i].id, pal: pid }, 4);
    out.push({ id: looks[i].id, d: distance(ref, analyze([{ data: g.getImageData(0, 0, FW, FH).data, w: FW, h: FH }])) });
    if (i % 12 === 11) await new Promise(r => setTimeout(r, 0)); // no congela la ventana
  }
  return out.sort((a, b) => a.d - b.d).map(x => x.id);
}

/** Todo junto: archivo → miniatura, paleta propia (id para `pal`) y visuales ordenados. */
export async function fromImage(file: File, looks: EstItem[]) {
  const { frames, thumb } = await framesOf(file);
  const feat = analyze(frames);
  const cols = imagePalette(feat.palette);
  return { thumb, pal: imgPalId(cols), colors: cols, looks: await rankLooks(feat, cols, looks.filter(l => !l.cam)) };
}
