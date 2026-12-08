import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, writeFileSync, rmSync, readdirSync } from 'node:fs';
import { basename, extname, join } from 'node:path';
import { tmpdir } from 'node:os';

/**
 * PowerPoint / LibreOffice -> PDF. El PDF se dibuja luego en el cliente (pdf.js) página por página.
 * Sin dependencias npm: PowerPoint por COM (PowerShell) en Windows; LibreOffice en cualquier sistema.
 */

export type ConverterKind = 'powerpoint' | 'libreoffice';
export interface Converter { kind: ConverterKind; path: string }

export interface DetectEnv {
  platform: NodeJS.Platform;
  env: Record<string, string | undefined>;
  exists: (p: string) => boolean;
  /** Busca un ejecutable en el PATH (null si no está). */
  which: (cmd: string) => string | null;
}

const win = (...parts: string[]) => parts.join('\\');

/** Conversores disponibles, en orden de preferencia (PowerPoint respeta mejor las fuentes y el diseño). */
export function detectConverters(e: DetectEnv): Converter[] {
  const out: Converter[] = [];
  if (e.platform === 'win32') {
    const roots = [e.env.ProgramFiles, e.env['ProgramFiles(x86)'], 'C:\\Program Files', 'C:\\Program Files (x86)'].filter((x): x is string => !!x);
    const uniq = [...new Set(roots)];
    const offices = ['Office16', 'Office15', 'Office14'];
    for (const r of uniq) {
      for (const o of offices) {
        for (const base of [win(r, 'Microsoft Office', 'root', o), win(r, 'Microsoft Office', o)]) {
          const p = win(base, 'POWERPNT.EXE');
          if (e.exists(p)) { out.push({ kind: 'powerpoint', path: p }); break; }
        }
        if (out.length) break;
      }
      if (out.length) break;
    }
    for (const r of uniq) {
      const p = win(r, 'LibreOffice', 'program', 'soffice.exe');
      if (e.exists(p)) { out.push({ kind: 'libreoffice', path: p }); break; }
    }
    if (!out.some(c => c.kind === 'libreoffice')) { const w = e.which('soffice'); if (w) out.push({ kind: 'libreoffice', path: w }); }
  } else if (e.platform === 'darwin') {
    const p = '/Applications/LibreOffice.app/Contents/MacOS/soffice';
    if (e.exists(p)) out.push({ kind: 'libreoffice', path: p });
    else { const w = e.which('soffice'); if (w) out.push({ kind: 'libreoffice', path: w }); }
  } else {
    const w = e.which('soffice') ?? e.which('libreoffice');
    if (w) out.push({ kind: 'libreoffice', path: w });
  }
  return out;
}

/** Busca un ejecutable en el PATH sin dependencias. */
function whichSync(cmd: string, env = process.env): string | null {
  const dirs = (env.PATH ?? env.Path ?? '').split(process.platform === 'win32' ? ';' : ':').filter(Boolean);
  const exts = process.platform === 'win32' ? ['.exe', '.cmd', '.bat', ''] : [''];
  for (const d of dirs) for (const x of exts) { const p = join(d, cmd + x); if (existsSync(p)) return p; }
  return null;
}

export const realEnv = (): DetectEnv => ({ platform: process.platform, env: process.env, exists: existsSync, which: c => whichSync(c) });

/** Extensiones que se convierten con un conversor (el PDF se dibuja directo en el cliente). */
export const OFFICE_EXT = /\.(pptx?|ppsx?|pptm|odp)$/i;

/** Script de PowerPoint: abre en solo lectura y sin ventana, guarda como PDF (32) y cierra solo lo que abrió. */
export const POWERPOINT_SCRIPT = `
$ErrorActionPreference = 'Stop'
$ppt = $null; $pres = $null; $before = 0
try {
  $ppt = New-Object -ComObject PowerPoint.Application
  try { $before = $ppt.Presentations.Count } catch { $before = 0 }
  $pres = $ppt.Presentations.Open($env:AVIVO_IN, -1, 0, 0)
  $pres.SaveAs($env:AVIVO_OUT, 32)
} finally {
  if ($pres) { try { $pres.Close() } catch {} }
  if ($ppt -and $before -eq 0) { try { if ($ppt.Presentations.Count -eq 0) { $ppt.Quit() } } catch {} }
}
`;

function run(cmd: string, args: string[], env: NodeJS.ProcessEnv, timeoutMs: number): Promise<{ code: number | null; out: string }> {
  return new Promise(resolve => {
    const p = spawn(cmd, args, { env, windowsHide: true });
    let out = '';
    p.stdout.on('data', d => { out += d; });
    p.stderr.on('data', d => { out += d; });
    const timer = setTimeout(() => { p.kill(); out += '\n(tiempo agotado)'; }, timeoutMs);
    p.on('error', err => { clearTimeout(timer); resolve({ code: -1, out: String(err) }); });
    p.on('close', code => { clearTimeout(timer); resolve({ code, out: out.trim().slice(-800) }); });
  });
}

/** Convierte `input` en un PDF dentro de `outDir` y devuelve su ruta. Lanza Error con el motivo si falla. */
export async function convertToPdf(input: string, outDir: string, conv: Converter, timeoutMs = 5 * 60_000): Promise<string> {
  mkdirSync(outDir, { recursive: true });
  const pdf = join(outDir, `${basename(input, extname(input))}.pdf`);
  if (conv.kind === 'powerpoint') {
    const ps1 = join(outDir, 'export.ps1');
    writeFileSync(ps1, POWERPOINT_SCRIPT, 'utf8');
    const r = await run('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', ps1], { ...process.env, AVIVO_IN: input, AVIVO_OUT: pdf }, timeoutMs);
    if (!existsSync(pdf)) throw new Error(`PowerPoint: ${r.out || `código ${r.code}`}`);
    return pdf;
  }
  // LibreOffice: perfil propio para no chocar con una instancia abierta del usuario.
  const profile = join(outDir, 'lo-profile');
  const url = `file:///${profile.replace(/\\/g, '/').replace(/^\//, '')}`;
  const r = await run(conv.path, [`-env:UserInstallation=${url}`, '--headless', '--convert-to', 'pdf', '--outdir', outDir, input], process.env, timeoutMs);
  if (!existsSync(pdf)) throw new Error(`LibreOffice: ${r.out || `código ${r.code}`}`);
  return pdf;
}

/** Carpeta temporal de una conversión (se borra al terminar). */
export const newWorkDir = () => { const d = join(tmpdir(), `avivo-pres-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`); mkdirSync(d, { recursive: true }); return d; };
export const cleanDir = (d: string) => { try { rmSync(d, { recursive: true, force: true }); } catch { /* ya no está */ } };
/** Restos de conversiones viejas (por si el servidor se cerró a mitad). */
export function sweepOldWorkDirs(maxAgeMs = 24 * 3600_000) {
  try {
    for (const n of readdirSync(tmpdir())) {
      if (!n.startsWith('avivo-pres-')) continue;
      const t = parseInt(n.slice('avivo-pres-'.length, 'avivo-pres-'.length + 8), 36);
      if (Number.isFinite(t) && Date.now() - t > maxAgeMs) cleanDir(join(tmpdir(), n));
    }
  } catch { /* sin permiso */ }
}
