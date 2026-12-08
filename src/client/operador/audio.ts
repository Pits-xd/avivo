import { useEffect, useState } from 'react';
import { registerAudioSource } from '../backgrounds/audioLevel';

/** Reproductor de audio único del operador (como el panel de audio de Holyrics). Suena en esta compu. */
const el = typeof Audio !== 'undefined' ? new Audio() : (null as unknown as HTMLAudioElement);
let title = '';
const subs = new Set<() => void>();
const emit = () => subs.forEach(f => f());
if (el) for (const ev of ['play', 'pause', 'timeupdate', 'ended', 'loadedmetadata', 'volumechange']) el.addEventListener(ev, emit);
// Para el áudio-reativo: se mide solo si algún generador lo pide (hasta entonces no se toca el audio).
if (el) registerAudioSource(el);

export const audio = {
  el,
  load(url: string, name: string) { el.src = url; title = name; el.play().catch(() => {}); emit(); },
  toggle() { if (!el.src) return; el.paused ? el.play().catch(() => {}) : el.pause(); },
  stop() { el.pause(); el.currentTime = 0; emit(); },
  /**
   * Suelta el archivo si es el que está cargado (antes de borrarlo o renombrarlo): en Windows un archivo abierto
   * no se puede borrar del todo y queda "a medio borrar" (EPERM) hasta cerrar Avivo.
   */
  release(url: string) {
    if (!el || !el.src || decodeURIComponent(new URL(el.src, location.href).pathname) !== decodeURIComponent(new URL(url, location.href).pathname)) return;
    el.pause(); el.removeAttribute('src'); el.load(); title = ''; emit();
  },
  seek(sec: number) { el.currentTime = Math.max(0, sec); },
  title: () => title,
};

export function useAudio() {
  const [, set] = useState(0);
  useEffect(() => { const f = () => set(x => x + 1); subs.add(f); return () => { subs.delete(f); }; }, []);
  return el;
}
