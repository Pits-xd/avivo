import { spawn, spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { existsSync, mkdirSync, renameSync, rmSync } from 'node:fs';
import { basename, dirname, extname, join } from 'node:path';

/**
 * Videos que nunca se ven negros: al subir un video se mira el códec con ffprobe y, si el navegador
 * podría no reproducirlo (no es H.264/AAC en mp4, pasa de ~1080p o de ~8 Mbps), se convierte en segundo
 * plano a H.264 1080p ~4 Mbps + AAC. El original se queda hasta que termina y entonces se reemplaza.
 */

export interface ProbeInfo {
  container: string;
  vcodec: string | null;
  acodec: string | null;
  pixFmt: string | null;
  width: number;
  height: number;
  /** bits por segundo del archivo completo (0 si ffprobe no lo dice). */
  bitrate: number;
  durationMs: number;
}

export const MAX_BITRATE = 8_000_000;
export const MAX_W = 1920;
export const MAX_H = 1088; // 1080 con un margen para alturas múltiplo de 16

/** Lee la salida JSON de `ffprobe -show_streams -show_format`. null si no hay video. */
export function parseProbe(json: unknown): ProbeInfo | null {
  const j = json as { streams?: Record<string, any>[]; format?: Record<string, any> } | null;
  const v = j?.streams?.find(s => s.codec_type === 'video' && s.disposition?.attached_pic !== 1);
  if (!v) return null;
  const a = j?.streams?.find(s => s.codec_type === 'audio');
  const f = j?.format ?? {};
  const dur = Number(f.duration ?? v.duration ?? 0);
  return {
    container: String(f.format_name ?? ''),
    vcodec: v.codec_name ?? null,
    acodec: a?.codec_name ?? null,
    pixFmt: v.pix_fmt ?? null,
    width: Number(v.width) || 0,
    height: Number(v.height) || 0,
    bitrate: Number(f.bit_rate) || Number(v.bit_rate) || 0,
    durationMs: Number.isFinite(dur) ? Math.round(dur * 1000) : 0,
  };
}

/** ¿Hay que convertirlo? mp4 + H.264 (yuv420p) + AAC (o sin audio), hasta ~1080p y ~8 Mbps = no. */
export function needsOptimize(p: ProbeInfo): boolean {
  const mp4 = p.container.split(',').includes('mp4');
  if (!mp4) return true;
  if (p.vcodec !== 'h264') return true;
  if (p.pixFmt && p.pixFmt !== 'yuv420p') return true;
  if (p.acodec && p.acodec !== 'aac') return true;
  if (p.width > MAX_W || p.height > MAX_H) return true;
  if (p.bitrate > MAX_BITRATE) return true;
  return false;
}

/** Argumentos de ffmpeg: H.264 1080p máx. ~4 Mbps, AAC, yuv420p, moov al inicio. */
export function buildArgs(src: string, dst: string): string[] {
  return [
    '-v', 'error', '-nostdin', '-y', '-i', src,
    '-map', '0:v:0', '-map', '0:a:0?', '-sn', '-dn',
    '-vf', "scale='min(1920,iw)':'min(1080,ih)':force_original_aspect_ratio=decrease:force_divisible_by=2,format=yuv420p",
    '-c:v', 'libx264', '-preset', 'veryfast', '-b:v', '4M', '-maxrate', '5M', '-bufsize', '8M',
    '-c:a', 'aac', '-b:a', '160k', '-ac', '2',
    '-movflags', '+faststart', '-progress', 'pipe:1', '-nostats', dst,
  ];
}

/** Línea de `-progress` → porcentaje (0–99) o null si la línea no trae tiempo. */
export function progressPct(line: string, durationMs: number): number | null {
  const m = line.match(/^out_time_(?:us|ms)=(\d+)/);
  if (!m || !durationMs) return null;
  // out_time_ms de ffmpeg también está en microsegundos.
  return Math.max(0, Math.min(99, Math.floor(Number(m[1]) / 1000 / durationMs * 100)));
}

export interface Bins { ffmpeg: string; ffprobe: string }

const unpacked = (p: string) => p.replace(/app\.asar([\\/])/, 'app.asar.unpacked$1');
const runs = (bin: string) => { try { return spawnSync(bin, ['-version'], { timeout: 8000, windowsHide: true }).status === 0; } catch { return false; } };

let binsCache: Bins | null | undefined;
/** Busca ffmpeg/ffprobe: variables AVIVO_FFMPEG/AVIVO_FFPROBE, paquetes npm (también desempacados del asar) o el PATH. null = no hay (versión web / sin binarios). */
export function findBins(refresh = false): Bins | null {
  if (binsCache !== undefined && !refresh) return binsCache;
  let ff: string | null = process.env.AVIVO_FFMPEG || null;
  let fp: string | null = process.env.AVIVO_FFPROBE || null;
  const roots: string[] = [];
  const res = (process as unknown as { resourcesPath?: string }).resourcesPath;
  if (res) roots.push(join(res, 'app.asar.unpacked', 'node_modules'), join(res, 'app', 'node_modules'));
  let req: NodeRequire | null = null;
  try { req = createRequire(import.meta.url); } catch { /* bundle sin import.meta */ }
  if (req) {
    try { const p = req('ffmpeg-static') as string | null; if (p) ff ??= unpacked(p); } catch { /* sin paquete */ }
    try { const p = (req('ffprobe-static') as { path?: string } | null)?.path; if (p) fp ??= unpacked(p); } catch { /* sin paquete */ }
  }
  const exe = process.platform === 'win32' ? '.exe' : '';
  for (const r of roots) {
    if (!ff || !existsSync(ff)) { const c = join(r, 'ffmpeg-static', `ffmpeg${exe}`); if (existsSync(c)) ff = c; }
    if (!fp || !existsSync(fp)) { const c = join(r, 'ffprobe-static', 'bin', process.platform, process.arch, `ffprobe${exe}`); if (existsSync(c)) fp = c; }
  }
  if (!ff || !existsSync(ff)) ff = runs('ffmpeg') ? 'ffmpeg' : null;
  if (!fp || !existsSync(fp)) fp = runs('ffprobe') ? 'ffprobe' : null;
  binsCache = ff && fp ? { ffmpeg: ff, ffprobe: fp } : null;
  return binsCache;
}

export type JobState = 'checking' | 'running' | 'done' | 'skipped' | 'error';
export interface OptJob { name: string; state: JobState; pct: number; newName?: string; error?: string; at: number }

function probeFile(bins: Bins, file: string): Promise<ProbeInfo | null> {
  return new Promise(resolve => {
    const p = spawn(bins.ffprobe, ['-v', 'error', '-print_format', 'json', '-show_streams', '-show_format', file], { windowsHide: true });
    let out = '';
    p.stdout.on('data', d => { out += d; });
    p.on('error', () => resolve(null));
    p.on('close', () => { try { resolve(parseProbe(JSON.parse(out))); } catch { resolve(null); } });
  });
}

/** Cola de conversiones (una a la vez) con progreso consultable. */
export class VideoOptimizer {
  private jobs = new Map<string, OptJob & { dir: string }>();
  private chain: Promise<unknown> = Promise.resolve();

  constructor(private mediaDir: () => string) {}

  available() { return !!findBins(); }

  list(): OptJob[] {
    const now = Date.now();
    for (const [k, j] of this.jobs) if (j.state !== 'running' && j.state !== 'checking' && now - j.at > 120_000) this.jobs.delete(k);
    const dir = this.mediaDir();
    return [...this.jobs.values()].filter(j => j.dir === dir).map(({ dir: _d, ...j }) => j);
  }

  /** Mira el video y, si hace falta, lo encola. Devuelve el trabajo, o null si no hay ffmpeg. */
  consider(name: string): OptJob | null {
    const bins = findBins();
    const dir = this.mediaDir();
    const key = join(dir, name);
    const cur = this.jobs.get(key);
    if (cur && (cur.state === 'running' || cur.state === 'checking')) { const { dir: _d, ...pub } = cur; return pub; }
    if (!bins) return null;
    const job = { name, dir, state: 'checking' as JobState, pct: 0, at: Date.now() };
    this.jobs.set(key, job);
    this.chain = this.chain.then(() => this.run(bins, job)).catch(() => {});
    const { dir: _d, ...pub } = job;
    return pub;
  }

  private touch(job: OptJob & { dir: string }, patch: Partial<OptJob>) { Object.assign(job, patch, { at: Date.now() }); }

  private async run(bins: Bins, job: OptJob & { dir: string }) {
    const src = join(job.dir, job.name);
    try {
      if (!existsSync(src)) return this.touch(job, { state: 'error', error: 'archivo no encontrado' });
      const info = await probeFile(bins, src);
      if (!info) return this.touch(job, { state: 'error', error: 'no se pudo leer el video' });
      if (!needsOptimize(info)) return this.touch(job, { state: 'skipped', pct: 100 });
      this.touch(job, { state: 'running', pct: 0 });
      const tmpDir = join(job.dir, '.optimizando');
      mkdirSync(tmpDir, { recursive: true });
      const tmp = join(tmpDir, `${basename(job.name, extname(job.name))}.mp4`);
      rmSync(tmp, { force: true });
      await new Promise<void>((resolve, reject) => {
        const p = spawn(bins.ffmpeg, buildArgs(src, tmp), { windowsHide: true });
        let buf = '', err = '';
        p.stdout.on('data', d => {
          buf += d;
          const lines = buf.split(/\r?\n/); buf = lines.pop() ?? '';
          for (const l of lines) { const pct = progressPct(l, info.durationMs); if (pct != null) job.pct = pct; }
        });
        p.stderr.on('data', d => { err = (err + d).slice(-600); });
        p.on('error', reject);
        p.on('close', code => (code === 0 ? resolve() : reject(new Error(err.trim() || `ffmpeg salió con ${code}`))));
      });
      // Listo: se reemplaza el original. Si no era .mp4 el resultado toma la extensión .mp4.
      let finalName = job.name;
      if (extname(job.name).toLowerCase() !== '.mp4') {
        finalName = `${basename(job.name, extname(job.name))}.mp4`;
        if (existsSync(join(job.dir, finalName))) finalName = `${basename(finalName, '.mp4')}-${Date.now().toString(36)}.mp4`;
      }
      renameSync(tmp, join(job.dir, finalName));
      if (finalName !== job.name) rmSync(src, { force: true });
      this.touch(job, { state: 'done', pct: 100, ...(finalName !== job.name ? { newName: finalName } : {}) });
    } catch (e) {
      this.touch(job, { state: 'error', error: e instanceof Error ? e.message : String(e) });
      try { rmSync(join(dirname(src), '.optimizando'), { recursive: true, force: true }); } catch { /* ya no está */ }
    }
  }
}
