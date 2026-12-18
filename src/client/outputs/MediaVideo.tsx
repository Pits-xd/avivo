import { useEffect, useRef, useState } from 'react';
import { FADE_MS } from '../../shared/projectorWindow';
import type { MediaAction, MediaState } from '../../shared/types';
import { mediaPosMs } from '../../shared/media';
import { serverNow } from '../ws';
import { registerAudioSource } from '../backgrounds/audioLevel';
import { ytIdOf } from '../../shared/youtube';
import { YouTubeVideo } from './YouTubeVideo';

/** Diferencia tolerada antes de corregir la posición (más chico = saltos visibles). */
const DRIFT_S = 0.35;
/**
 * Corriendo, solo se SALTA si va muy desfasado: cada salto obliga a volver a cargar y en una TV o celular por la red
 * (links) eso trababa el video sin fin (se atrasaba, saltaba, se atrasaba…). Lo chico se corrige acelerando o
 * frenando un poco (imperceptible) hasta alcanzar.
 */
const JUMP_S = 2;
const NUDGE_S = 0.12;

/**
 * El navegador (un link abierto en una TV o celular) no deja sonar hasta que alguien toca la pantalla.
 * Mientras tanto el video va mudo (si no, se pausaría y volvería a arrancar cada medio segundo).
 */
export const audioGate = { blocked: false };
/** Ventana invisible de NDI (la app la deja sonar sin clic y el sonido va por NDI). */
const ndiWindow = () => typeof window !== 'undefined' && (!!(window as unknown as { avivoNdiAudio?: unknown }).avivoNdiAudio || new URLSearchParams(location.search).get('ndi') === '1');
if (typeof window !== 'undefined') {
  const unblock = () => { if (audioGate.blocked) { audioGate.blocked = false; window.dispatchEvent(new Event('avivo:audio')); } };
  window.addEventListener('pointerdown', unblock, true);
  window.addEventListener('keydown', unblock, true);
}

/**
 * Video en vivo controlado por el reproductor (play, pausa, posición, volumen).
 * `sound`: solo una pantalla suena (el proyector); las demás van mudas para no duplicar el audio.
 * `report`: la pantalla que avisa la duración del archivo (el monitor del operador, que sí puede mandar comandos).
 */
export function MediaVideo(props: { url: string; media: MediaState; sound: boolean; report?: (a: MediaAction) => void }) {
  // Link de YouTube ('yt:<id>'): mismo reproductor, otro motor.
  return ytIdOf(props.url) ? <YouTubeVideo {...props} /> : <FileVideo {...props} />;
}

function FileVideo({ url, media, sound, report }: { url: string; media: MediaState; sound: boolean; report?: (a: MediaAction) => void }) {
  const ref = useRef<HTMLVideoElement>(null);
  const mediaRef = useRef(media);
  mediaRef.current = media;
  // El video aparece con fundido cuando ya tiene imagen (si no, saltaba de golpe al terminar de cargar).
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(false), [url]);

  // Duración avisada para este archivo (una vez): si el estado no la tiene, el servidor no sabe cuándo termina.
  const told = useRef<string | null>(null);
  const reportRef = useRef(report);
  reportRef.current = report;

  // Seguir al estado: cada cambio y cada medio segundo (por si el video se atrasa).
  useEffect(() => {
    const v = ref.current;
    if (!v) return;
    const sync = () => {
      const m = mediaRef.current;
      v.volume = m.volume;
      v.muted = !sound || m.muted || (audioGate.blocked && !ndiWindow());
      const dur = Number.isFinite(v.duration) && v.duration > 0 ? v.duration : null;
      if (dur && m.durationMs == null && reportRef.current && told.current !== url) {
        told.current = url;
        reportRef.current({ a: 'duration', ms: Math.round(dur * 1000) });
      }
      let target = mediaPosMs(m, serverNow()) / 1000;
      // Nunca más allá del final del archivo: en loop se da la vuelta; si no, se queda en el último cuadro.
      // (Antes, sin duración conocida, buscaba pasado el final → negro → play() lo reiniciaba: parpadeo cada segundo.)
      if (dur && target >= dur - 0.05) {
        const start = Math.min(m.startMs / 1000, dur - 0.1);
        target = m.onEnd === 'loop' ? start + ((target - start) % Math.max(0.1, dur - start)) : dur;
      }
      // En loop la distancia se mide en círculo: 9,9 s y 0,1 s de un video de 10 s están cerca (acaba de dar la vuelta).
      // diff > 0 = el video va atrasado.
      let diff = target - v.currentTime;
      if (m.onEnd === 'loop' && dur && Math.abs(diff) > dur / 2) diff -= Math.sign(diff) * dur;
      const gap = Math.abs(diff);
      const running = m.playing && !v.paused && !v.seeking;
      if (Number.isFinite(target) && v.readyState >= 1) {
        if (gap > (running ? JUMP_S : DRIFT_S)) { v.currentTime = target; v.playbackRate = 1; }
        else if (running && gap > NUDGE_S) v.playbackRate = diff > 0 ? 1.06 : 0.94;
        else if (v.playbackRate !== 1) v.playbackRate = 1;
      }
      if (v.ended && m.onEnd !== 'loop') return; // terminó: no volver a arrancar (play() lo reiniciaría desde 0)
      if (m.playing && v.paused) v.play().catch((err: { name?: string }) => {
        // Solo un bloqueo real del navegador (NotAllowedError) obliga a ir mudo. Antes cualquier falla (p. ej. un play()
        // cortado por un pause() al cambiar de video) dejaba el video mudo para siempre: en las ventanas NDI nadie toca
        // la pantalla para destrabarlo, así que el NDI salía sin sonido. Las ventanas NDI nunca se bloquean.
        if (err?.name !== 'NotAllowedError' || ndiWindow()) return;
        // El navegador no deja sonar sin un clic: se intenta mudo para que al menos se vea.
        v.muted = true;
        if (sound && !audioGate.blocked) { audioGate.blocked = true; window.dispatchEvent(new Event('avivo:audio')); }
        v.play().catch(() => {});
      });
      if (!m.playing && !v.paused) v.pause();
    };
    sync();
    const i = window.setInterval(sync, 500);
    return () => window.clearInterval(i);
  }, [media, sound, url]);

  // Áudio-reativo: la pantalla que suena mide su propio video (si algún generador lo pide).
  useEffect(() => {
    const v = ref.current;
    if (!sound || !v) return;
    return registerAudioSource(v);
  }, [sound, url]);

  return (
    <video
      ref={ref}
      key={url}
      src={url}
      playsInline
      preload="auto"
      style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'contain', background: '#000', opacity: ready ? 1 : 0, transition: `opacity ${FADE_MS}ms ease` }}
      onPlaying={() => setReady(true)}
      onEnded={e => {
        // En loop vuelve al inicio aquí mismo, sin esperar al servidor (sin cuadro negro).
        const m = mediaRef.current;
        if (m.onEnd !== 'loop' || !m.playing) return;
        const v = e.currentTarget;
        v.currentTime = m.startMs / 1000;
        v.play().catch(() => {});
      }}
      onLoadedData={() => { if (!mediaRef.current.playing) setReady(true); }}
      onLoadedMetadata={e => {
        const d = e.currentTarget.duration;
        if (report && Number.isFinite(d) && d > 0) { told.current = url; report({ a: 'duration', ms: Math.round(d * 1000) }); }
      }}
    />
  );
}
