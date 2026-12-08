import { pinFetch } from '../api';
import type { PresManifest } from '../../shared/presentation';

/** Cliente de las apresentações: lista, importar (PDF se dibuja aquí con pdf.js; PowerPoint se convierte a PDF en el servidor). */

export interface Converter { available: boolean; kind: 'powerpoint' | 'libreoffice' | null }
export type PresProgress = { stage: 'convert' } | { stage: 'page'; n: number; total: number } | { stage: 'save' };

async function j<T>(r: Response): Promise<T> {
  if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error ?? r.statusText);
  return r.json();
}
const jsonBody = (method: string, body: unknown) => ({ method, headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });

export const presApi = {
  list: () => pinFetch('/api/presentations').then(j<PresManifest[]>),
  converter: () => pinFetch('/api/presentations/converter').then(j<Converter>),
  rename: (id: string, name: string) => pinFetch(`/api/presentations/${id}/rename`, jsonBody('POST', { name })).then(j<PresManifest>),
  remove: (id: string) => pinFetch(`/api/presentations/${id}`, { method: 'DELETE' }).then(j),
};

export const PRES_ACCEPT = '.pdf,.pptx,.ppt,.pps,.ppsx,.odp,application/pdf';
const isPdf = (f: File) => /\.pdf$/i.test(f.name) || f.type === 'application/pdf';
const isOffice = (f: File) => /\.(pptx?|ppsx?|pptm|odp)$/i.test(f.name);
export const isPresFile = (f: File) => isPdf(f) || isOffice(f);

/** Errores que la interfaz traduce a un mensaje claro. */
export class PresError extends Error { constructor(public code: 'no-converter' | 'busy' | 'unsupported' | 'other', msg: string = code) { super(msg); } }

const WIDTH = 1920;
const THUMB_W = 320;

const toBlob = (c: HTMLCanvasElement, type: string, q?: number) =>
  new Promise<Blob>((res, rej) => c.toBlob(b => (b ? res(b) : rej(new Error('canvas'))), type, q));
const put = (url: string, body: Blob) => pinFetch(url, { method: 'PUT', headers: { 'content-type': body.type }, body }).then(j);

/** Convierte un .pptx/.ppt/.odp en PDF con el servidor y devuelve los bytes. */
async function officeToPdf(file: File): Promise<ArrayBuffer> {
  const fd = new FormData();
  fd.append('file', file);
  const r = await pinFetch('/api/presentations/convert', { method: 'POST', body: fd });
  if (r.ok) return r.arrayBuffer();
  const err = (await r.json().catch(() => ({}))).error as string | undefined;
  if (r.status === 501 || err === 'no-converter') throw new PresError('no-converter');
  if (r.status === 429) throw new PresError('busy');
  throw new PresError('other', err ?? r.statusText);
}

/**
 * Importa un PDF o presentación: cada página -> PNG de 1920 px de ancho (+ miniatura) en el servidor.
 * Si algo falla se borra lo subido a medias.
 */
export async function importPresentation(file: File, onProgress: (p: PresProgress) => void): Promise<PresManifest> {
  if (!isPresFile(file)) throw new PresError('unsupported');
  let data: ArrayBuffer;
  if (isPdf(file)) data = await file.arrayBuffer();
  else { onProgress({ stage: 'convert' }); data = await officeToPdf(file); }

  // pdf.js se carga solo al importar (no pesa en el arranque).
  const pdfjs = await import('pdfjs-dist');
  if (!pdfjs.GlobalWorkerOptions.workerSrc) pdfjs.GlobalWorkerOptions.workerSrc = (await import('pdfjs-dist/build/pdf.worker.min.mjs?url')).default;
  const task = pdfjs.getDocument({ data: new Uint8Array(data) });
  const doc = await task.promise;
  const { id } = await pinFetch('/api/presentations', { method: 'POST' }).then(j<{ id: string }>);
  try {
    let w = WIDTH, h = 1080;
    for (let n = 1; n <= doc.numPages; n++) {
      onProgress({ stage: 'page', n, total: doc.numPages });
      const page = await doc.getPage(n);
      const base = page.getViewport({ scale: 1 });
      // 1920 de ancho; las páginas muy altas se limitan para no reventar la memoria.
      const scale = Math.min(WIDTH / base.width, 4320 / base.height);
      const vp = page.getViewport({ scale });
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(vp.width); canvas.height = Math.round(vp.height);
      await page.render({ canvas, viewport: vp }).promise;
      if (n === 1) { w = canvas.width; h = canvas.height; }
      await put(`/api/presentations/${id}/page/${n}`, await toBlob(canvas, 'image/png'));
      const th = document.createElement('canvas');
      th.width = THUMB_W; th.height = Math.max(1, Math.round(THUMB_W * canvas.height / canvas.width));
      th.getContext('2d')!.drawImage(canvas, 0, 0, th.width, th.height);
      await put(`/api/presentations/${id}/page/${n}?thumb=1`, await toBlob(th, 'image/jpeg', 0.8));
      canvas.width = canvas.height = 0; // libera memoria
      page.cleanup();
    }
    onProgress({ stage: 'save' });
    const source = (file.name.match(/\.([a-z0-9]+)$/i)?.[1] ?? 'pdf').toLowerCase();
    return await pinFetch(`/api/presentations/${id}`, jsonBody('PUT', { name: file.name, pages: doc.numPages, w, h, source })).then(j<PresManifest>);
  } catch (e) {
    await presApi.remove(id).catch(() => {});
    throw e;
  } finally {
    void task.destroy();
  }
}
