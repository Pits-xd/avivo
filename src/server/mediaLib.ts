// Biblioteca de medios: miniaturas y duración de los videos, conversión de audios e imágenes que el navegador no
// abre (WMA, AIFF, TIFF, HEIC, PSD…) y renombrar. Usa el mismo ffmpeg que videoOptimize.ts; si no hay ffmpeg
// (versión web o instalador viejo con actualización OTA) todo sigue funcionando sin miniaturas ni conversión.
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { basename, extname, join } from 'node:path';
import { findBins } from './videoOptimize';
import { convertTarget, mediaKind } from '../shared/mediaFormats';

const THUMBS = '.thumbs';
/** Desde este tamaño una imagen lleva miniatura en la galería de medios. */
const IMG_THUMB_MIN = 400 * 1024;
const thumbDir = (dir: string) => join(dir, THUMBS);
export const thumbFile = (dir: string, name: string) => join(thumbDir(dir), `${name}.jpg`);

interface Meta { size: number; mtime: number; durationMs?: number; thumb?: boolean; failed?: boolean }
type MetaMap = Record<string, Meta>;

function readMeta(dir: string): MetaMap {
  try { return JSON.parse(readFileSync(join(thumbDir(dir), 'meta.json'), 'utf8')); } catch { return {}; }
}
function writeMeta(dir: string, m: MetaMap) {
  try { mkdirSync(thumbDir(dir), { recursive: true }); writeFileSync(join(thumbDir(dir), 'meta.json'), JSON.stringify(m)); } catch { /* sin permiso */ }
}

function run(bin: string, args: string[], timeoutMs = 120_000): Promise<{ code: number; out: string; err: string }> {
  return new Promise(resolve => {
    const p = spawn(bin, args, { windowsHide: true });
    let out = '', err = '';
    const t = setTimeout(() => p.kill(), timeoutMs);
    p.stdout.on('data', d => { out += d; });
    p.stderr.on('data', d => { err = (err + d).slice(-800); });
    p.on('error', e => { clearTimeout(t); resolve({ code: -1, out, err: String(e) }); });
    p.on('close', code => { clearTimeout(t); resolve({ code: code ?? -1, out, err }); });
  });
}

export interface MediaInfo { durationMs?: number; thumb: boolean }

/** Cola de miniaturas/duraciones (de a una, en segundo plano). */
export class MediaLib {
  private queue: { dir: string; name: string }[] = [];
  private busy = false;

  /** Lo que se sabe hoy de cada archivo; los videos sin miniatura se encolan. */
  info(dir: string, names: string[]): Record<string, MediaInfo> {
    const meta = readMeta(dir);
    const out: Record<string, MediaInfo> = {};
    let dirty = false;
    for (const name of names) {
      const kind = mediaKind(name);
      if (kind !== 'video' && kind !== 'audio' && kind !== 'image') continue;
      let st;
      try { st = statSync(join(dir, name)); } catch { continue; }
      // Imágenes chicas: el navegador las muestra tal cual. Las grandes (fotos de celular) llevan miniatura: decodificar
      // decenas de fotos de 4000 px solo para la galería trababa el Operador en PCs débiles.
      if (kind === 'image' && st.size < IMG_THUMB_MIN) continue;
      const m = meta[name];
      const fresh = m && m.size === st.size && m.mtime === Math.round(st.mtimeMs);
      if (fresh) out[name] = { durationMs: m.durationMs, thumb: !!m.thumb && existsSync(thumbFile(dir, name)) };
      else {
        if (m) { delete meta[name]; dirty = true; }
        out[name] = { thumb: false };
        this.enqueue(dir, name);
      }
    }
    // Limpia entradas de archivos que ya no están.
    for (const k of Object.keys(meta)) if (!existsSync(join(dir, k))) { delete meta[k]; rmSync(thumbFile(dir, k), { force: true }); dirty = true; }
    if (dirty) writeMeta(dir, meta);
    return out;
  }

  enqueue(dir: string, name: string) {
    if (!findBins()) return;
    if (this.queue.some(q => q.dir === dir && q.name === name)) return;
    this.queue.push({ dir, name });
    void this.pump();
  }

  private async pump() {
    if (this.busy) return;
    this.busy = true;
    try {
      while (this.queue.length) {
        const job = this.queue.shift()!;
        await this.make(job.dir, job.name).catch(() => {});
      }
    } finally { this.busy = false; }
  }

  private async make(dir: string, name: string) {
    const bins = findBins();
    const src = join(dir, name);
    if (!bins || !existsSync(src)) return;
    const st = statSync(src);
    const meta: Meta = { size: st.size, mtime: Math.round(st.mtimeMs) };
    if (mediaKind(name) === 'image') {
      mkdirSync(thumbDir(dir), { recursive: true });
      const r = await run(bins.ffmpeg, ['-y', '-v', 'error', '-i', src, '-frames:v', '1', '-vf', 'scale=320:-2', '-q:v', '5', thumbFile(dir, name)], 60_000);
      meta.thumb = r.code === 0 && existsSync(thumbFile(dir, name));
      if (!meta.thumb) meta.failed = true;
      const all = readMeta(dir);
      all[name] = meta;
      writeMeta(dir, all);
      return;
    }
    const probe = await run(bins.ffprobe, ['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=nw=1:nk=1', src], 30_000);
    const d = parseFloat(probe.out.trim());
    if (isFinite(d) && d > 0) meta.durationMs = Math.round(d * 1000);
    if (mediaKind(name) === 'video') {
      mkdirSync(thumbDir(dir), { recursive: true });
      const at = meta.durationMs && meta.durationMs > 4000 ? '1' : '0';
      const r = await run(bins.ffmpeg, ['-y', '-v', 'error', '-ss', at, '-i', src, '-frames:v', '1', '-vf', 'scale=320:-2', '-q:v', '5', thumbFile(dir, name)], 60_000);
      meta.thumb = r.code === 0 && existsSync(thumbFile(dir, name));
      if (!meta.thumb) meta.failed = true;
    }
    const all = readMeta(dir);
    all[name] = meta;
    writeMeta(dir, all);
  }

  /** Borra la miniatura y la ficha de un archivo (al borrar o renombrar). */
  forget(dir: string, name: string) {
    rmSync(thumbFile(dir, name), { force: true });
    const all = readMeta(dir);
    if (all[name]) { delete all[name]; writeMeta(dir, all); }
  }
}

/**
 * Convierte un audio o una imagen que el navegador no abre. Devuelve el nombre nuevo (el original se borra),
 * el mismo nombre si no hacía falta, o lanza un error claro.
 */
export async function convertIfNeeded(dir: string, name: string): Promise<string> {
  const target = convertTarget(name);
  if (!target) return name;
  const bins = findBins();
  if (!bins) {
    rmSync(join(dir, name), { force: true });
    throw new Error(`Este formato (${extname(name)}) precisa ser convertido e esta instalação não tem o conversor. / Este formato necesita conversión y esta instalación no tiene el conversor.`);
  }
  const base = basename(name, extname(name));
  let out = `${base}.${target}`;
  if (existsSync(join(dir, out))) out = `${base}-${Date.now().toString(36)}.${target}`;
  const tmp = join(dir, `.convirtiendo-${out}`);
  const args = target === 'mp3'
    ? ['-y', '-v', 'error', '-i', join(dir, name), '-vn', '-c:a', 'libmp3lame', '-q:a', '2', tmp]
    : ['-y', '-v', 'error', '-i', join(dir, name), '-frames:v', '1', ...(target === 'jpg' ? ['-q:v', '2'] : []), tmp];
  const r = await run(bins.ffmpeg, args, 600_000);
  if (r.code !== 0 || !existsSync(tmp)) {
    rmSync(tmp, { force: true });
    rmSync(join(dir, name), { force: true });
    throw new Error(`Não foi possível converter ${name} / No se pudo convertir ${name}: ${r.err.split('\n').filter(Boolean).pop() ?? ''}`);
  }
  renameSync(tmp, join(dir, out));
  rmSync(join(dir, name), { force: true });
  return out;
}
