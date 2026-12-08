// Formatos de medios que acepta Avivo. Los "nativos" los reproduce el navegador/Electron tal cual;
// los demás se convierten al subirlos con ffmpeg (src/server/mediaLib.ts y videoOptimize.ts).

export type MediaKind = 'image' | 'video' | 'audio';

const ext = (name: string) => (name.match(/\.([a-z0-9]+)$/i)?.[1] ?? '').toLowerCase();

export const IMAGE_NATIVE = ['png', 'jpg', 'jpeg', 'jfif', 'pjpeg', 'gif', 'webp', 'avif', 'bmp', 'svg', 'ico', 'apng'];
/** Se convierten a PNG (o JPG si son fotos HEIC). */
export const IMAGE_CONVERT = ['tif', 'tiff', 'heic', 'heif', 'psd', 'tga', 'dds', 'pcx', 'ppm', 'pgm', 'pbm', 'exr', 'hdr', 'jp2', 'jxl', 'xbm', 'xpm', 'sgi', 'qoi'];
export const VIDEO_NATIVE = ['mp4', 'webm', 'm4v', 'mov', 'ogv'];
/** Se convierten a MP4 H.264 (videoOptimize). */
export const VIDEO_CONVERT = ['mkv', 'avi', 'wmv', 'flv', 'f4v', 'mpg', 'mpeg', 'm2v', 'mpe', '3gp', '3g2', 'ts', 'mts', 'm2ts', 'vob', 'asf', 'rm', 'rmvb', 'divx', 'xvid', 'dv', 'mxf', 'gifv'];
export const AUDIO_NATIVE = ['mp3', 'wav', 'm4a', 'aac', 'ogg', 'oga', 'opus', 'flac', 'weba'];
/** Se convierten a MP3. */
export const AUDIO_CONVERT = ['wma', 'aiff', 'aif', 'aifc', 'amr', 'ac3', 'eac3', 'dts', 'ape', 'wv', 'mka', 'caf', 'au', 'snd', 'mp2', 'mpa', 'ra', 'tta', 'voc', 'm4b', 'm4r', '3ga', 'mid', 'midi'];

export function mediaKind(name: string): MediaKind | null {
  const e = ext(name);
  if (IMAGE_NATIVE.includes(e) || IMAGE_CONVERT.includes(e)) return 'image';
  if (VIDEO_NATIVE.includes(e) || VIDEO_CONVERT.includes(e)) return 'video';
  if (AUDIO_NATIVE.includes(e) || AUDIO_CONVERT.includes(e)) return 'audio';
  return null;
}

/** ¿Hay que convertirlo para que se vea/escuche? (los videos raros los maneja videoOptimize) */
export function needsConversion(name: string): boolean {
  const e = ext(name);
  return IMAGE_CONVERT.includes(e) || VIDEO_CONVERT.includes(e) || AUDIO_CONVERT.includes(e);
}

/** Extensión de destino al convertir una imagen o un audio. */
export function convertTarget(name: string): string | null {
  const e = ext(name);
  if (AUDIO_CONVERT.includes(e)) return 'mp3';
  if (e === 'heic' || e === 'heif' || e === 'jp2') return 'jpg';
  if (IMAGE_CONVERT.includes(e)) return 'png';
  return null;
}

/** Para el atributo accept del <input type=file>: todo lo que entiende cada pestaña. */
export function acceptFor(kind: MediaKind): string {
  const list = kind === 'image' ? [...IMAGE_NATIVE, ...IMAGE_CONVERT] : kind === 'video' ? [...VIDEO_NATIVE, ...VIDEO_CONVERT] : [...AUDIO_NATIVE, ...AUDIO_CONVERT];
  return `${kind}/*,${list.map(x => `.${x}`).join(',')}`;
}

export function fmtBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 ** 2) return `${(n / 1024).toFixed(0)} KB`;
  if (n < 1024 ** 3) return `${(n / 1024 ** 2).toFixed(1)} MB`;
  return `${(n / 1024 ** 3).toFixed(2)} GB`;
}

export function fmtDuration(ms: number): string {
  const s = Math.round(ms / 1000);
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), ss = s % 60;
  const two = (x: number) => String(x).padStart(2, '0');
  return h ? `${h}:${two(m)}:${two(ss)}` : `${m}:${two(ss)}`;
}

/** Nombre nuevo al renombrar: limpia caracteres raros y conserva la extensión original. */
export function renamedFile(oldName: string, wanted: string): string | null {
  const e = ext(oldName);
  let base = wanted.trim().replace(/\.[a-z0-9]{1,5}$/i, m => (m.slice(1).toLowerCase() === e ? '' : m));
  base = base.replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_').replace(/^\.+/, '').trim();
  if (!base) return null;
  return e ? `${base}.${e}` : base;
}
