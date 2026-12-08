import { useEffect, useRef } from 'react';
import type { Background as Bg } from '../../shared/types';
import { findGenerator, defaultsFor } from '../backgrounds/generators';
import { acquireAudioDemand } from '../backgrounds/audioLevel';
import { useStage } from './Stage1080';
import { VideoStill } from './VideoStill';
import { pulseCanvas } from '../backgrounds/estudio/engine';
import { EstLayer } from '../backgrounds/estudio/EstLayer';

function Generated({ id, params, res, beat }: { id: string; params?: Bg['params']; res: number; beat?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const key = JSON.stringify(params ?? {});
  useEffect(() => {
    const g = findGenerator(id);
    return g.start(ref.current!, { ...defaultsFor(g), ...(params ?? {}) });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, key]);
  // Áudio-reativo: mientras el fondo siga el sonido, esta ventana mide/recibe el nivel de audio.
  const reactive = Number(params?.audioTarget) > 0 || Number(params?.music) > 0;
  // Pulso del Estudio: un brillo corto cada vez que cambia la diapositiva al aire (si el fondo lo tiene activado).
  const first = useRef(true);
  useEffect(() => { if (first.current) { first.current = false; return; } if (Number(params?.pulse) > 0) pulseCanvas(ref.current); }, [beat]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => (reactive ? acquireAudioDemand() : undefined), [reactive]);
  // El canvas toma la forma del lienzo (4:3, vertical…): el fondo se adapta, no se estira. `res` = lado largo.
  const { w, h } = useStage();
  const cw = w >= h ? res : Math.round(res * w / h), ch = Math.round(cw * h / w);
  return <canvas ref={ref} width={cw} height={ch} style={{ width: '100%', height: '100%', display: 'block', objectFit: 'cover' }} />;
}

/**
 * Fondo del proyector: color, imagen, video en bucle o generado. `res` = ancho interno del canvas generado.
 * En las vistas del operador (res < 800: vista previa, en vivo, transmisión, miniaturas) el video de fondo es una
 * foto: no se reproduce. Antes cada monitor decodificaba el mismo video otra vez además del proyector y NDI.
 * Las salidas (proyector, palco, NDI, links) usan 960 o más y lo reproducen como siempre.
 */
export function Background({ bg, res = 960, beat }: { bg: Bg; res?: number; beat?: string }) {
  const still = res < 800;
  const fill: React.CSSProperties = { position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover' };
  let el: React.ReactNode = null;
  if (bg.type === 'color') el = <div style={{ ...fill, background: bg.value }} />;
  if (bg.type === 'image') el = <img src={bg.value} style={bg.params?.fit === 'contain' ? { ...fill, objectFit: 'contain' } : fill} alt="" />;
  if (bg.type === 'video') el = still ? <VideoStill url={bg.value} style={fill} /> : <video src={bg.value} style={fill} autoPlay loop muted playsInline />;
  if (bg.type === 'generated') el = <div style={fill}><Generated id={bg.value} params={bg.params} res={res} beat={beat} /><EstLayer params={bg.params} /></div>;
  return <div key={`${bg.type}:${bg.value}`} className="bg-fade" style={{ ...fill, background: '#000' }}>{el}</div>;
}
