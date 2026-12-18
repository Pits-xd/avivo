// Cámara en vivo para los visuales "Câmera" del Estudio de fondos.
// Una sola captura por ventana y por cámara, compartida por todos los fondos que la usan (con contador).
// Solo se pide la cámara en la PC de Avivo (app de escritorio o navegador en localhost): una pantalla abierta desde
// otro equipo de la red no debe prender la cámara de ese equipo.

import { isLight } from '../../perf';

export interface CamInfo { id: string; label: string }

/**
 * Al soltarla se espera antes de apagarla: cada ajuste del Estudio reinicia el fondo (suelta y vuelve a pedir), y
 * cerrar y abrir la cámara virtual de OBS muchas veces por segundo trababa la PC.
 */
const GRACE_MS = 2500;

/** ¿Esta ventana corre en la PC de Avivo? */
export function camAllowed(): boolean {
  if (typeof window === 'undefined' || !navigator.mediaDevices?.getUserMedia) return false;
  if ((window as { avivo?: unknown }).avivo) return true;
  return ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);
}

interface Entry { video: HTMLVideoElement; stream: MediaStream | null; users: number; dead: boolean; off?: ReturnType<typeof setTimeout> }
const pool = new Map<string, Entry>();

/** Pide la cámara: por id; si ese id ya no existe, por nombre; si tampoco, la primera que haya. */
async function open(id: string, label: string): Promise<MediaStream> {
  // 720p alcanza: el fondo se dibuja a 1280 como máximo (projectorBgRes) y pesa menos de la mitad que 1080p.
  const [w, h] = isLight() ? [960, 540] : [1280, 720];
  const want = (deviceId?: string): MediaStreamConstraints => ({
    audio: false,
    video: { ...(deviceId ? { deviceId: { exact: deviceId } } : {}), width: { ideal: w }, height: { ideal: h }, frameRate: { ideal: 30, max: 30 } },
  });
  if (id) { try { return await navigator.mediaDevices.getUserMedia(want(id)); } catch { /* el id cambió: probar por nombre */ } }
  if (label) {
    const cams = await listCameras();
    const same = cams.find(c => c.label === label);
    if (same) { try { return await navigator.mediaDevices.getUserMedia(want(same.id)); } catch { /* sigue */ } }
  }
  return navigator.mediaDevices.getUserMedia(want());
}

/**
 * Engancha la cámara `id` (o `label`). Devuelve el <video> (puede tardar en tener imagen: readyState < 2) y release().
 * Fuera de la PC de Avivo devuelve null.
 */
export function acquireCamera(id: string, label = ''): { video: HTMLVideoElement; release: () => void } | null {
  if (!camAllowed()) return null;
  const key = id || label || 'default';
  let e = pool.get(key);
  if (!e) {
    const video = document.createElement('video');
    video.muted = true;
    video.playsInline = true;
    video.autoplay = true;
    const entry: Entry = { video, stream: null, users: 0, dead: false };
    e = entry;
    pool.set(key, entry);
    open(id, label).then(stream => {
      if (entry.dead) { stream.getTracks().forEach(t => t.stop()); return; }
      entry.stream = stream;
      video.srcObject = stream;
      void video.play().catch(() => { /* sin autoplay: se intenta al primer cuadro */ });
    }).catch(err => {
      console.warn('[estudio] câmera:', err?.name ?? err);
      // No abrió (ocupada o apagada): fuera de la lista, así el próximo fondo lo intenta de nuevo.
      entry.dead = true;
      if (pool.get(key) === entry) pool.delete(key);
    });
  }
  e.users++;
  clearTimeout(e.off);
  const entry = e;
  let done = false;
  return {
    video: entry.video,
    release: () => {
      if (done) return;
      done = true;
      if (--entry.users > 0) return;
      entry.off = setTimeout(() => {
        entry.dead = true;
        entry.stream?.getTracks().forEach(t => t.stop());
        entry.video.srcObject = null;
        if (pool.get(key) === entry) pool.delete(key);
      }, GRACE_MS);
    },
  };
}

/** Cámaras de la PC. Sin permiso los nombres vienen vacíos: `ask` pide permiso una vez para leerlos. */
export async function listCameras(ask = false): Promise<CamInfo[]> {
  if (!navigator.mediaDevices?.enumerateDevices) return [];
  let devs = await navigator.mediaDevices.enumerateDevices();
  if (ask && devs.some(d => d.kind === 'videoinput' && !d.label)) {
    try {
      const s = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
      s.getTracks().forEach(t => t.stop());
      devs = await navigator.mediaDevices.enumerateDevices();
    } catch { /* sin permiso: quedan sin nombre */ }
  }
  return devs.filter(d => d.kind === 'videoinput').map((d, i) => ({ id: d.deviceId, label: d.label || `Câmera ${i + 1}` }));
}
