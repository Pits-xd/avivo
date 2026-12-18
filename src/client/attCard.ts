import { attTotal, NAMED_LABEL, showDate, type AttCount } from '../shared/attendance';
import { jpegPdf } from '../shared/pdfImage';
import { tr } from './i18n';
import { logoUrlOf } from './outputs/useSettings';

/** Tarjeta de la asistencia (1080×1350): logo de la iglesia, título, fecha, cada grupo y el total. */
export const CARD_W = 1080, CARD_H = 1350;

/** Logo para la tarjeta: el del proyector; si es el de Avivo o no hay, el de la iglesia. */
export const cardLogo = (projLogo?: string | null) => logoUrlOf(projLogo && projLogo !== 'avivo' ? projLogo : 'igreja');

function loadImg(src: string): Promise<HTMLImageElement | null> {
  return new Promise(res => {
    const im = new Image();
    im.crossOrigin = 'anonymous';
    im.onload = () => res(im);
    im.onerror = () => res(null);
    im.src = src;
    setTimeout(() => res(null), 4000);
  });
}

export async function drawCard(c: AttCount, logo: string): Promise<HTMLCanvasElement> {
  const cv = document.createElement('canvas');
  cv.width = CARD_W; cv.height = CARD_H;
  const g = cv.getContext('2d')!;
  g.fillStyle = '#ffffff'; g.fillRect(0, 0, CARD_W, CARD_H);
  g.fillStyle = '#17324d'; g.fillRect(0, 0, CARD_W, 18);
  const font = (w: number, s: number) => `${w} ${s}px "Segoe UI", system-ui, sans-serif`;
  let y = 80;
  const im = await loadImg(logo);
  if (im && im.width && im.height) {
    // Cabe en una caja de 560×200 sin deformarse.
    const s = Math.min(560 / im.width, 200 / im.height);
    const w = im.width * s, h = im.height * s;
    g.drawImage(im, (CARD_W - w) / 2, y + (200 - h) / 2, w, h);
    y += 240;
  } else y += 20;
  g.textAlign = 'center';
  g.fillStyle = '#17324d';
  g.font = font(700, 58);
  g.fillText(c.title.trim() || tr('Assistência do culto', 'Asistencia del culto'), CARD_W / 2, y + 50, CARD_W - 120);
  g.fillStyle = '#5b6b7b';
  g.font = font(400, 36);
  g.fillText(showDate(c.date), CARD_W / 2, y + 108);
  y += 160;
  // Filas de grupos
  const rows = [...c.groups.filter(x => x.n > 0 || c.groups.length <= 8), ...(c.named ? [{ name: NAMED_LABEL, n: c.named }] : [])];
  const rowH = Math.min(64, (CARD_H - y - 300) / Math.max(1, rows.length));
  g.font = font(500, Math.min(38, rowH * 0.6));
  for (const r of rows) {
    g.fillStyle = '#e8edf2'; g.fillRect(110, y + rowH - 2, CARD_W - 220, 2);
    g.fillStyle = '#26323d'; g.textAlign = 'left'; g.fillText(r.name, 120, y + rowH * 0.68, CARD_W - 420);
    g.textAlign = 'right'; g.fillText(String(r.n), CARD_W - 120, y + rowH * 0.68);
    y += rowH;
  }
  // Total
  y += 50;
  g.fillStyle = '#17324d'; g.fillRect(110, y, CARD_W - 220, 170);
  g.fillStyle = '#ffffff';
  g.textAlign = 'left'; g.font = font(600, 44); g.fillText(tr('Total', 'Total'), 150, y + 102);
  g.textAlign = 'right'; g.font = font(800, 104); g.fillText(String(attTotal(c)), CARD_W - 150, y + 125);
  if (c.by) { g.fillStyle = '#8a97a4'; g.textAlign = 'center'; g.font = font(400, 26); g.fillText(`${tr('Contagem', 'Conteo')}: ${c.by}`, CARD_W / 2, CARD_H - 40); }
  return cv;
}

function download(blob: Blob, name: string) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

const fileName = (c: AttCount, ext: string) => `${tr('assistencia', 'asistencia')}-${c.date}.${ext}`;

export async function downloadPng(c: AttCount, logo: string) {
  const cv = await drawCard(c, logo);
  const b = await new Promise<Blob | null>(r => cv.toBlob(r, 'image/png'));
  if (b) download(b, fileName(c, 'png'));
}

export async function downloadPdf(c: AttCount, logo: string) {
  const cv = await drawCard(c, logo);
  const b = await new Promise<Blob | null>(r => cv.toBlob(r, 'image/jpeg', 0.92));
  if (!b) return;
  const pdf = jpegPdf(new Uint8Array(await b.arrayBuffer()), CARD_W, CARD_H);
  download(new Blob([pdf as Uint8Array<ArrayBuffer>], { type: 'application/pdf' }), fileName(c, 'pdf'));
}
